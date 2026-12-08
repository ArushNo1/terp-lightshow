import test from 'node:test';
import assert from 'node:assert/strict';
import { detectBrowser, lightHelp } from '../lib/runtime/lightHelp.js';

const UA = {
  iosSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iosChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iosInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 357.0.0.25.101',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidSamsung: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  androidWebView: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
};

test('detectBrowser finds the OS and browser family that change the fix steps', () => {
  assert.deepEqual(detectBrowser(UA.iosSafari), { os: 'ios', app: 'safari' });
  assert.deepEqual(detectBrowser(UA.iosChrome), { os: 'ios', app: 'chrome' });
  assert.deepEqual(detectBrowser(UA.iosInstagram), { os: 'ios', app: 'in-app' });
  assert.deepEqual(detectBrowser(UA.ipad, 5), { os: 'ios', app: 'safari' }, 'iPadOS reports a Mac UA with touch');
  assert.deepEqual(detectBrowser(UA.ipad, 0), { os: 'other', app: 'browser' });
  assert.deepEqual(detectBrowser(UA.androidChrome), { os: 'android', app: 'chrome' });
  assert.deepEqual(detectBrowser(UA.androidSamsung), { os: 'android', app: 'samsung' });
  assert.deepEqual(detectBrowser(UA.androidWebView), { os: 'android', app: 'in-app' });
  assert.deepEqual(detectBrowser(UA.androidFirefox), { os: 'android', app: 'firefox' });
});

test('no help when the torch is in use or the screen was chosen on purpose', () => {
  assert.equal(lightHelp({ reason: null, userAgent: UA.iosSafari }), null);
  assert.equal(lightHelp({ reason: 'SCREEN_ONLY', userAgent: UA.iosSafari }), null);
});

test('Safari camera denial (including auto-deny) points to Website Settings and the Settings app', () => {
  const help = lightHelp({ reason: 'PERMISSION_DENIED', userAgent: UA.iosSafari });
  assert.match(help.title, /flashlight is off.*screen/);
  assert.match(help.why, /Camera access is blocked/);
  assert.match(help.steps.join(' '), /Website Settings/);
  assert.match(help.steps.join(' '), /Settings app.*Safari > Camera/);
  assert.equal(help.canRetry, true);
});

test('camera denial steps follow the platform', () => {
  assert.match(lightHelp({ reason: 'PERMISSION_DENIED', userAgent: UA.iosChrome }).steps[0], /Apps > Chrome/);
  const android = lightHelp({ reason: 'PERMISSION_DENIED', userAgent: UA.androidSamsung }).steps.join(' ');
  assert.match(android, /Permissions/);
  assert.match(android, /Apps > Samsung Internet > Permissions > Camera/);
  assert.match(lightHelp({ reason: 'PERMISSION_DENIED', userAgent: '' }).steps[0], /site's settings/);
});

test('in-app browsers are told to open the page in Safari or Chrome, with no retry', () => {
  for (const [userAgent, main] of [[UA.iosInstagram, 'Safari'], [UA.androidWebView, 'Chrome']]) {
    const help = lightHelp({ reason: 'PERMISSION_DENIED', userAgent });
    assert.match(help.why, /inside another app/);
    assert.match(help.steps[0], new RegExp(`Open in ${main}`));
    assert.equal(help.canRetry, false);
  }
  // An unknown webview with no camera API is treated the same way.
  assert.match(lightHelp({ reason: 'UNSUPPORTED', userAgent: UA.iosSafari, hasCameraApi: false }).why, /inside another app/);
});

test('no torch control: suggest the main browser where it helps, otherwise reassure', () => {
  const firefox = lightHelp({ reason: 'UNSUPPORTED', userAgent: UA.androidFirefox });
  assert.match(firefox.why, /can't control your flashlight/);
  assert.match(firefox.steps[0], /Open this page in Chrome/);
  const safari = lightHelp({ reason: 'UNSUPPORTED', userAgent: UA.iosSafari });
  assert.ok(!safari.steps.some(step => /Open this page in/.test(step)));
  assert.match(safari.steps.join(' '), /Software Update/);
  assert.match(safari.steps.at(-1), /brightness all the way up/);
  assert.equal(safari.canRetry, false);
});

test('insecure pages and a busy camera get their own explanation', () => {
  const insecure = lightHelp({ reason: 'INSECURE_CONTEXT', userAgent: UA.iosSafari });
  assert.match(insecure.why, /https/); assert.equal(insecure.canRetry, false);
  const busy = lightHelp({ reason: 'CAMERA_UNAVAILABLE', userAgent: UA.androidChrome });
  assert.match(busy.why, /Another app is using your camera/); assert.equal(busy.canRetry, true);
});
