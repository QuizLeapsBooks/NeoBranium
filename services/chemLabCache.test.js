import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeChemQueryKey,
  getCachedChemResponse,
  setCachedChemResponse,
  deduplicateChemRequest,
  buildPrebuiltChemLabResponse,
  getChemLabInternalMetrics,
  clearChemLabCacheForTests
} from './chemLabCache.js';
import { CHEM_LAB_REACTIONS } from '../htmls/bot/chem-lab-data.js';

test('buildPrebuiltChemLabResponse generates compact verified response with zero AI tokens', () => {
  clearChemLabCacheForTests();
  const reply = buildPrebuiltChemLabResponse(CHEM_LAB_REACTIONS.zn_hcl);
  assert.ok(reply.includes('Zinc + Dilute Hydrochloric Acid'));
  assert.ok(reply.includes('```chem-lab'));
  assert.ok(reply.includes('"reactionId":"zn_hcl"'));

  const metrics = getChemLabInternalMetrics();
  assert.equal(metrics.prebuiltHits, 1);
  assert.equal(metrics.aiRequests, 0);
  assert.ok(metrics.estimatedTokensSaved >= 1200);
});

test('chemLabCache isolates normalized keys, caches validated responses, and deduplicates concurrent requests', async () => {
  clearChemLabCacheForTests();
  assert.equal(normalizeChemQueryKey('  Zinc + HCl!! '), 'v1:zinc + hcl');
  assert.equal(getCachedChemResponse('unknown reaction'), null);

  setCachedChemResponse('copper oxide and sulfuric acid', '```chem-lab\n{"title":"CuO + H2SO4"}\n```');
  const hit = getCachedChemResponse('Copper Oxide and Sulfuric Acid!');
  assert.ok(hit && hit.includes('CuO + H2SO4'));

  let execCount = 0;
  const [r1, r2] = await Promise.all([
    deduplicateChemRequest('same query', async () => { execCount++; return 'ok'; }),
    deduplicateChemRequest('same query', async () => { execCount++; return 'ok'; })
  ]);
  assert.equal(execCount, 1);
  assert.equal(r1, 'ok');
  assert.equal(r2, 'ok');
  assert.equal(getChemLabInternalMetrics().deduplicatedHits, 1);
});
