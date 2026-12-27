import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  documentId,
  doc,
  getDocs,
  getDoc,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes
} from 'firebase/storage';

const projectId = 'demo-neobranium-rules';
const emulatorHostPattern = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\]):\d+$/;
const emulatorReady =
  emulatorHostPattern.test(process.env.FIRESTORE_EMULATOR_HOST || '') &&
  emulatorHostPattern.test(process.env.FIREBASE_STORAGE_EMULATOR_HOST || '');
const firestoreRules = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const storageRules = fs.readFileSync(new URL('./storage.rules', import.meta.url), 'utf8');
const dashboardWidgetIds = [
  'welcome', 'ai-usage', 'continue-learning', 'quick-actions',
  'recommendations', 'study-tip', 'motivational-quote', 'neocalender',
  'activity-calendar', 'tasks', 'learning-progress', 'class-quizzes'
];

function validDashboardLayout(widgetId, revision = 1) {
  const widgetIndex = dashboardWidgetIds.indexOf(widgetId);
  const position = Object.fromEntries(['desktop', 'tablet', 'mobile'].map((breakpoint) => [
    breakpoint,
    { x: 0, y: widgetIndex * 100, w: 1000, h: 100, visible: true, z: widgetIndex }
  ]));
  return {
    schemaVersion: 1,
    layoutVersion: 1,
    revision,
    widgetId,
    layouts: position,
    updatedAt: new Date()
  };
}

test('Firestore and Storage rules enforce isolation and default-deny policies', {
  skip: emulatorReady ? false : 'Run using npm run test:firebase-rules and the local Firestore/Storage emulators.'
}, async (t) => {
  const testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules: firestoreRules },
    storage: { rules: storageRules }
  });
  t.after(() => testEnv.cleanup());

  const seedUserData = async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await Promise.all([
        setDoc(doc(db, 'users/alice'), { fname: 'Alice', bio: 'Private synthetic record' }),
        setDoc(doc(db, 'users/bob'), { fname: 'Bob', bio: 'Private synthetic record' }),
        setDoc(doc(db, 'users/alice/learning_activity_events/event-1'), { type: 'quiz', score: 9 }),
        setDoc(doc(db, 'users/alice/learning_activity_daily/2026-12-26'), { count: 1 }),
        setDoc(doc(db, 'users/alice/neoexam_mistake_reviews/mistake-1'), { status: 'new' }),
        setDoc(doc(db, 'public_profiles/alice'), { displayName: 'Alice', isPublic: true })
      ]);
    });
  };

  await t.test('unauthenticated access, cross-user access, role changes, and admin-only writes', async () => {
    await seedUserData();

    const unauthenticatedDb = testEnv.unauthenticatedContext().firestore();
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const bobDb = testEnv.authenticatedContext('bob').firestore();

    await assertFails(getDoc(doc(unauthenticatedDb, 'users/alice')));
    await assertSucceeds(getDoc(doc(aliceDb, 'users/alice')));
    await assertFails(getDoc(doc(aliceDb, 'users/bob')));
    await assertFails(getDoc(doc(bobDb, 'users/alice')));

    await assertSucceeds(updateDoc(doc(aliceDb, 'users/alice'), { bio: 'Updated by owner' }));
    await assertFails(updateDoc(doc(aliceDb, 'users/alice'), { role: 'admin' }));
    await assertFails(setDoc(doc(aliceDb, 'users/alice'), { role: 'admin' }));
    await assertFails(deleteDoc(doc(aliceDb, 'users/alice')));

    await assertSucceeds(getDoc(doc(unauthenticatedDb, 'public_profiles/alice')));
    await assertFails(setDoc(doc(aliceDb, 'public_profiles/alice'), { role: 'admin' }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      const adminDb = context.firestore();
      await assertSucceeds(setDoc(doc(adminDb, 'users/alice/learning_activity_events/admin-write'), { type: 'server' }));
    });
  });

  await t.test('server-managed learning and NeoExam records deny every client write despite wildcard overlap', async () => {
    await seedUserData();

    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const bobDb = testEnv.authenticatedContext('bob').firestore();
    const protectedPaths = [
      'users/alice/learning_activity_events/event-1',
      'users/alice/learning_activity_daily/2026-12-26',
      'users/alice/neoexam_mistake_reviews/mistake-1'
    ];

    for (const path of protectedPaths) {
      await assertSucceeds(getDoc(doc(aliceDb, path)));
      await assertFails(getDoc(doc(bobDb, path)));
      await assertFails(setDoc(doc(aliceDb, path), { forged: true }));
      await assertFails(updateDoc(doc(aliceDb, path), { forged: true }));
      await assertFails(deleteDoc(doc(aliceDb, path)));
    }
  });

  await t.test('dashboard layouts are owner-isolated and enforce widget schema, bounds, and revisions', async () => {
    await seedUserData();

    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const bobDb = testEnv.authenticatedContext('bob').firestore();
    const unauthenticatedDb = testEnv.unauthenticatedContext().firestore();
    const aliceLayout = doc(aliceDb, 'users/alice/dashboard_layouts/welcome');
    const bobReadingAlice = doc(bobDb, 'users/alice/dashboard_layouts/welcome');
    const aliceLayouts = dashboardWidgetIds.map((widgetId) => (
      doc(aliceDb, `users/alice/dashboard_layouts/${widgetId}`)
    ));

    await assertSucceeds(runTransaction(aliceDb, async (transaction) => {
      const snapshots = await Promise.all(aliceLayouts.map((reference) => transaction.get(reference)));
      assert.ok(snapshots.every((snapshot) => !snapshot.exists()));
      for (const [index, widgetId] of dashboardWidgetIds.entries()) {
        transaction.set(aliceLayouts[index], validDashboardLayout(widgetId));
      }
    }));
    await assertSucceeds(getDoc(aliceLayout));
    const ownedLayoutSnapshot = await assertSucceeds(getDocs(query(
      collection(aliceDb, 'users/alice/dashboard_layouts'),
      where(documentId(), 'in', dashboardWidgetIds)
    )));
    assert.equal(ownedLayoutSnapshot.size, dashboardWidgetIds.length);
    await assertFails(getDoc(bobReadingAlice));
    await assertFails(getDoc(doc(unauthenticatedDb, 'users/alice/dashboard_layouts/welcome')));
    await assertFails(setDoc(bobReadingAlice, validDashboardLayout('welcome')));

    await assertSucceeds(runTransaction(aliceDb, async (transaction) => {
      const snapshots = await Promise.all(aliceLayouts.map((reference) => transaction.get(reference)));
      assert.ok(snapshots.every((snapshot) => snapshot.data().revision === 1));
      for (const [index, widgetId] of dashboardWidgetIds.entries()) {
        transaction.set(aliceLayouts[index], validDashboardLayout(widgetId, 2));
      }
    }));
    await assertFails(setDoc(aliceLayout, validDashboardLayout('welcome', 2)));

    const unknownWidget = validDashboardLayout('untrusted');
    await assertFails(setDoc(
      doc(aliceDb, 'users/alice/dashboard_layouts/untrusted'),
      unknownWidget
    ));

    const outOfBounds = validDashboardLayout('welcome', 3);
    outOfBounds.layouts.mobile.x = 1;
    outOfBounds.layouts.mobile.w = 1000;
    await assertFails(setDoc(aliceLayout, outOfBounds));

    const businessData = validDashboardLayout('welcome', 3);
    businessData.learningRecords = [{ score: 10 }];
    await assertFails(setDoc(aliceLayout, businessData));
    await assertFails(deleteDoc(aliceLayout));
  });

  await t.test('Storage has no unauthenticated, owner, cross-user, or delete access', async () => {
    await testEnv.clearStorage();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await uploadBytes(
        ref(context.storage(), 'users/alice/private-image.png'),
        new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
        { contentType: 'image/png' }
      );
    });

    const unauthenticatedStorage = testEnv.unauthenticatedContext().storage();
    const aliceStorage = testEnv.authenticatedContext('alice').storage();
    const bobStorage = testEnv.authenticatedContext('bob').storage();
    const ownedObject = 'users/alice/private-image.png';

    for (const storage of [unauthenticatedStorage, aliceStorage, bobStorage]) {
      await assertFails(uploadBytes(ref(storage, 'users/alice/another-file.png'), new Uint8Array([1])));
      await assertFails(getDownloadURL(ref(storage, ownedObject)));
      await assertFails(deleteObject(ref(storage, ownedObject)));
    }
  });
});
