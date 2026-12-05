import { safetySession, flashGuard as sharedFlashGuard } from './safety.js';

/** Browser/Node ES module. Clock and scheduler are injectable for deterministic tests. */
export function createPlayback({ startUtc, endUtc, timeline, clockOffset = () => 0,
  safety = safetySession, flashGuard = sharedFlashGuard,
  setTorch, onError = () => {}, clock = { wall: () => Date.now(), now: () => performance.now(),
    schedule: fn => setTimeout(fn, 10), cancel: id => clearTimeout(id) } }) {
  const start = Date.parse(startUtc), end = Date.parse(endUtc);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || typeof setTorch !== 'function')
    throw new Error('Valid startUtc, endUtc and setTorch are required.');
  const times = [...timeline];
  if (times.length % 2 || times.some((t, i) => !Number.isInteger(t) || t < 0 || t >= end - start ||
      (i > 0 && t <= times[i - 1])))
    throw new Error('Timeline must increase, end OFF, and fit the show duration.');
  let active = false, used = false, timer, pending = false, applied;
  let anchor, mono, failed = false;
  const elapsed = () => anchor + clock.now() - mono - start;
  function desired() {
    const time = elapsed();
    if (!active || time < 0 || time >= end - start) return false;
    let low = 0, high = times.length;
    while (low < high) { const mid = (low + high) >>> 1; if (times[mid] <= time) low = mid + 1; else high = mid; }
    return low % 2 === 1;
  }
  // One request in flight. After completion recompute, so stale ONs cannot follow final OFF.
  function drive() {
    if (pending || failed) return;
    const target = desired();
    if (target === applied || (target && !flashGuard.reserve(clock.now()))) return;
    pending = true;
    let result, asynchronous;
    try { result = setTorch(target); asynchronous = result && typeof result.then === 'function'; }
    catch (error) { if (target) flashGuard.complete(clock.now()); fail(error); return; }
    if (asynchronous) {
      Promise.resolve(result).then(() => complete(target), error => {
        if (target) flashGuard.complete(clock.now());
        fail(error);
      });
    } else complete(target);
  }
  function complete(target) {
    pending = false; applied = target;
    if (target) flashGuard.complete(clock.now());
    drive();
  }
  function fail(error) {
    pending = false; active = false; failed = true; clock.cancel(timer);
    // Attempt one final OFF; never retry an endlessly failing device.
    try { Promise.resolve(setTorch(false)).catch(onError); } catch (offError) { onError(offError); }
    onError(error);
  }
  function tick() {
    if (!active) return;
    if (elapsed() >= end - start) { stop(); return; }
    drive();
    if (active) timer = clock.schedule(tick);
  }
  function stop() { active = false; clock.cancel(timer); drive(); }
  return {
    start() {
      if (!safety.accepted) throw new Error('Accept the flashing lights warning before starting playback.');
      if (used) throw new Error('Create a new playback instance to restart.');
      const offset = clockOffset();
      if (!Number.isFinite(offset)) throw new Error('Clock offset must be finite.');
      used = true; mono = clock.now(); anchor = clock.wall() + offset; active = true; tick();
    },
    stop
  };
}
