import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DAILY_IMAGE_UPLOAD_LIMIT,
  commitImageUploadSuccess,
  getImageUploadDateKey,
  getImageUploadUsageStatus,
  releaseImageUploadReservation,
  reserveImageUpload
} from './imageUploadUsageService.js';

function createMockFirestore() {
  const store = new Map();
  let queue = Promise.resolve();
  const ref = path => ({
    path,
    collection(name) {
      return { doc: id => ref(`${path}/${name}/${id}`) };
    },
    async get() {
      const value = store.get(path);
      return { exists: value !== undefined, data: () => value ? JSON.parse(JSON.stringify(value)) : undefined };
    }
  });
  return {
    collection(name) {
      return { doc: id => ref(name + '/' + id) };
    },
    runTransaction(fn) {
      const run = queue.then(() => fn({
        get: item => item.get(),
        set: (item, data) => store.set(item.path, JSON.parse(JSON.stringify(data))),
        update: (item, data) => store.set(item.path, { ...(store.get(item.path) || {}), ...JSON.parse(JSON.stringify(data)) })
      }));
      queue = run.catch(() => {});
      return run;
    }
  };
}

test('image upload usage resets at Asia/Kolkata midnight and enforces five per account', async () => {
  const db = createMockFirestore();
  const now = new Date('2026-12-27T12:00:00.000Z');
  for (let i = 1; i <= DAILY_IMAGE_UPLOAD_LIMIT; i++) {
    const reservation = await reserveImageUpload({
      db,
      userId: 'alice',
      idempotencyKey: `upload_key_${i}`,
      conversationId: 'conversation-1',
      now
    });
    await commitImageUploadSuccess({
      db,
      userId: 'alice',
      dateKey: reservation.dateKey,
      idempotencyKey: `upload_key_${i}`,
      imageRecord: { public_id: `image-${i}` }
    });
  }
  await assert.rejects(
    reserveImageUpload({ db, userId: 'alice', idempotencyKey: 'upload_key_6', conversationId: 'conversation-1', now }),
    error => error.status === 429
  );
  const bob = await getImageUploadUsageStatus({ db, userId: 'bob', now });
  assert.equal(bob.remainingUploads, 5);
  assert.equal(getImageUploadDateKey(new Date('2026-12-27T18:29:59Z')), '2026-12-27');
  assert.equal(getImageUploadDateKey(new Date('2026-12-27T18:30:00Z')), '2026-12-28');
});

test('failed image upload releases its reservation', async () => {
  const db = createMockFirestore();
  const now = new Date('2026-12-27T12:00:00.000Z');
  const reservation = await reserveImageUpload({
    db,
    userId: 'carol',
    idempotencyKey: 'failed_upload_1',
    conversationId: 'conversation-1',
    now
  });
  assert.equal(reservation.usage.remainingUploads, 4);
  const refunded = await releaseImageUploadReservation({
    db,
    userId: 'carol',
    dateKey: reservation.dateKey,
    idempotencyKey: 'failed_upload_1',
    reason: 'failed'
  });
  assert.equal(refunded.remainingUploads, 5);
  assert.equal(refunded.reservedUploads, 0);
});
