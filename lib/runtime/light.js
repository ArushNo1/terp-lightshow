import torch from './torch.js';
import screenFlash from './screenFlash.js';

/** Torch setup failures that fall back to screen output instead of failing the start. */
export const FALLBACK_CODES = ['UNSUPPORTED', 'PERMISSION_DENIED', 'INSECURE_CONTEXT', 'CAMERA_UNAVAILABLE'];

/** Select only after camera setup: torch.isSupported() is false before start(). */
export function createLight({ torchDriver = torch, screenDriver = screenFlash } = {}) {
  let driver, starting, fallbackReason = null, generation = 0;
  const active = () => driver === screenDriver ? screenDriver.isActive : driver?.isSupported();
  async function stop() {
    generation++;
    driver = null;
    starting = null;
    fallbackReason = null;
    await Promise.all([torchDriver.stop(), screenDriver.stop()]);
  }
  function start({ screenOnly = false } = {}) {
    if (starting) return starting;
    if (active()) return Promise.resolve();
    driver = null;
    fallbackReason = null;
    const token = ++generation;
    let reason = screenOnly ? 'SCREEN_ONLY' : 'UNSUPPORTED';
    starting = (async () => {
      try { if (!screenOnly) await torchDriver.start(); }
      catch (error) {
        if (!FALLBACK_CODES.includes(error.code)) throw error;
        reason = error.code;
      }
      if (token !== generation) throw new Error('Light setup cancelled.');
      if (!screenOnly && torchDriver.isSupported()) driver = torchDriver;
      else {
        await torchDriver.stop();
        if (token !== generation) throw new Error('Light setup cancelled.');
        driver = screenDriver;
        fallbackReason = reason;
        await driver.start();
      }
      if (token !== generation) throw new Error('Light setup cancelled.');
    })().catch(error => { if (token === generation) { driver = null; fallbackReason = null; } throw error; }).finally(() => { if (token === generation) starting = null; });
    return starting;
  }
  return { start, stop,
    isSupported: () => Boolean(active()),
    /** Why screen output was chosen: a TorchError code or 'SCREEN_ONLY'; null when not on screen. */
    get fallbackReason() { return active() && driver === screenDriver ? fallbackReason : null; },
    get mode() { return active() ? (driver === screenDriver ? 'screen' : 'torch') : null; },
    async set(target) {
      if (!active()) throw new Error('Start the light before playback.');
      await driver.set(target);
    }
  };
}
export default createLight();
