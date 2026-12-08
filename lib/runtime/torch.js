/** Error codes are stable so the UI can choose a message or the screen fallback. */
export class TorchError extends Error {
  constructor(code, message, cause) {
    super(message, { cause });
    this.name = 'TorchError';
    this.code = code;
  }
}

function cameraError(error) {
  if (error instanceof TorchError) return error;
  const codes = {
    NotAllowedError: ['PERMISSION_DENIED', 'Allow camera access to use the flashlight.'],
    SecurityError: ['PERMISSION_DENIED', 'Camera access is blocked by browser policy.'],
    NotFoundError: ['UNSUPPORTED', 'No camera is available.'],
    NotReadableError: ['CAMERA_UNAVAILABLE', 'The camera is busy or unavailable.']
  };
  const [code, message] = codes[error?.name] || ['DEVICE_ERROR', 'The camera could not apply the flashlight command.'];
  return new TorchError(code, message, error);
}

function verifySetting(track, expected) {
  const reported = track.getSettings?.().torch;
  if (typeof reported === 'boolean' && reported !== expected) {
    throw new TorchError('DEVICE_ERROR', 'The camera did not apply the requested flashlight state.');
  }
}

/** Injectable browser APIs allow lifecycle and permissions tests without a camera. */
export function createTorch({
  mediaDevices = globalThis.navigator?.mediaDevices,
  secureContext = globalThis.isSecureContext,
  document = globalThis.document,
  window = globalThis.window
} = {}) {
  let session = null;

  function release(current) {
    if (session === current) session = null;
    current.cancelled = true;
    current.ready = false;
    document?.removeEventListener('visibilitychange', current.onHidden);
    window?.removeEventListener('pagehide', current.onHidden);
    current.track?.removeEventListener('ended', current.onEnded);
    current.stream?.getTracks().forEach(track => track.stop());
  }

  function getCapabilities() {
    if (!session?.ready || session.track.readyState !== 'live') return null;
    try { return session.track.getCapabilities?.() ?? null; } catch { return null; }
  }

  function isSupported() {
    return Boolean(session?.ready && session.track.readyState === 'live');
  }

  function start() {
    if (session) return session.starting;
    if (!secureContext) return Promise.reject(new TorchError('INSECURE_CONTEXT', 'Open the website over HTTPS to use the camera.'));
    if (!mediaDevices?.getUserMedia) return Promise.reject(new TorchError('UNSUPPORTED', 'Camera access is unavailable in this browser.'));
    if (document?.hidden) return Promise.reject(new TorchError('PAGE_HIDDEN', 'Keep the website visible to start the flashlight.'));

    const current = {
      cancelled: false, ready: false, stream: null, track: null,
      queue: Promise.resolve(), on: false
    };
    current.onHidden = event => {
      if (document?.hidden || event.type === 'pagehide') release(current);
    };
    current.onEnded = () => release(current);
    session = current;
    document?.addEventListener('visibilitychange', current.onHidden);
    window?.addEventListener('pagehide', current.onHidden);

    current.starting = (async () => {
      try {
        // Request inside the user's click call stack, before the first await.
        current.stream = await mediaDevices.getUserMedia({
          audio: false, video: { facingMode: { ideal: 'environment' } }
        });
        if (current.cancelled) throw new TorchError('ABORTED', 'Camera setup was cancelled.');
        current.track = current.stream.getVideoTracks()[0];
        const capability = current.track?.getCapabilities?.().torch;
        const supported = capability === true || (Array.isArray(capability) && capability.includes(true));
        if (!supported) {
          // Firefox grants the camera but never implements the torch constraint.
          const browserCan = mediaDevices.getSupportedConstraints?.().torch === true;
          throw new TorchError('UNSUPPORTED', browserCan
            ? 'This camera does not support flashlight control.'
            : 'This browser cannot control the flashlight. Open this page in Chrome or Safari to use it.');
        }
        current.track.addEventListener('ended', current.onEnded, { once: true });
        await current.track.applyConstraints({ advanced: [{ torch: false }] });
        if (current.cancelled) throw new TorchError('ABORTED', 'Camera setup was cancelled.');
        if (current.track.readyState !== 'live') throw new TorchError('CAMERA_UNAVAILABLE', 'The camera stopped during setup.');
        verifySetting(current.track, false);
        current.ready = true;
      } catch (error) {
        release(current);
        throw cameraError(error);
      }
    })();
    return current.starting;
  }

  function set(on) {
    if (typeof on !== 'boolean') return Promise.reject(new TorchError('INVALID_STATE', 'Torch state must be true or false.'));
    const current = session;
    if (!isSupported()) return Promise.reject(new TorchError('NOT_STARTED', 'Start the camera before changing the flashlight.'));
    const operation = current.queue.then(async () => {
      if (current.cancelled) throw new TorchError('ABORTED', 'The flashlight session has stopped.');
      if (document?.hidden) {
        release(current);
        throw new TorchError('PAGE_HIDDEN', 'Flashlight playback stopped because the page is hidden.');
      }
      if (on === current.on) return;
      try {
        await current.track.applyConstraints({ advanced: [{ torch: on }] });
        if (current.cancelled) throw new TorchError('ABORTED', 'The flashlight session has stopped.');
        if (current.track.readyState !== 'live') throw new TorchError('CAMERA_UNAVAILABLE', 'The camera stopped during the flashlight command.');
        verifySetting(current.track, on);
        current.on = on;
      } catch (error) {
        release(current);
        throw cameraError(error);
      }
    });
    // A rejected request must not leave an unhandled rejection on the queue.
    current.queue = operation.catch(() => {});
    return operation;
  }

  function stop() {
    if (session) release(session);
    // Release capture immediately, including while a device request is pending.
    return Promise.resolve();
  }

  return { isSupported, getCapabilities, start, set, stop };
}

export const torch = createTorch();
export default torch;
