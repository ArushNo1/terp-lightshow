/** Plain-language help for a phone that fell back to screen output (#175).
 * Pure: the caller passes the fallback reason from `light.fallbackReason` and the browser facts,
 * so every reason/browser combination is unit tested without a phone.
 */

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Snapchat|musical_ly|TikTok|BytedanceWebview|Twitter|LinkedInApp|Line\/|GSA\/|Pinterest|Discord|GroupMe|wv\)/;

/** Coarse browser family; only what changes the fix steps. */
export function detectBrowser(userAgent = '', maxTouchPoints = 0) {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  const os = ios ? 'ios' : /Android/.test(userAgent) ? 'android' : 'other';
  let app = 'browser';
  if (IN_APP.test(userAgent)) app = 'in-app';
  else if (/CriOS/.test(userAgent)) app = 'chrome';
  else if (/FxiOS|Firefox\//.test(userAgent)) app = 'firefox';
  else if (/EdgiOS|EdgA\//.test(userAgent)) app = 'edge';
  else if (/SamsungBrowser/.test(userAgent)) app = 'samsung';
  else if (ios) app = 'safari';
  else if (/Chrome\//.test(userAgent)) app = 'chrome';
  return { os, app };
}

const APP_NAMES = { chrome: 'Chrome', firefox: 'Firefox', edge: 'Edge', samsung: 'Samsung Internet', safari: 'Safari' };
const MAIN_BROWSER = { ios: 'Safari', android: 'Chrome', other: 'your main browser' };

function permissionSteps({ os, app }) {
  if (os === 'ios' && app === 'safari') return [
    'Tap the page menu (aA or the icon) at the left of the address bar, then Website Settings.',
    'Set Camera to Allow.',
    'If Camera was already Allow: open the Settings app, go to Apps > Safari > Camera (or Safari > Camera on older iPhones) and choose Ask or Allow.',
    'Come back and tap "Try flashlight again" above. If it still uses the screen, reload this page.',
  ];
  if (os === 'ios') return [
    `Open the Settings app, go to Apps > ${APP_NAMES[app] || 'your browser'}, and turn Camera on.`,
    'Come back and tap "Try flashlight again" above. If it still uses the screen, reload this page.',
  ];
  if (os === 'android') return [
    'Tap the icon at the left of the address bar, then Permissions (or Site settings).',
    'Set Camera to Allow.',
    `If Camera is not listed: open Settings > Apps > ${APP_NAMES[app] || 'your browser'} > Permissions > Camera and choose Allow.`,
    'Come back and tap "Try flashlight again" above. If it still uses the screen, reload this page.',
  ];
  return [
    "Open this site's settings in your browser (usually the icon at the left of the address bar) and allow the camera.",
    'Come back and tap "Try flashlight again" above. If it still uses the screen, reload this page.',
  ];
}

/**
 * @param {{ reason: string | null, userAgent?: string, maxTouchPoints?: number, hasCameraApi?: boolean }} input
 * @returns {null | { title: string, why: string, steps: string[], canRetry: boolean }}
 *   null when no help is needed (torch in use, or the fan chose the screen on purpose).
 */
export function lightHelp({ reason, userAgent = '', maxTouchPoints = 0, hasCameraApi = true }) {
  if (!reason || reason === 'SCREEN_ONLY') return null;
  const browser = detectBrowser(userAgent, maxTouchPoints);
  const title = 'Your flashlight is off, so your screen is lighting up instead.';
  const main = MAIN_BROWSER[browser.os];
  if (browser.app === 'in-app' || (reason === 'UNSUPPORTED' && !hasCameraApi)) return {
    title,
    why: "This page is open inside another app, and that app's browser can't use your flashlight.",
    steps: [
      `Tap the app's menu (... or the share icon) and choose "Open in ${main}" (or "Open in browser").`,
      `Or scan the event QR code again with your camera app, which opens ${main}.`,
      'Until then, turn your screen brightness all the way up.',
    ],
    canRetry: false,
  };
  if (reason === 'PERMISSION_DENIED') return {
    title,
    why: 'Camera access is blocked for this site. The flashlight is controlled through the camera, and the video is never recorded.',
    steps: permissionSteps(browser),
    canRetry: true,
  };
  if (reason === 'INSECURE_CONTEXT') return {
    title,
    why: "This page isn't on a secure (https) link, so the browser keeps the camera off.",
    steps: ['Open the link from the event QR code (it starts with https://).'],
    canRetry: false,
  };
  if (reason === 'CAMERA_UNAVAILABLE') return {
    title,
    why: 'Another app is using your camera.',
    steps: ['Close other apps that use the camera (camera, video calls, scanners).', 'Come back and tap "Try flashlight again" above.'],
    canRetry: true,
  };
  // UNSUPPORTED with a camera API: the browser opened the camera but exposes no flashlight control.
  const otherBrowser = (browser.os === 'ios' && browser.app !== 'safari') || (browser.os === 'android' && browser.app !== 'chrome');
  return {
    title,
    why: "This browser can't control your flashlight.",
    steps: [
      ...(otherBrowser ? [`Open this page in ${main} and try again; it can often control the flashlight.`] : []),
      ...(browser.os === 'ios' ? ['Updating iOS (Settings > General > Software Update) can add flashlight control.'] : []),
      'Otherwise you are all set: turn your screen brightness all the way up and keep this page open.',
    ],
    canRetry: false,
  };
}
