import { getClockOffsetMs } from './clock.js';
import { USE_TIME_OFFSET } from './config.js';

/** Create once at app load. Await ready before playback; never fetch at showtime.
 * Positive offset means server UTC is ahead of the device. Header precision is
 * about 1 s. Failure or a 2 s timeout fixes this session's offset at zero.
 */
export function createPlaybackClock({ useTimeOffset = USE_TIME_OFFSET,
  url = new URL('./clock.js', import.meta.url), readOffset = getClockOffsetMs,
  fetchImpl = globalThis.fetch, timeoutMs = 2000 } = {}) {
  let offset = 0;
  let ready = Promise.resolve();
  if (useTimeOffset) {
    const controller = new AbortController();
    let timer;
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => { controller.abort(); resolve(0); }, timeoutMs);
    });
    const check = Promise.resolve().then(() => readOffset(url, {
      fetchImpl: (resource, init) => fetchImpl(resource, { ...init, signal: controller.signal }),
    }));
    ready = Promise.race([check, timeout]).catch(() => 0).then(value => {
      offset = Number.isFinite(value) ? value : 0;
    }).finally(() => clearTimeout(timer));
  }
  return { ready, clockOffset: () => offset };
}
