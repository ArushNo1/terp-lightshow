import { getClockOffsetMs, syncClock } from './clock.js';
import { USE_TIME_OFFSET } from './config.js';

/** Create once at app load. Await ready before playback; never fetch at showtime.
 * Positive offset means server UTC is ahead of the device.
 * Method order: multi-sample time endpoint (`timeUrl`, when given; error about rtt/2), then the HTTP Date
 * header (about 1 s precision), then zero. Failure or an overall timeout fixes the offset at zero.
 * `resync()` repeats the check; the `resyncMs` timer (0 disables) skips a round while `isBusy()` is true,
 * so no sync traffic runs during a playback. Playback freezes its own offset at start().
 */
export function createPlaybackClock({ useTimeOffset = USE_TIME_OFFSET,
  url = new URL('./clock.js', import.meta.url), readOffset = getClockOffsetMs,
  timeUrl = null, sync = syncClock, samples = 8, isBusy = () => false, resyncMs = 300000,
  fetchImpl = globalThis.fetch, timeoutMs = timeUrl ? 3000 : 2000 } = {}) {
  let offset = 0;
  let info = { offsetMs: 0, rttMs: null, method: 'none' };
  let running = null;

  function check() {
    const controller = new AbortController();
    const signalled = (resource, init) => fetchImpl(resource, { ...init, signal: controller.signal });
    let timer;
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => { controller.abort(); resolve(null); }, timeoutMs);
    });
    const attempt = (async () => {
      if (timeUrl) {
        const synced = await sync({ url: timeUrl, samples, fetchImpl: signalled });
        if (synced && Number.isFinite(synced.offsetMs)) return synced;
      }
      if (controller.signal.aborted) return null;
      const value = await readOffset(url, { fetchImpl: signalled });
      return Number.isFinite(value) && value !== 0 ? { offsetMs: value, rttMs: null, method: 'date-header' } : null;
    })().catch(() => null);
    return Promise.race([attempt, timeout]).finally(() => clearTimeout(timer)).then(result => {
      info = result ?? { offsetMs: 0, rttMs: null, method: 'none' };
      offset = info.offsetMs;
    });
  }

  function resync() {
    if (!useTimeOffset) return Promise.resolve();
    running ??= check().finally(() => { running = null; });
    return running;
  }

  const ready = resync();
  if (useTimeOffset && resyncMs > 0) {
    const id = setInterval(() => { if (!isBusy()) void resync(); }, resyncMs);
    id.unref?.();
  }
  return { ready, clockOffset: () => offset, info: () => ({ ...info }), resync };
}
