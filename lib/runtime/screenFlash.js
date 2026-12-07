import { TorchError } from './torch.js';

/** White/black screen driver. start() waits for the user's warning acknowledgment. */
export function createScreenFlash({ document = globalThis.document, window = globalThis.window,
  wakeLock = globalThis.navigator?.wakeLock, onStop = () => {}, now = () => performance.now() } = {}) {
  let session;
  let lastOn = -Infinity;
  const isSupported = () => Boolean(document?.body);
  function stop() {
    const current = session;
    if (!current) return Promise.resolve();
    session = null;
    current.cancelled = true;
    current.root.remove();
    document.removeEventListener('visibilitychange', current.onHidden);
    window?.removeEventListener('pagehide', current.onHidden);
    current.reject?.(new TorchError('ABORTED', 'Screen setup was cancelled.'));
    onStop();
    return Promise.resolve(current.lock?.release()).catch(() => {});
  }
  function start() {
    if (session) return session.starting;
    if (!isSupported()) return Promise.reject(new TorchError('UNSUPPORTED', 'Screen output requires a document body.'));
    if (document.hidden) return Promise.reject(new TorchError('PAGE_HIDDEN', 'Keep this page visible.'));
    const current = { on: false, ready: false, cancelled: false };
    session = current;
    const root = current.root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:black;color:white;padding:0;';
    const panel = document.createElement('div');
    panel.style.cssText = 'padding:24px;font:18px system-ui;max-width:36rem;';
    const text = document.createElement('p');
    text.textContent = 'Flashing lights can affect people with photosensitivity. Turn your screen brightness to maximum in your phone settings. Keep this page visible during playback.';
    const ready = document.createElement('button');
    ready.textContent = 'I have read the warning — start screen';
    const status = current.status = document.createElement('p');
    status.setAttribute('role', 'status');
    const close = document.createElement('button');
    close.textContent = 'Stop screen';
    close.style.cssText = 'position:absolute;bottom:16px;right:16px;padding:12px;';
    close.onclick = () => { void stop(); };
    panel.append(text, ready);
    root.append(panel, status, close);
    document.body.append(root);
    current.onHidden = event => {
      if (document.hidden || event.type === 'pagehide') void stop();
    };
    document.addEventListener('visibilitychange', current.onHidden);
    window?.addEventListener('pagehide', current.onHidden);
    current.starting = new Promise((resolve, reject) => {
      current.reject = reject;
      ready.onclick = () => {
        if (current.cancelled || current.ready) return;
        current.ready = true;
        current.reject = null;
        panel.remove();
        status.textContent = 'Keep this page visible.';
        // Request from the click handler; lack/denial of Wake Lock does not block output.
        if (wakeLock?.request) {
          try {
            Promise.resolve(wakeLock.request('screen')).then(lock => {
              if (current.cancelled) { void Promise.resolve(lock.release()).catch(() => {}); return; }
              current.lock = lock;
              status.textContent = 'Screen awake. Keep this page visible.';
              lock.addEventListener('release', () => {
                if (!current.cancelled) status.textContent = 'Screen sleep prevention ended. Keep your screen awake manually.';
              });
            }).catch(() => { if (!current.cancelled) status.textContent = 'Cannot prevent screen sleep. Keep your screen awake manually.'; });
          } catch {
            status.textContent = 'Cannot prevent screen sleep. Keep your screen awake manually.';
          }
        } else status.textContent = 'Screen sleep prevention unavailable. Keep your screen awake manually.';
        resolve();
      };
    });
    return current.starting;
  }
  function set(on) {
    if (typeof on !== 'boolean') return Promise.reject(new TorchError('INVALID_STATE', 'Screen state must be true or false.'));
    if (!session?.ready) return Promise.reject(new TorchError('NOT_STARTED', 'Start the screen before playback.'));
    if (on === session.on) return Promise.resolve();
    if (on && now() - lastOn < 334) return Promise.reject(new TorchError('RATE_LIMIT', 'ON commands must be at least 334 milliseconds apart.'));
    if (on) lastOn = now();
    session.on = on;
    session.root.style.background = on ? 'white' : 'black';
    session.root.style.color = on ? 'black' : 'white';
    return Promise.resolve();
  }
  return { isSupported, start, set, stop, get isActive() { return Boolean(session?.ready); } };
}
export const screenFlash = createScreenFlash();
export default screenFlash;
