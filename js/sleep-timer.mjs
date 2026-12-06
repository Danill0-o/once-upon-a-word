export function createSleepTimer(onExpire, {
  now = Date.now,
  schedule = setTimeout,
  cancel = clearTimeout
} = {}) {
  let deadline = null;
  let timeout;

  function clear() {
    cancel(timeout);
    deadline = null;
  }

  function check() {
    if (deadline === null || now() < deadline) return false;
    clear();
    onExpire();
    return true;
  }

  function wake() {
    if (!check() && deadline !== null) {
      timeout = schedule(wake, deadline - now());
    }
  }

  function start(minutes) {
    clear();
    deadline = now() + minutes * 60_000;
    timeout = schedule(wake, deadline - now());
    return deadline;
  }

  return { start, clear, check };
}
