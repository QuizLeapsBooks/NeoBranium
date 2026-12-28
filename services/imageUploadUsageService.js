export const DAILY_IMAGE_UPLOAD_LIMIT = 5;
export const IMAGE_UPLOAD_TIMEZONE = 'Asia/Kolkata';

export function getImageUploadDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IMAGE_UPLOAD_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const year = parts.find(part => part.type === 'year')?.value;
  const month = parts.find(part => part.type === 'month')?.value;
  const day = parts.find(part => part.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

function usageSummary(userId, dateKey, data = null) {
  const successfulUploads = Math.max(0, Number(data?.successfulUploads || 0));
  const reservedUploads = Math.max(0, Number(data?.reservedUploads || 0));
  return {
    userId,
    date: dateKey,
    timezone: IMAGE_UPLOAD_TIMEZONE,
    dailyLimit: DAILY_IMAGE_UPLOAD_LIMIT,
    successfulUploads,
    reservedUploads,
    remainingUploads: Math.max(0, DAILY_IMAGE_UPLOAD_LIMIT - successfulUploads - reservedUploads)
  };
}

export async function getImageUploadUsageStatus({ db, userId, now = new Date() }) {
  if (!db) throw Object.assign(new Error('Firestore database is unavailable.'), { status: 503 });
  const dateKey = getImageUploadDateKey(now);
  const snap = await db.collection('users').doc(userId).collection('imageUploadUsage').doc(dateKey).get();
  return usageSummary(userId, dateKey, snap.exists ? snap.data() : null);
}

export async function reserveImageUpload({ db, admin, userId, idempotencyKey, conversationId, now = new Date() }) {
  if (!db) throw Object.assign(new Error('Firestore database is unavailable.'), { status: 503 });
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(String(idempotencyKey || ''))) {
    throw Object.assign(new Error('A valid upload idempotency key is required.'), { status: 400 });
  }
  const dateKey = getImageUploadDateKey(now);
  const userRef = db.collection('users').doc(userId);
  const usageRef = userRef.collection('imageUploadUsage').doc(dateKey);
  const requestRef = userRef.collection('imageUploadRequests').doc(idempotencyKey);
  const serverTs = admin?.firestore?.FieldValue?.serverTimestamp
    ? admin.firestore.FieldValue.serverTimestamp()
    : new Date();

  return db.runTransaction(async transaction => {
    const [usageSnap, requestSnap] = await Promise.all([transaction.get(usageRef), transaction.get(requestRef)]);
    const current = usageSummary(userId, dateKey, usageSnap.exists ? usageSnap.data() : null);

    if (requestSnap.exists) {
      const request = requestSnap.data();
      if (request.status === 'completed' && request.imageRecord) {
        return { duplicate: true, alreadyCompleted: true, dateKey, imageRecord: request.imageRecord, usage: current };
      }
      if (request.status === 'reserved') {
        throw Object.assign(new Error('This image upload is already in progress.'), { status: 409 });
      }
    }
    if (current.remainingUploads <= 0) {
      throw Object.assign(new Error('Daily image upload limit reached. Try again tomorrow.'), { status: 429, usage: current });
    }

    const updated = {
      userId,
      date: dateKey,
      dailyLimit: DAILY_IMAGE_UPLOAD_LIMIT,
      successfulUploads: current.successfulUploads,
      reservedUploads: current.reservedUploads + 1,
      remainingUploads: current.remainingUploads - 1,
      createdAt: usageSnap.exists ? usageSnap.data().createdAt || serverTs : serverTs,
      updatedAt: serverTs
    };
    if (usageSnap.exists) transaction.update(usageRef, updated);
    else transaction.set(usageRef, updated);
    transaction.set(requestRef, {
      requestId: idempotencyKey,
      userId,
      date: dateKey,
      conversationId,
      status: 'reserved',
      createdAt: requestSnap.exists ? requestSnap.data().createdAt || serverTs : serverTs,
      updatedAt: serverTs
    });
    return { duplicate: false, alreadyCompleted: false, dateKey, usage: usageSummary(userId, dateKey, updated) };
  });
}

export async function commitImageUploadSuccess({ db, admin, userId, dateKey, idempotencyKey, imageRecord }) {
  const usageRef = db.collection('users').doc(userId).collection('imageUploadUsage').doc(dateKey);
  const requestRef = db.collection('users').doc(userId).collection('imageUploadRequests').doc(idempotencyKey);
  const libraryRef = db.collection('users').doc(userId).collection('imageLibrary').doc(idempotencyKey);
  const serverTs = admin?.firestore?.FieldValue?.serverTimestamp
    ? admin.firestore.FieldValue.serverTimestamp()
    : new Date();
  return db.runTransaction(async transaction => {
    const [usageSnap, requestSnap] = await Promise.all([
      transaction.get(usageRef),
      transaction.get(requestRef)
    ]);
    if (requestSnap.exists && requestSnap.data().status === 'completed') {
      return usageSummary(userId, dateKey, usageSnap.exists ? usageSnap.data() : null);
    }
    const data = usageSnap.exists ? usageSnap.data() : {};
    const successfulUploads = Math.max(0, Number(data.successfulUploads || 0)) + 1;
    const reservedUploads = Math.max(0, Number(data.reservedUploads || 1) - 1);
    const updated = {
      userId,
      date: dateKey,
      dailyLimit: DAILY_IMAGE_UPLOAD_LIMIT,
      successfulUploads,
      reservedUploads,
      remainingUploads: Math.max(0, DAILY_IMAGE_UPLOAD_LIMIT - successfulUploads - reservedUploads),
      createdAt: data.createdAt || serverTs,
      updatedAt: serverTs
    };
    transaction.set(usageRef, updated, { merge: true });
    const libraryRecord = {
      ...imageRecord,
      imageId: idempotencyKey,
      ownerUid: userId,
      imageType: 'uploaded',
      hidden: false,
      createdAt: serverTs,
      updatedAt: serverTs
    };
    transaction.set(libraryRef, libraryRecord);
    transaction.set(requestRef, { status: 'completed', imageRecord: libraryRecord, updatedAt: serverTs }, { merge: true });
    return usageSummary(userId, dateKey, updated);
  });
}

export async function releaseImageUploadReservation({ db, admin, userId, dateKey, idempotencyKey, reason = 'failed' }) {
  if (!db || !dateKey || !idempotencyKey) return null;
  const usageRef = db.collection('users').doc(userId).collection('imageUploadUsage').doc(dateKey);
  const requestRef = db.collection('users').doc(userId).collection('imageUploadRequests').doc(idempotencyKey);
  const serverTs = admin?.firestore?.FieldValue?.serverTimestamp
    ? admin.firestore.FieldValue.serverTimestamp()
    : new Date();
  return db.runTransaction(async transaction => {
    const [usageSnap, requestSnap] = await Promise.all([transaction.get(usageRef), transaction.get(requestRef)]);
    if (requestSnap.exists && requestSnap.data().status !== 'reserved') {
      return usageSummary(userId, dateKey, usageSnap.exists ? usageSnap.data() : null);
    }
    const data = usageSnap.exists ? usageSnap.data() : {};
    const successfulUploads = Math.max(0, Number(data.successfulUploads || 0));
    const reservedUploads = Math.max(0, Number(data.reservedUploads || 0) - 1);
    const updated = {
      userId,
      date: dateKey,
      dailyLimit: DAILY_IMAGE_UPLOAD_LIMIT,
      successfulUploads,
      reservedUploads,
      remainingUploads: Math.max(0, DAILY_IMAGE_UPLOAD_LIMIT - successfulUploads - reservedUploads),
      createdAt: data.createdAt || serverTs,
      updatedAt: serverTs
    };
    transaction.set(usageRef, updated, { merge: true });
    transaction.set(requestRef, { status: 'failed', failureReason: String(reason).slice(0, 200), updatedAt: serverTs }, { merge: true });
    return usageSummary(userId, dateKey, updated);
  });
}
