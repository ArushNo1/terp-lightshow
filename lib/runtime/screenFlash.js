import { TorchError } from './torch.js';

/** White/black full-screen driver. start() shows the overlay and requests a wake lock.
 * `panel` (optional element) is shown on the overlay, e.g. to explain why the screen is in use. */
export function createScreenFlash({ document = globalThis.document, window = globalThis.window,
  wakeLock = globalThis.navigator?.wakeLock, onStop = () => {}, panel = null } = {}) {
  let session;
  const isSupported = () => Boolean(document?.body);
  function stop() {
    const current = session;
    if (!current) return Promise.resolve();
    session = null;
    current.cancelled = true;
    current.root.remove();
    document.removeEventListener('visibilitychange', current.onHidden);
    window?.removeEventListener('pagehide', current.onHidden);
    onStop();
    return Promise.resolve(current.lock?.release()).catch(() => {});
  }
  function start() {
    if (session) return session.starting;
    if (!isSupported()) return Promise.reject(new TorchError('UNSUPPORTED', 'Screen output requires a document body.'));
    if (document.hidden) return Promise.reject(new TorchError('PAGE_HIDDEN', 'Keep this page visible.'));
    const current = { on: false, ready: true, cancelled: false };
    session = current;
    const root = current.root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:black;color:white;padding:0;';
    const status = current.status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.style.cssText = 'padding:24px;font:18px system-ui;';
    status.textContent = 'Turn screen brightness to maximum and keep this page visible.';
    const close = document.createElement('button');
    close.textContent = 'Stop screen';
    close.style.cssText = 'position:absolute;bottom:16px;right:16px;padding:12px;color:black;background:white;';
    close.onclick = () => { void stop(); };
    root.append(status, ...(panel ? [panel] : []), close);
    document.body.append(root);
    current.onHidden = event => {
      if (document.hidden || event.type === 'pagehide') void stop();
    };
    document.addEventListener('visibilitychange', current.onHidden);
    window?.addEventListener('pagehide', current.onHidden);
    // Lack or denial of Wake Lock does not block output.
    if (wakeLock?.request) {
      try {
        Promise.resolve(wakeLock.request('screen')).then(lock => {
          if (current.cancelled) { void Promise.resolve(lock.release()).catch(() => {}); return; }
          current.lock = lock;
          lock.addEventListener('release', () => {
            if (!current.cancelled) status.textContent = 'Screen sleep prevention ended. Keep your screen awake manually.';
          });
        }).catch(() => { if (!current.cancelled) status.textContent = 'Cannot prevent screen sleep. Keep your screen awake manually.'; });
      } catch {
        status.textContent = 'Cannot prevent screen sleep. Keep your screen awake manually.';
      }
    }
    current.starting = Promise.resolve();
    return current.starting;
  }
  function set(on) {
    if (typeof on !== 'boolean') return Promise.reject(new TorchError('INVALID_STATE', 'Screen state must be true or false.'));
    if (!session?.ready) return Promise.reject(new TorchError('NOT_STARTED', 'Start the screen before playback.'));
    if (on === session.on) return Promise.resolve();
    session.on = on;
    session.root.style.background = on ? 'white' : 'black';
    session.root.style.color = on ? 'black' : 'white';
    return Promise.resolve();
  }
  return { isSupported, start, set, stop, get isActive() { return Boolean(session?.ready); } };
}
export const screenFlash = createScreenFlash();
export default screenFlash;
