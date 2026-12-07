import torch from './torch.js';
import screenFlash from './screenFlash.js';

/** Select only after camera setup: torch.isSupported() is false before start(). */
export function createLight({ torchDriver = torch, screenDriver = screenFlash } = {}) {
  let driver, starting, generation = 0;
  const active = () => driver === screenDriver ? screenDriver.isActive : driver?.isSupported();
  async function stop() {
    generation++;
    driver = null;
    starting = null;
    await Promise.all([torchDriver.stop(), screenDriver.stop()]);
  }
  function start({ screenOnly = false } = {}) {
    if (starting) return starting;
    if (active()) return Promise.resolve();
    driver = null;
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
    get mode() { return active() ? (driver === screenDriver ? 'screen' : 'torch') : null; },
    async set(target) {
      if (!active()) throw new Error('Start the light before playback.');
      await driver.set(target);
    }
  };
}
export default createLight();
