import test from 'node:test';
import assert from 'node:assert/strict';
import { callWithGeminiFallback } from './geminiResilience.js';

test('Gemini resilience retries a transient primary failure then uses fallback model', async () => {
  const calls = [];
  const result = await callWithGeminiFallback({
    models: ['vision-primary', 'vision-fallback'],
    wait: async () => {},
    request: async model => {
      calls.push(model);
      if (calls.length < 3) {
        const error = new Error('provider unavailable');
        error.providerStatus = 503;
        throw error;
      }
      return 'evaluation-json';
    }
  });

  assert.equal(result, 'evaluation-json');
  assert.deepEqual(calls, ['vision-primary', 'vision-primary', 'vision-fallback']);
});

test('Gemini resilience does not retry non-transient request errors', async () => {
  let calls = 0;
  await assert.rejects(() => callWithGeminiFallback({
    models: ['vision-primary', 'vision-fallback'],
    request: async () => {
      calls++;
      const error = new Error('invalid request');
      error.providerStatus = 400;
      throw error;
    }
  }), /invalid request/);
  assert.equal(calls, 1);
});

test('Gemini resilience returns a clear temporary-unavailable error after retries', async () => {
  await assert.rejects(
    () => callWithGeminiFallback({
      models: ['vision-primary', 'vision-fallback'],
      wait: async () => {},
      request: async () => {
        const error = new Error('Gemini service error: 503');
        error.providerStatus = 503;
        throw error;
      }
    }),
    error => error.status === 503 && /temporarily unavailable/.test(error.message)
  );
});
