import assert from 'node:assert/strict';
import test from 'node:test';
import { createLearningActivityService } from './learningActivityService.js';

class MemoryFirestore {
  constructor() {
    this.documents = new Map();
    this.tail = Promise.resolve();
    this.failures = 0;
  }

  collection(name) {
    return this.collectionReference(name);
  }

  collectionReference(path) {
    return { doc: id => this.documentReference(`${path}/${id}`) };
  }

  documentReference(path) {
    return {
      path,
      get: async () => {
        const data = this.documents.get(path);
        return { exists: data !== undefined, data: () => data };
      },
      collection: name => this.collectionReference(`${path}/${name}`),
      doc: id => this.documentReference(`${path}/${id}`)
    };
  }

  runTransaction(callback) {
    const run = this.tail.then(async () => {
      const reads = new Map();
      const writes = [];
      const transaction = {
        get: async ref => {
          const value = this.documents.get(ref.path);
          reads.set(ref.path, value);
          return { exists: value !== undefined, data: () => value };
        },
        create: (ref, data) => writes.push({ path: ref.path, data, create: true }),
        set: (ref, data) => writes.push({ path: ref.path, data })
      };
      const result = await callback(transaction);
      if (this.failures > 0) {
        this.failures -= 1;
        throw Object.assign(new Error('temporary Firestore outage'), { code: 'UNAVAILABLE' });
      }
      for (const write of writes) {
        if (write.create && this.documents.has(write.path)) {
          throw Object.assign(new Error('already exists'), { code: 6 });
        }
      }
      for (const write of writes) this.documents.set(write.path, write.data);
      return result;
    });
    this.tail = run.catch(() => {});
    return run;
  }
}

const event = {
  uid: 'user-1',
  requestingUid: 'user-1',
  identityVerified: true,
  source: 'neolens',
  type: 'doubt.attempted',
  sourceRequestId: 'request-1',
  metadata: {
    subject: 'Mathematics',
    topic: 'Quadratic Equations',
    rawPrompt: 'must not be persisted'
  }
};

function makeService(firestore, options = {}) {
  return createLearningActivityService({
    getFirestore: () => firestore,
    clock: () => new Date('2026-12-24T07:00:00.000Z'),
    wait: async () => {},
    logger: { error() {} },
    ...options
  });
}

test('requires a verified owner and accepts only known event types', async () => {
  const service = makeService(new MemoryFirestore());
  await assert.rejects(service.record({ ...event, requestingUid: 'user-2' }), /Verified owner identity/);
  await assert.rejects(service.record({ ...event, identityVerified: false }), /Verified owner identity/);
  await assert.rejects(service.record({ ...event, type: 'private.message.saved' }), /Unsupported learning activity type/);
});

test('writes minimal activity data and a daily aggregate atomically', async () => {
  const firestore = new MemoryFirestore();
  const result = await makeService(firestore).record(event);
  const userPath = 'users/user-1';
  const storedEvents = [...firestore.documents.entries()]
    .filter(([path]) => path.startsWith(`${userPath}/learning_activity_events/`));
  assert.equal(result.created, true);
  assert.equal(storedEvents.length, 1);
  const stored = storedEvents[0][1];
  assert.equal(stored.type, 'doubt.attempted');
  assert.deepEqual(stored.metadata, {
    subject: 'Mathematics',
    topic: 'Quadratic Equations'
  });
  assert.equal('rawPrompt' in stored.metadata, false);
  assert.equal(stored.expiresAt.toISOString(), '2027-06-22T07:00:00.000Z');
  const daily = firestore.documents.get(`${userPath}/learning_activity_daily/2026-12-24`);
  assert.equal(daily.eventCount, 1);
  assert.equal(daily.byType['doubt.attempted'], 1);
});

test('duplicate and concurrent event delivery do not double count', async () => {
  const firestore = new MemoryFirestore();
  const service = makeService(firestore);
  const results = await Promise.all([
    service.record(event),
    service.record(event),
    service.record(event)
  ]);
  assert.equal(results.filter(result => result.created).length, 1);
  assert.equal(results.filter(result => result.duplicate).length, 2);
  assert.equal(firestore.documents.get('users/user-1/learning_activity_daily/2026-12-24').eventCount, 1);
});

test('retries transient Firestore failures and leaves no partial writes on exhaustion', async () => {
  const firestore = new MemoryFirestore();
  firestore.failures = 1;
  const waits = [];
  const service = makeService(firestore, { wait: async milliseconds => waits.push(milliseconds) });
  const result = await service.record(event);
  assert.equal(result.created, true);
  assert.deepEqual(waits, [60]);
  assert.equal(firestore.documents.get('users/user-1/learning_activity_daily/2026-12-24').eventCount, 1);

  const failingFirestore = new MemoryFirestore();
  failingFirestore.failures = 4;
  const failing = makeService(failingFirestore);
  await assert.rejects(failing.record(event), /temporary Firestore outage/);
  assert.equal(failingFirestore.documents.size, 0);
});
