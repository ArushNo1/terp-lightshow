/** One acknowledgment per page session. Reloading the page requires consent again. */
export function createSafetySession({ document = globalThis.document, window = globalThis.window } = {}) {
  let accepted = false, pending;
  function request() {
    if (accepted) return Promise.resolve();
    if (pending) return pending;
    if (!document?.body || document.hidden) return Promise.reject(new Error('Keep the page visible to read the flashing lights warning.'));
    const previousFocus = document.activeElement;
    const root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#111;color:white;padding:24px;font:18px system-ui;overflow:auto;';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Flashing lights warning');
    const text = document.createElement('p');
    text.textContent = 'Warning: this show uses flashing lights. Flashing lights can trigger seizures or discomfort for people with photosensitivity. If this affects you, do not continue.';
    const accept = document.createElement('button');
    accept.textContent = 'I have read the warning — continue';
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    root.append(text, accept, cancel);
    document.body.append(root);
    let resolve, reject;
    pending = new Promise((yes, no) => { resolve = yes; reject = no; });
    const result = pending;
    let finished = false;
    function finish(ok) {
      if (finished) return;
      finished = true;
      if (ok) accepted = true;
      root.remove();
      document.removeEventListener('visibilitychange', onHidden);
      window?.removeEventListener('pagehide', onHidden);
      root.removeEventListener('keydown', onKey);
      pending = null;
      previousFocus?.focus?.();
      if (ok) resolve();
      else reject(new Error('Flashing lights warning was not accepted.'));
    }
    function onHidden(event) { if (document.hidden || event.type === 'pagehide') finish(false); }
    function onKey(event) {
      if (event.key === 'Escape') { event.preventDefault(); finish(false); }
      if (event.key === 'Tab') {
        event.preventDefault();
        (document.activeElement === accept ? cancel : accept).focus?.();
      }
    }
    root.addEventListener('keydown', onKey);
    accept.onclick = () => finish(true);
    cancel.onclick = () => finish(false);
    document.addEventListener('visibilitychange', onHidden);
    window?.addEventListener('pagehide', onHidden);
    accept.focus?.();
    return result;
  }
  return { request, get accepted() { return accepted; } };
}

/** Reserve ON at dispatch, then extend cooldown through asynchronous completion. */
export function createFlashGuard() {
  let lastOn = -Infinity, pending = false;
  return {
    reserve(now) { if (pending || now - lastOn < 334) return false; pending = true; lastOn = now; return true; },
    complete(now) { pending = false; lastOn = Math.max(lastOn, now); }
  };
}
/**
 * Validate one seat's explicit `{ time, action }` events for playback. Times are
 * nonnegative integers, strictly increasing and before `durationMs`; actions alternate
 * starting with `on` and the last is `off`. Returns a frozen copy. Flash rate is not
 * rejected here: the flash guard clamps ON commands at runtime.
 */
export function checkEvents(events, durationMs) {
  if (!Array.isArray(events)) throw new Error('Timeline must be an array of events.');
  const copy = events.map(event => Object.freeze({ time: event?.time, action: event?.action }));
  if (copy.length % 2 || copy.some(({ time, action }, i) => !Number.isInteger(time) || time < 0 ||
      time >= durationMs || (i > 0 && time <= copy[i - 1].time) || action !== (i % 2 ? 'off' : 'on')))
    throw new Error('Timeline must increase, alternate ON/OFF from ON, end OFF, and fit the show duration.');
  return Object.freeze(copy);
}

export const safetySession = createSafetySession();
export const flashGuard = createFlashGuard();
