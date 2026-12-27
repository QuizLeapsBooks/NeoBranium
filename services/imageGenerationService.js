import crypto from 'node:crypto';
import sharp from 'sharp';
import { getRoutineTextModel } from '../gemini-models.js';
import { sanitizeImageBuffer } from '../utils/validatedImage.js';

export const DAILY_IMAGE_LIMIT = 5;
export const IMAGE_TIMEZONE = 'Asia/Kolkata';
const MAX_GENERATED_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MiB
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

/**
 * Returns YYYY-MM-DD in Asia/Kolkata timezone.
 */
export function getKolkataDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IMAGE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const year = parts.find(p => p.type === 'year')?.value;
  const month = parts.find(p => p.type === 'month')?.value;
  const day = parts.find(p => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

/**
 * Returns the next midnight in Asia/Kolkata as an ISO-8601 string (+05:30).
 */
export function getNextKolkataMidnightIso(date = new Date()) {
  const dateKey = getKolkataDateKey(date);
  const [y, m, d] = dateKey.split('-').map(Number);
  // IST is UTC+05:30. Next IST midnight in UTC is (y, m-1, d+1, 00:00) minus 5h30m.
  const utcMs = Date.UTC(y, m - 1, d + 1, 0, 0, 0) - (5 * 60 + 30) * 60 * 1000;
  return new Date(utcMs).toISOString();
}

function buildUsageSummary(userId, dateKey, data = null) {
  const dailyLimit = DAILY_IMAGE_LIMIT;
  const successfulGenerations = Math.max(0, Number(data?.successfulGenerations || 0));
  const reservedGenerations = Math.max(0, Number(data?.reservedGenerations || 0));
  const remainingGenerations = Math.max(0, dailyLimit - successfulGenerations - reservedGenerations);
  return {
    userId,
    date: dateKey,
    timezone: IMAGE_TIMEZONE,
    dailyLimit,
    successfulGenerations,
    reservedGenerations,
    remainingGenerations,
    resetAt: getNextKolkataMidnightIso()
  };
}

/**
 * Reads the user's current daily image generation usage from Firestore.
 */
export async function getImageUsageStatus({ db, userId, now = new Date() }) {
  if (!db) {
    throw Object.assign(new Error('Firestore database is unavailable.'), { status: 503, code: 'DB_UNAVAILABLE' });
  }
  const dateKey = getKolkataDateKey(now);
  const usageRef = db.collection('users').doc(userId).collection('imageGenerationUsage').doc(dateKey);
  const snap = await usageRef.get();
  return buildUsageSummary(userId, dateKey, snap.exists ? snap.data() : null);
}

/**
 * Atomically reserves 1 image generation credit in Firestore for the user's
 * Asia/Kolkata day, enforcing idempotency and preventing race conditions.
 */
export async function reserveImageGeneration({
  db,
  admin,
  userId,
  idempotencyKey,
  prompt,
  conversationId = null,
  now = new Date()
}) {
  if (!db) {
    throw Object.assign(new Error('Firestore database is unavailable.'), { status: 503, code: 'DB_UNAVAILABLE' });
  }
  if (!idempotencyKey || typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey)) {
    throw Object.assign(new Error('A valid idempotencyKey is required.'), { status: 400, code: 'INVALID_IDEMPOTENCY_KEY' });
  }

  const dateKey = getKolkataDateKey(now);
  const userRef = db.collection('users').doc(userId);
  const usageRef = userRef.collection('imageGenerationUsage').doc(dateKey);
  const reqRef = userRef.collection('imageGenerationRequests').doc(idempotencyKey);
  const serverTs = admin?.firestore?.FieldValue?.serverTimestamp
    ? admin.firestore.FieldValue.serverTimestamp()
    : new Date();

  return db.runTransaction(async transaction => {
    const [usageSnap, reqSnap] = await Promise.all([
      transaction.get(usageRef),
      transaction.get(reqRef)
    ]);

    const currentUsage = buildUsageSummary(userId, dateKey, usageSnap.exists ? usageSnap.data() : null);

    if (reqSnap.exists) {
      const existingReq = reqSnap.data();
      if (existingReq.status === 'completed' && existingReq.imageRecord) {
        return {
          duplicate: true,
          alreadyCompleted: true,
          dateKey,
          imageRecord: existingReq.imageRecord,
          usage: currentUsage
        };
      }
      if (existingReq.status === 'reserved') {
        throw Object.assign(
          new Error('This image generation request is already in progress.'),
          { status: 409, code: 'DUPLICATE_IN_PROGRESS' }
        );
      }
    }

    if (currentUsage.remainingGenerations <= 0) {
      throw Object.assign(
        new Error('Daily image generation limit reached. Try again tomorrow.'),
        {
          status: 429,
          code: 'IMAGE_QUOTA_EXCEEDED',
          usage: currentUsage
        }
      );
    }

    const nextReserved = currentUsage.reservedGenerations + 1;
    const nextRemaining = Math.max(0, DAILY_IMAGE_LIMIT - currentUsage.successfulGenerations - nextReserved);

    const usageDoc = {
      userId,
      date: dateKey,
      dailyLimit: DAILY_IMAGE_LIMIT,
      successfulGenerations: currentUsage.successfulGenerations,
      reservedGenerations: nextReserved,
      remainingGenerations: nextRemaining,
      createdAt: usageSnap.exists ? (usageSnap.data().createdAt || serverTs) : serverTs,
      updatedAt: serverTs
    };

    if (usageSnap.exists) {
      transaction.update(usageRef, usageDoc);
    } else {
      transaction.set(usageRef, usageDoc);
    }

    const reqDoc = {
      requestId: idempotencyKey,
      userId,
      date: dateKey,
      conversationId,
      prompt: String(prompt || '').slice(0, 1000),
      status: 'reserved',
      createdAt: reqSnap.exists ? (reqSnap.data().createdAt || serverTs) : serverTs,
      updatedAt: serverTs
    };

    if (reqSnap.exists) {
      transaction.update(reqRef, reqDoc);
    } else {
      transaction.set(reqRef, reqDoc);
    }

    return {
      duplicate: false,
      alreadyCompleted: false,
      dateKey,
      usage: buildUsageSummary(userId, dateKey, usageDoc)
    };
  });
}

/**
 * Atomically converts a reserved slot into a successful generation and saves
 * the image metadata in users/{uid}/generatedImages/{imageId}.
 */
export async function commitImageGenerationSuccess({
  db,
  admin,
  userId,
  dateKey,
  idempotencyKey,
  imageRecord
}) {
  const userRef = db.collection('users').doc(userId);
  const usageRef = userRef.collection('imageGenerationUsage').doc(dateKey);
  const reqRef = userRef.collection('imageGenerationRequests').doc(idempotencyKey);
  const imageRef = userRef.collection('generatedImages').doc(imageRecord.imageId);
  const serverTs = admin?.firestore?.FieldValue?.serverTimestamp
    ? admin.firestore.FieldValue.serverTimestamp()
    : new Date();

  return db.runTransaction(async transaction => {
    const usageSnap = await transaction.get(usageRef);
    const data = usageSnap.exists ? usageSnap.data() : {};
    const successful = Math.max(0, Number(data.successfulGenerations || 0)) + 1;
    const reserved = Math.max(0, Number(data.reservedGenerations || 1) - 1);
    const remaining = Math.max(0, DAILY_IMAGE_LIMIT - successful - reserved);

    const updatedUsage = {
      userId,
      date: dateKey,
      dailyLimit: DAILY_IMAGE_LIMIT,
      successfulGenerations: successful,
      reservedGenerations: reserved,
      remainingGenerations: remaining,
      createdAt: data.createdAt || serverTs,
      updatedAt: serverTs
    };

    transaction.set(usageRef, updatedUsage, { merge: true });
    transaction.set(imageRef, {
      ...imageRecord,
      userId,
      createdAt: serverTs
    });
    transaction.set(reqRef, {
      status: 'completed',
      imageRecord,
      updatedAt: serverTs
    }, { merge: true });

    return buildUsageSummary(userId, dateKey, updatedUsage);
  });
}

/**
 * Atomically releases a reserved slot when image generation fails or is cancelled,
 * ensuring failed attempts do not consume a daily credit.
 */
export async function releaseImageGenerationReservation({
  db,
  admin,
  userId,
  dateKey,
  idempotencyKey,
  reason = 'failed'
}) {
  if (!db || !dateKey || !idempotencyKey) return null;
  const userRef = db.collection('users').doc(userId);
  const usageRef = userRef.collection('imageGenerationUsage').doc(dateKey);
  const reqRef = userRef.collection('imageGenerationRequests').doc(idempotencyKey);
  const serverTs = admin?.firestore?.FieldValue?.serverTimestamp
    ? admin.firestore.FieldValue.serverTimestamp()
    : new Date();

  return db.runTransaction(async transaction => {
    const [usageSnap, reqSnap] = await Promise.all([
      transaction.get(usageRef),
      transaction.get(reqRef)
    ]);

    if (reqSnap.exists && reqSnap.data().status !== 'reserved') {
      return buildUsageSummary(userId, dateKey, usageSnap.exists ? usageSnap.data() : null);
    }

    const data = usageSnap.exists ? usageSnap.data() : {};
    const successful = Math.max(0, Number(data.successfulGenerations || 0));
    const reserved = Math.max(0, Number(data.reservedGenerations || 0) - 1);
    const remaining = Math.max(0, DAILY_IMAGE_LIMIT - successful - reserved);

    const updatedUsage = {
      userId,
      date: dateKey,
      dailyLimit: DAILY_IMAGE_LIMIT,
      successfulGenerations: successful,
      reservedGenerations: reserved,
      remainingGenerations: remaining,
      createdAt: data.createdAt || serverTs,
      updatedAt: serverTs
    };

    transaction.set(usageRef, updatedUsage, { merge: true });
    transaction.set(reqRef, {
      status: 'failed',
      failureReason: String(reason).slice(0, 200),
      updatedAt: serverTs
    }, { merge: true });

    return buildUsageSummary(userId, dateKey, updatedUsage);
  });
}

const DEFAULT_GEMINI_IMAGE_MODELS = [
  'gemini-2.5-flash-image',
  'gemini-2.0-flash-exp-image-generation',
  'imagen-3.0-generate-002',
  'imagen-3.0-fast-generate-001'
];

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapTextLines(text, maxChars = 76) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

export function isEducationalSolutionImagePrompt(prompt) {
  const text = String(prompt || '').toLowerCase();
  return /\b(solution|soluiton|solve|solved|answer|derivation|derive|prove|evaluate|calculate|find\s+\\?\(|differential\s+equation|integral|dy\/dx|dx|formula\s+sheet|step\s+by\s+step|hal\s+karo|uttar)\b/i.test(text) ||
    /[\\(]\s*\d+|dy\s*-|dx\s*=|\\sqrt|\\frac/.test(text);
}

async function generateSolutionCardImage({ prompt, apiKey, fetchImpl = fetch, signal }) {
  const textModel = getRoutineTextModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(textModel)}:generateContent?key=${apiKey}`;

  const systemPrompt =
    'You are NeoMind, an expert STEM tutor. Solve the user\'s math/science problem accurately and return ONLY valid JSON with this exact schema:\n' +
    '{\n' +
    '  "title": "Short descriptive title (max 60 chars)",\n' +
    '  "given": ["Concise given condition 1", "..."],\n' +
    '  "steps": [\n' +
    '    { "heading": "Step 1: ...", "math": "Clean equation or explanation" }\n' +
    '  ],\n' +
    '  "finalAnswer": "Exact final answer"\n' +
    '}\n' +
    'Rules: Do NOT use LaTeX backslashes ($ or \\frac or \\sqrt). Use clean Unicode math symbols (√, ², ³, ∫, ⇒, ∴, ×, ÷, ≠, π, ln, |y|). Keep each line concise and mathematically 100% accurate.';

  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1400,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!res.ok) {
    throw Object.assign(new Error(`Solution generator returned HTTP ${res.status}.`), { status: 502 });
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
  const jsonMatch = rawText?.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Could not parse structured solution.');
  }

  const sol = JSON.parse(jsonMatch[0]);
  const titleLines = wrapTextLines(sol.title || 'NeoMind Step-by-Step Solution', 52);
  const givenLines = (Array.isArray(sol.given) ? sol.given : []).slice(0, 4).flatMap(g => wrapTextLines(`• ${g}`, 76));
  const steps = (Array.isArray(sol.steps) ? sol.steps : []).slice(0, 8).map((s, idx) => ({
    heading: String(s.heading || `Step ${idx + 1}`).slice(0, 72),
    mathLines: wrapTextLines(s.math || '', 72)
  }));
  const finalLines = wrapTextLines(`Final Answer: ${sol.finalAnswer || ''}`, 64);

  const width = 1200;
  let y = 56;
  const elements = [];

  elements.push(`<rect x="48" y="${y}" width="170" height="32" rx="16" fill="#6d4bd1" fill-opacity="0.22" stroke="#8b6ef3" stroke-width="1.5"/>`);
  elements.push(`<text x="133" y="${y + 21}" text-anchor="middle" font-family="DejaVu Sans, Inter, sans-serif" font-size="14" font-weight="700" fill="#c4b5fd">NeoMind Solution</text>`);
  y += 54;

  for (const line of titleLines) {
    elements.push(`<text x="48" y="${y}" font-family="DejaVu Sans, Inter, sans-serif" font-size="28" font-weight="700" fill="#f8fafc">${escapeXml(line)}</text>`);
    y += 36;
  }
  y += 10;

  if (givenLines.length) {
    const boxH = 26 + givenLines.length * 28;
    elements.push(`<rect x="48" y="${y}" width="${width - 96}" height="${boxH}" rx="12" fill="#1e293b" stroke="#334155" stroke-width="1.5"/>`);
    let gy = y + 30;
    for (const line of givenLines) {
      elements.push(`<text x="68" y="${gy}" font-family="DejaVu Sans, monospace" font-size="19" fill="#cbd5e1">${escapeXml(line)}</text>`);
      gy += 28;
    }
    y += boxH + 22;
  }

  for (const step of steps) {
    const stepH = 44 + step.mathLines.length * 30;
    elements.push(`<rect x="48" y="${y}" width="${width - 96}" height="${stepH}" rx="12" fill="#162033" stroke="#293548" stroke-width="1.5"/>`);
    elements.push(`<rect x="48" y="${y}" width="5" height="${stepH}" rx="2.5" fill="#8b6ef3"/>`);
    elements.push(`<text x="72" y="${y + 28}" font-family="DejaVu Sans, Inter, sans-serif" font-size="18" font-weight="700" fill="#a78bfa">${escapeXml(step.heading)}</text>`);
    let sy = y + 56;
    for (const mLine of step.mathLines) {
      elements.push(`<text x="72" y="${sy}" font-family="DejaVu Sans, monospace" font-size="20" fill="#f1f5f9">${escapeXml(mLine)}</text>`);
      sy += 30;
    }
    y += stepH + 14;
  }

  y += 6;
  const finalH = 28 + finalLines.length * 34;
  elements.push(`<rect x="48" y="${y}" width="${width - 96}" height="${finalH}" rx="14" fill="#14532d" fill-opacity="0.45" stroke="#22c55e" stroke-width="2"/>`);
  let fy = y + 36;
  for (const fLine of finalLines) {
    elements.push(`<text x="72" y="${fy}" font-family="DejaVu Sans, Inter, sans-serif" font-size="23" font-weight="700" fill="#86efac">${escapeXml(fLine)}</text>`);
    fy += 34;
  }
  y += finalH + 44;

  const height = Math.max(520, y);
  const svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${width}" height="${height}" fill="#0b1120"/>
    ${elements.join('\n    ')}
  </svg>`;

  const pngBuffer = await sharp(Buffer.from(svg)).png().toBuffer();
  const sanitized = await sanitizeImageBuffer(pngBuffer, 'image/png', ALLOWED_IMAGE_MIME_TYPES);

  return {
    buffer: sanitized.buffer,
    mimeType: sanitized.mimeType,
    width: sanitized.width,
    height: sanitized.height,
    model: `${textModel}+svg-card`
  };
}

async function normalizeVisualPromptToEnglish(prompt, apiKey, fetchImpl = fetch, signal) {
  try {
    const textModel = getRoutineTextModel();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(textModel)}:generateContent?key=${apiKey}`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [{
            text: `Convert this image request (which may be in English, Hindi, or Hinglish) into a concise, vivid English prompt for an AI image generator. Output ONLY the English image prompt, nothing else:\n\n${prompt}`
          }]
        }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 160 }
      })
    });
    if (!res.ok) return prompt;
    const data = await res.json();
    const refined = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    return refined || prompt;
  } catch {
    return prompt;
  }
}

/**
 * Calls the configured Gemini / Imagen provider to generate an image.
 * - For math/science solution image requests, solves via Gemini and renders a crisp PNG solution card.
 * - For visual/artistic prompts, tries Gemini image models, then HuggingFace, then Pollinations.
 */
export async function generateImageWithProvider({
  prompt,
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_IMAGE_MODEL || '',
  fetchImpl = fetch,
  signal
}) {
  if (!apiKey) {
    throw Object.assign(new Error('Image generation service is not configured on the server.'), {
      status: 503,
      code: 'IMAGE_PROVIDER_NOT_CONFIGURED'
    });
  }

  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt || cleanPrompt.length > 1500) {
    throw Object.assign(new Error('Provide an image prompt between 1 and 1500 characters.'), {
      status: 400,
      code: 'INVALID_PROMPT'
    });
  }

  if (isEducationalSolutionImagePrompt(cleanPrompt)) {
    try {
      return await generateSolutionCardImage({ prompt: cleanPrompt, apiKey, fetchImpl, signal });
    } catch (solErr) {
      if (solErr?.name === 'AbortError') throw solErr;
      console.warn('[ImageGen] Solution card fallback failed, trying visual models:', solErr.message);
    }
  }

  const visualPrompt = await normalizeVisualPromptToEnglish(cleanPrompt, apiKey, fetchImpl, signal);

  const candidateModels = model
    ? [model, ...DEFAULT_GEMINI_IMAGE_MODELS.filter(m => m !== model)]
    : DEFAULT_GEMINI_IMAGE_MODELS;

  let lastError = null;

  for (const candidateModel of candidateModels) {
    const isImagen = candidateModel.toLowerCase().startsWith('imagen-');
    const url = isImagen
      ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:predict?key=${apiKey}`
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${apiKey}`;

    const body = isImagen
      ? {
        instances: [{ prompt: visualPrompt }],
        parameters: { sampleCount: 1 }
      }
      : {
        contents: [{ role: 'user', parts: [{ text: visualPrompt }] }],
        generationConfig: { responseModalities: ['IMAGE', 'TEXT'] }
      };

    let response;
    try {
      response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal
      });
    } catch (netErr) {
      if (netErr?.name === 'AbortError') throw netErr;
      lastError = Object.assign(new Error('Could not reach image generation provider.'), {
        status: 502,
        code: 'PROVIDER_NETWORK_ERROR'
      });
      continue;
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.warn(`[ImageGen] Model ${candidateModel} returned HTTP ${response.status}:`, errText.slice(0, 240));
      if (response.status === 429) {
        lastError = Object.assign(
          new Error('Image generation quota is currently rate-limited on the configured Gemini API key (HTTP 429). Please wait a moment and try again, or enable billing / set GEMINI_IMAGE_MODEL.'),
          { status: 429, code: 'PROVIDER_RATE_LIMITED', details: errText.slice(0, 200) }
        );
        continue;
      }
      if (response.status === 404 || response.status === 400) {
        lastError = Object.assign(
          new Error(`Image generation provider returned HTTP ${response.status}.`),
          { status: 502, code: 'PROVIDER_ERROR', details: errText.slice(0, 200) }
        );
        continue;
      }
      throw Object.assign(
        new Error(`Image generation provider returned HTTP ${response.status}.`),
        { status: 502, code: 'PROVIDER_ERROR', details: errText.slice(0, 200) }
      );
    }

    const data = await response.json();
    let base64Data = null;
    let mimeType = 'image/png';

    if (isImagen) {
      const pred = data?.predictions?.[0];
      base64Data = pred?.bytesBase64Encoded || null;
      if (pred?.mimeType) mimeType = pred.mimeType;
    } else {
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find(p => p.inlineData?.data);
      if (imgPart) {
        base64Data = imgPart.inlineData.data;
        mimeType = imgPart.inlineData.mimeType || 'image/png';
      }
    }

    if (!base64Data) {
      lastError = Object.assign(new Error('Image provider did not return an image.'), {
        status: 502,
        code: 'EMPTY_IMAGE_RESPONSE'
      });
      continue;
    }

    const rawBuffer = Buffer.from(base64Data, 'base64');
    if (!rawBuffer.length || rawBuffer.length > MAX_GENERATED_IMAGE_BYTES) {
      throw Object.assign(new Error('Generated image exceeded allowed size limits.'), {
        status: 502,
        code: 'INVALID_IMAGE_SIZE'
      });
    }

    const safeMime = ALLOWED_IMAGE_MIME_TYPES.has(mimeType) ? mimeType : 'image/png';
    const sanitized = await sanitizeImageBuffer(rawBuffer, safeMime, ALLOWED_IMAGE_MIME_TYPES);

    return {
      buffer: sanitized.buffer,
      mimeType: sanitized.mimeType,
      width: sanitized.width,
      height: sanitized.height,
      model: candidateModel
    };
  }

  // Optional HuggingFace fallback if HF_TOKEN is configured
  if (process.env.HF_TOKEN) {
    try {
      const hfRes = await fetchImpl('https://api-inference.huggingface.co/models/black-forest-labs/FLUX.1-schnell', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.HF_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ inputs: visualPrompt }),
        signal
      });
      if (hfRes.ok) {
        const arrBuf = await hfRes.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        if (buf.length > 0 && buf.length <= MAX_GENERATED_IMAGE_BYTES) {
          const mime = hfRes.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
          const safeMime = ALLOWED_IMAGE_MIME_TYPES.has(mime) ? mime : 'image/jpeg';
          const sanitized = await sanitizeImageBuffer(buf, safeMime, ALLOWED_IMAGE_MIME_TYPES);
          return {
            buffer: sanitized.buffer,
            mimeType: sanitized.mimeType,
            width: sanitized.width,
            height: sanitized.height,
            model: 'hf/FLUX.1-schnell'
          };
        }
      }
    } catch (hfErr) {
      if (hfErr?.name === 'AbortError') throw hfErr;
      console.warn('[ImageGen] HuggingFace fallback failed:', hfErr.message);
    }
  }

  // Public fallback when Gemini/Imagen image quota is exhausted (HTTP 429) on free-tier keys
  if (process.env.ENABLE_PUBLIC_IMAGE_FALLBACK !== 'false') {
    try {
      const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(visualPrompt)}?width=1024&height=1024&model=flux&nologo=true`;
      const pollRes = await fetchImpl(pollUrl, { method: 'GET', signal });
      if (pollRes.ok) {
        const arrBuf = await pollRes.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        if (buf.length > 0 && buf.length <= MAX_GENERATED_IMAGE_BYTES) {
          const mime = pollRes.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
          const safeMime = ALLOWED_IMAGE_MIME_TYPES.has(mime) ? mime : 'image/jpeg';
          const sanitized = await sanitizeImageBuffer(buf, safeMime, ALLOWED_IMAGE_MIME_TYPES);
          return {
            buffer: sanitized.buffer,
            mimeType: sanitized.mimeType,
            width: sanitized.width,
            height: sanitized.height,
            model: 'pollinations/flux'
          };
        }
      }
    } catch (pollErr) {
      if (pollErr?.name === 'AbortError') throw pollErr;
      console.warn('[ImageGen] Public image fallback failed:', pollErr.message);
    }
  }

  throw lastError || Object.assign(new Error('Image generation failed across all configured models.'), {
    status: 502,
    code: 'PROVIDER_ERROR'
  });
}

/**
 * Stores a generated image in Firebase Storage (primary) under user-specific paths,
 * or Cloudinary (fallback when Firebase Storage bucket is unavailable).
 * Returns { storageProvider, storagePath, url, cleanup }.
 */
export async function storeGeneratedImage({
  admin,
  cloudinary,
  isCloudinaryConfigured,
  userId,
  conversationId,
  imageId,
  buffer,
  mimeType
}) {
  const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
  const rawConv = typeof conversationId === 'string' ? conversationId.trim() : '';
  const convSegment = /^[A-Za-z0-9_-]{1,128}$/.test(rawConv) ? rawConv : 'general';
  const storagePath = `users/${userId}/generated-images/${convSegment}/${imageId}.${ext}`;

  // Try Firebase Storage first if Admin Storage is configured
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET || admin?.apps?.[0]?.options?.storageBucket;
  if (admin?.storage && bucketName) {
    try {
      const bucket = admin.storage().bucket(bucketName);
      const file = bucket.file(storagePath);
      await file.save(buffer, {
        metadata: {
          contentType: mimeType,
          metadata: {
            userId,
            conversationId: convSegment,
            imageId
          }
        },
        resumable: false
      });

      const [signedUrl] = await file.getSignedUrl({
        action: 'read',
        expires: Date.now() + 365 * 24 * 60 * 60 * 1000 // 1 year
      });

      return {
        storageProvider: 'firebase_storage',
        storagePath,
        url: signedUrl,
        cleanup: async () => {
          await file.delete({ ignoreNotFound: true }).catch(() => { });
        }
      };
    } catch (storageErr) {
      console.warn('[ImageGen] Firebase Storage upload failed, checking Cloudinary fallback:', storageErr.message);
    }
  }

  // Fallback to Cloudinary if configured
  if (isCloudinaryConfigured?.() && cloudinary?.uploader) {
    const folder = `neobranium/users/${userId}/ai/ai_assistant/conversations/${convSegment}`;
    const uploaded = await cloudinary.uploader.upload(
      `data:${mimeType};base64,${buffer.toString('base64')}`,
      {
        folder,
        public_id: imageId,
        overwrite: true,
        resource_type: 'image'
      }
    );

    return {
      storageProvider: 'cloudinary',
      storagePath: uploaded.public_id,
      url: uploaded.secure_url,
      cleanup: async () => {
        await cloudinary.uploader.destroy(uploaded.public_id).catch(() => { });
      }
    };
  }

  throw Object.assign(
    new Error('No image storage backend (Firebase Storage or Cloudinary) is configured.'),
    { status: 503, code: 'STORAGE_UNAVAILABLE' }
  );
}

/**
 * Generates a unique image ID.
 */
export function createGeneratedImageId() {
  return `img_${crypto.randomUUID().replace(/-/g, '')}`;
}
