export function createBoundedTaskQueue({ concurrency = 2, maxQueued = 4, onError = console.error } = {}) {
  const maxConcurrent = Math.max(1, Math.floor(Number(concurrency) || 1));
  const queueLimit = Math.max(0, Math.floor(Number(maxQueued) || 0));
  const pending = [];
  let active = 0;

  function pump() {
    while (active < maxConcurrent && pending.length) {
      const task = pending.shift();
      active++;
      Promise.resolve()
        .then(task)
        .catch(error => onError(error))
        .finally(() => {
          active--;
          pump();
        });
    }
  }

  return {
    enqueue(task) {
      if (typeof task !== 'function') throw new TypeError('A queued task must be a function.');
      if (active >= maxConcurrent && pending.length >= queueLimit) return false;
      pending.push(task);
      pump();
      return true;
    },
    get activeCount() {
      return active;
    },
    get pendingCount() {
      return pending.length;
    }
  };
}
