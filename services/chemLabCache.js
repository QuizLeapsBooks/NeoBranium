/**
 * NeoMind Virtual Chemistry Lab — Verified Definition Cache & Token Optimization
 *
 * - Caches ONLY validated, user-agnostic reaction definitions (versioned key).
 * - Deduplicates identical concurrent generation requests.
 * - Tracks internal developer-level token/cost optimization metrics.
 */

const CACHE_SCHEMA_VERSION = 'v1';
const MAX_CACHE_ENTRIES = 100;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

const verifiedCache = new Map(); // key -> { value, expiresAt }
const inFlightRequests = new Map(); // key -> Promise

const metrics = {
  totalRequests: 0,
  prebuiltHits: 0,
  cacheHits: 0,
  aiRequests: 0,
  deduplicatedHits: 0,
  failedValidations: 0,
  estimatedTokensSaved: 0
};

export function normalizeChemQueryKey(query) {
  const cleaned = String(query || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  return `${CACHE_SCHEMA_VERSION}:${cleaned}`;
}

export function getCachedChemResponse(query) {
  const key = normalizeChemQueryKey(query);
  const entry = verifiedCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    verifiedCache.delete(key);
    return null;
  }
  // Refresh LRU order
  verifiedCache.delete(key);
  verifiedCache.set(key, entry);
  metrics.cacheHits++;
  metrics.estimatedTokensSaved += 850;
  return entry.value;
}

export function setCachedChemResponse(query, validatedValue) {
  if (!validatedValue || typeof validatedValue !== 'string') return;
  const key = normalizeChemQueryKey(query);
  if (verifiedCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = verifiedCache.keys().next().value;
    if (oldestKey) verifiedCache.delete(oldestKey);
  }
  verifiedCache.set(key, {
    value: validatedValue,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

export async function deduplicateChemRequest(query, fn) {
  const key = normalizeChemQueryKey(query);
  if (inFlightRequests.has(key)) {
    metrics.deduplicatedHits++;
    return inFlightRequests.get(key);
  }
  const promise = Promise.resolve().then(fn).finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

export function buildPrebuiltChemLabResponse(reaction) {
  if (!reaction || !reaction.id) return null;
  metrics.totalRequests++;
  metrics.prebuiltHits++;
  metrics.estimatedTokensSaved += 1200;

  const reactantsList = reaction.reactants
    .map(r => `- **${r.formula}${r.state}** — ${r.name}`)
    .join('\n');
  const productsList = reaction.products
    .map(p => `- **${p.formula}${p.state}** — ${p.name}`)
    .join('\n');

  return [
    `### ${reaction.title}`,
    `**Reaction Type:** ${reaction.category}`,
    `**Balanced Equation:** \`${reaction.equation}\``,
    '',
    '**Reactants:**',
    reactantsList,
    '',
    '**Products:**',
    productsList,
    '',
    `**Key Mechanism:** ${reaction.molecular?.explanation || ''}`,
    '',
    '```chem-lab',
    JSON.stringify({ reactionId: reaction.id, title: reaction.title }),
    '```'
  ].join('\n');
}

export function recordChemMetric(type, tokens = 0) {
  metrics.totalRequests++;
  if (type === 'ai_request') metrics.aiRequests++;
  if (type === 'failed_validation') metrics.failedValidations++;
  if (tokens > 0) metrics.estimatedTokensSaved += tokens;
}

export function getChemLabInternalMetrics() {
  return {
    ...metrics,
    cacheSize: verifiedCache.size,
    schemaVersion: CACHE_SCHEMA_VERSION
  };
}

export function clearChemLabCacheForTests() {
  verifiedCache.clear();
  inFlightRequests.clear();
  metrics.totalRequests = 0;
  metrics.prebuiltHits = 0;
  metrics.cacheHits = 0;
  metrics.aiRequests = 0;
  metrics.deduplicatedHits = 0;
  metrics.failedValidations = 0;
  metrics.estimatedTokensSaved = 0;
}
