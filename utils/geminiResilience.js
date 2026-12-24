function waitBeforeRetry(delayMs, signal) {
  if (signal?.aborted) {
    return Promise.reject(signal.reason || new Error('AI request was cancelled.'));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason || new Error('AI request was cancelled.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Retries a transient Gemini 5xx once on the selected model, then makes one
 * attempt with an alternate configured model. Non-transient errors pass through.
 */
export async function callWithGeminiFallback({
  models,
  request,
  signal,
  retryDelayMs = 500,
  wait = waitBeforeRetry
}) {
  const candidates = [...new Set((models || []).filter(model => typeof model === 'string' && model.length > 0))];
  if (!candidates.length) throw new TypeError('At least one Gemini model is required.');
  if (typeof request !== 'function') throw new TypeError('A Gemini request function is required.');

  let lastError;
  for (let modelIndex = 0; modelIndex < candidates.length; modelIndex++) {
    const model = candidates[modelIndex];
    if (signal?.aborted) throw signal.reason || new Error('AI request was cancelled.');
    try {
      return await request(model);
    } catch (error) {
      const providerStatus = Number(error?.providerStatus);
      if (providerStatus < 500 || providerStatus > 599 || signal?.aborted) throw error;
      lastError = error;
    }

    // Retry the selected model once, then try the configured fallback model.
    if (modelIndex === 0) {
      await wait(retryDelayMs, signal);
      try {
        return await request(model);
      } catch (error) {
        const providerStatus = Number(error?.providerStatus);
        if (providerStatus < 500 || providerStatus > 599 || signal?.aborted) throw error;
        lastError = error;
      }
    }
  }

  if (lastError && Number(lastError.providerStatus) >= 500 && Number(lastError.providerStatus) <= 599) {
    const unavailable = new Error('Gemini is temporarily unavailable. Please wait a moment and retry the evaluation.');
    unavailable.status = 503;
    unavailable.providerStatus = lastError.providerStatus;
    throw unavailable;
  }
  throw lastError || new Error('Gemini request failed.');
}
