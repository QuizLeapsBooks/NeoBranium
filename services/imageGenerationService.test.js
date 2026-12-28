import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DAILY_IMAGE_LIMIT,
  commitImageGenerationSuccess,
  generateImageWithProvider,
  getImageUsageStatus,
  getKolkataDateKey,
  isEducationalSolutionImagePrompt,
  releaseImageGenerationReservation,
  reserveImageGeneration,
  storeGeneratedImage
} from './imageGenerationService.js';

/**
 * Minimal in-memory Firestore mock supporting doc(), collection(),
 * get(), set(), update(), and serialized runTransaction().
 */
function createMockFirestore() {
  const store = new Map();
  let txQueue = Promise.resolve();

  function clone(v) {
    return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  }

  function docRef(path) {
    return {
      path,
      collection(sub) {
        return collectionRef(`${path}/${sub}`);
      },
      async get() {
        const val = store.get(path);
        return {
          exists: val !== undefined,
          data: () => clone(val)
        };
      },
      async set(data, opts = {}) {
        if (opts.merge && store.has(path)) {
          store.set(path, { ...store.get(path), ...clone(data) });
        } else {
          store.set(path, clone(data));
        }
      },
      async update(data) {
        if (!store.has(path)) throw new Error(`Missing doc ${path}`);
        store.set(path, { ...store.get(path), ...clone(data) });
      }
    };
  }

  function collectionRef(path) {
    return {
      doc(id) {
        return docRef(`${path}/${id}`);
      }
    };
  }

  return {
    store,
    collection(name) {
      return collectionRef(name);
    },
    runTransaction(fn) {
      const run = txQueue.then(async () => {
        const tx = {
          get: ref => ref.get(),
          set: (ref, data, opts) => ref.set(data, opts),
          update: (ref, data) => ref.update(data)
        };
        return fn(tx);
      });
      txQueue = run.catch(() => {});
      return run;
    }
  };
}

test('getKolkataDateKey rolls over at Asia/Kolkata midnight (18:30 UTC)', () => {
  const beforeMidnightIst = new Date('2026-12-27T18:29:59.000Z');
  const atMidnightIst = new Date('2026-12-27T18:30:00.000Z');
  assert.equal(getKolkataDateKey(beforeMidnightIst), '2026-12-27');
  assert.equal(getKolkataDateKey(atMidnightIst), '2026-12-28');
});

test('enforces 5 images per user per day, rejects 6th, and resets next IST day', async () => {
  const db = createMockFirestore();
  const day1 = new Date('2026-12-27T10:00:00.000Z');
  const day2 = new Date('2026-12-28T10:00:00.000Z');

  const initial = await getImageUsageStatus({ db, userId: 'alice', now: day1 });
  assert.equal(initial.remainingGenerations, DAILY_IMAGE_LIMIT);

  for (let i = 1; i <= DAILY_IMAGE_LIMIT; i++) {
    const key = `req_alice_${i}`;
    const res = await reserveImageGeneration({
      db,
      userId: 'alice',
      idempotencyKey: key,
      prompt: `Prompt ${i}`,
      now: day1
    });
    assert.equal(res.duplicate, false);

    const committed = await commitImageGenerationSuccess({
      db,
      userId: 'alice',
      dateKey: res.dateKey,
      idempotencyKey: key,
      imageRecord: { imageId: `img_${i}`, url: `https://example.com/${i}.png` }
    });
    assert.equal(committed.successfulGenerations, i);
    assert.equal(committed.remainingGenerations, DAILY_IMAGE_LIMIT - i);
  }

  // 6th generation on same day must be rejected
  await assert.rejects(
    () => reserveImageGeneration({
      db,
      userId: 'alice',
      idempotencyKey: 'req_alice_6',
      prompt: 'Prompt 6',
      now: day1
    }),
    err => err.status === 429 && err.code === 'IMAGE_QUOTA_EXCEEDED'
  );

  // Separate account bob still has full 5/5 quota
  const bobUsage = await getImageUsageStatus({ db, userId: 'bob', now: day1 });
  assert.equal(bobUsage.remainingGenerations, 5);

  // Next Asia/Kolkata day resets alice's quota to 5/5
  const aliceNextDay = await getImageUsageStatus({ db, userId: 'alice', now: day2 });
  assert.equal(aliceNextDay.remainingGenerations, 5);
  const savedGenerated = db.store.get('users/alice/imageLibrary/img_1');
  assert.equal(savedGenerated.imageType, 'generated');
  assert.equal(savedGenerated.ownerUid, 'alice');
  assert.equal(savedGenerated.hidden, false);
});

test('concurrent reservation requests never exceed daily limit of 5', async () => {
  const db = createMockFirestore();
  const now = new Date('2026-12-27T12:00:00.000Z');

  const results = await Promise.allSettled(
    Array.from({ length: 8 }, (_, idx) =>
      reserveImageGeneration({
        db,
        userId: 'concurrent-user',
        idempotencyKey: `conc_req_${idx + 1}`,
        prompt: 'Solar system',
        now
      })
    )
  );

  const fulfilled = results.filter(r => r.status === 'fulfilled');
  const rejected = results.filter(r => r.status === 'rejected');
  assert.equal(fulfilled.length, 5);
  assert.equal(rejected.length, 3);
  for (const r of rejected) {
    assert.equal(r.reason.status, 429);
    assert.equal(r.reason.code, 'IMAGE_QUOTA_EXCEEDED');
  }
});

test('failed or cancelled generation releases reservation without consuming credit', async () => {
  const db = createMockFirestore();
  const now = new Date('2026-12-27T12:00:00.000Z');

  const res = await reserveImageGeneration({
    db,
    userId: 'refund-user',
    idempotencyKey: 'refund_req_1',
    prompt: 'Atom diagram',
    now
  });

  assert.equal(res.usage.remainingGenerations, 4);
  assert.equal(res.usage.reservedGenerations, 1);

  const refunded = await releaseImageGenerationReservation({
    db,
    userId: 'refund-user',
    dateKey: res.dateKey,
    idempotencyKey: 'refund_req_1',
    reason: 'provider_timeout'
  });
  assert.equal(refunded.remainingGenerations, 5);
  assert.equal(refunded.reservedGenerations, 0);
  assert.equal(refunded.successfulGenerations, 0);
});

test('generated image storage uses Cloudinary and never falls back to Firebase Storage', async () => {
  let cloudinaryUploads = 0;
  const result = await storeGeneratedImage({
    admin: {
      apps: [{ options: { storageBucket: 'test-bucket' } }],
      storage() {
        throw new Error('Firebase Storage must not be used for library images');
      }
    },
    cloudinary: {
      uploader: {
        async upload(_data, options) {
          cloudinaryUploads += 1;
          return {
            public_id: `${options.folder}/${options.public_id}`,
            secure_url: 'https://res.cloudinary.com/demo/image/upload/generated.png'
          };
        }
      }
    },
    isCloudinaryConfigured: () => true,
    userId: 'alice',
    conversationId: 'conversation-1',
    imageId: 'img_test',
    buffer: Buffer.from('png'),
    mimeType: 'image/png'
  });
  assert.equal(cloudinaryUploads, 1);
  assert.equal(result.storageProvider, 'cloudinary');
  assert.equal(result.url, 'https://res.cloudinary.com/demo/image/upload/generated.png');
});

test('idempotencyKey prevents duplicate requests from consuming multiple credits', async () => {
  const db = createMockFirestore();
  const now = new Date('2026-12-27T12:00:00.000Z');

  const res1 = await reserveImageGeneration({
    db,
    userId: 'dup-user',
    idempotencyKey: 'dup_key_1234',
    prompt: 'Galaxy',
    now
  });

  // In-flight duplicate must reject with 409
  await assert.rejects(
    () => reserveImageGeneration({
      db,
      userId: 'dup-user',
      idempotencyKey: 'dup_key_1234',
      prompt: 'Galaxy',
      now
    }),
    err => err.status === 409 && err.code === 'DUPLICATE_IN_PROGRESS'
  );

  await commitImageGenerationSuccess({
    db,
    userId: 'dup-user',
    dateKey: res1.dateKey,
    idempotencyKey: 'dup_key_1234',
    imageRecord: { imageId: 'img_dup', url: 'https://example.com/dup.png' }
  });

  // Completed duplicate returns cached record and consumes 0 extra credits
  const replay = await reserveImageGeneration({
    db,
    userId: 'dup-user',
    idempotencyKey: 'dup_key_1234',
    prompt: 'Galaxy',
    now
  });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.alreadyCompleted, true);
  assert.equal(replay.imageRecord.imageId, 'img_dup');
  assert.equal(replay.usage.remainingGenerations, 4);
});

test('generateImageWithProvider rejects missing API key and invalid prompts', async () => {
  await assert.rejects(
    () => generateImageWithProvider({ prompt: 'Solar system', apiKey: '' }),
    err => err.status === 503
  );
  await assert.rejects(
    () => generateImageWithProvider({ prompt: '   ', apiKey: 'test-key' }),
    err => err.status === 400
  );
});

test('educational solution image prompt renders a valid PNG solution card via sharp', async () => {
  assert.equal(isEducationalSolutionImagePrompt('ek image banao jisme eska solution ho - solve dy/dx = y'), true);
  assert.equal(isEducationalSolutionImagePrompt('Generate a cinematic illustration of the solar system'), false);

  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              title: 'Differential Equation Solution',
              given: ['x dy - (y² - 4y) dx = 0', 'y(1) = 2'],
              steps: [
                { heading: 'Step 1: Separate Variables', math: 'dy / (y(y - 4)) = dx / x' },
                { heading: 'Step 2: Integrate', math: 'ln|(y - 4)/y| = 4 ln|x| + C ⇒ y(√2) = 4/5' }
              ],
              finalAnswer: '10 × y(√2) = 8'
            })
          }]
        }
      }]
    })
  });

  const result = await generateImageWithProvider({
    prompt: 'ek image banao jisme eska solution ho - If y(x) satisfies x dy - (y^2 - 4y) dx = 0',
    apiKey: 'test-key',
    fetchImpl: mockFetch
  });

  assert.equal(result.mimeType, 'image/png');
  assert.equal(result.width, 1200);
  assert.ok(result.height >= 520);
  assert.ok(result.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
});
