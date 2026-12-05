import torch from './torch.js';
import screenFlash from './screenFlash.js';

/** Select only after camera setup: torch.isSupported() is false before start(). */
export function createLight({ torchDriver = torch, screenDriver = screenFlash, now = () => performance.now() } = {}) {
  let driver, starting, generation = 0, lastOn = -Infinity, on = false;
  const active = () => driver === screenDriver ? screenDriver.isActive : driver?.isSupported();
  async function stop() {
    generation++;
    driver = null;
    on = false;
    starting = null;
    await Promise.all([torchDriver.stop(), screenDriver.stop()]);
  }
  function start({ screenOnly = false } = {}) {
    if (starting) return starting;
    if (active()) return Promise.resolve();
    driver = null;
    on = false;
    const token = ++generation;
    starting = (async () => {
      try { if (!screenOnly) await torchDriver.start(); }
      catch (error) {
        if (!['UNSUPPORTED', 'PERMISSION_DENIED', 'INSECURE_CONTEXT', 'CAMERA_UNAVAILABLE'].includes(error.code)) throw error;
      }
      if (token !== generation) throw new Error('Light setup cancelled.');
      if (!screenOnly && torchDriver.isSupported()) driver = torchDriver;
      else {
        await torchDriver.stop();
        if (token !== generation) throw new Error('Light setup cancelled.');
        driver = screenDriver;
        await driver.start();
      }
      if (token !== generation) throw new Error('Light setup cancelled.');
    })().catch(error => { if (token === generation) driver = null; throw error; }).finally(() => { if (token === generation) starting = null; });
    return starting;
  }
  return { start, stop,
    isSupported: () => Boolean(active()),
    get mode() { return driver === screenDriver ? 'screen' : driver === torchDriver ? 'torch' : null; },
    async set(target) {
      if (!active()) throw new Error('Start the light before playback.');
      if (target === true && !on && now() - lastOn < 334) throw new Error('ON commands must be at least 334 milliseconds apart.');
      if (target === true && !on) lastOn = now();
      const token = generation;
      await driver.set(target);
      if (target === true) lastOn = now();
      if (token === generation) on = target;
    }
  };
}
export default createLight();
