const DAILY_DOCUMENT_LIMIT = 2;
const TIMEZONE = 'Asia/Kolkata';

function dateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now);
  return `${parts.find(p => p.type === 'year')?.value}-${parts.find(p => p.type === 'month')?.value}-${parts.find(p => p.type === 'day')?.value}`;
}

export async function consumeDocumentUpload({ db, admin, userId, now = new Date() }) {
  if (!db) throw Object.assign(new Error('Firestore database is unavailable.'), { status: 503 });
  const day = dateKey(now);
  const ref = db.collection('users').doc(userId).collection('documentUploadUsage').doc(day);
  const timestamp = admin?.firestore?.FieldValue?.serverTimestamp?.() || now;
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const used = Math.max(0, Number(snap.exists ? snap.data()?.successfulUploads : 0) || 0);
    if (used >= DAILY_DOCUMENT_LIMIT) {
      throw Object.assign(new Error('Daily document attachment limit reached. Try again tomorrow.'), {
        status: 429, usage: { dailyLimit: DAILY_DOCUMENT_LIMIT, successfulUploads: used, remainingUploads: 0, date: day, timezone: TIMEZONE }
      });
    }
    const usage = { date: day, timezone: TIMEZONE, dailyLimit: DAILY_DOCUMENT_LIMIT, successfulUploads: used + 1, remainingUploads: DAILY_DOCUMENT_LIMIT - used - 1, updatedAt: timestamp };
    tx.set(ref, usage, { merge: true });
    return usage;
  });
}
