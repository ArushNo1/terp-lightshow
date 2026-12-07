import { createPlaybackClock } from '../../lib/runtime/playbackClock.js';
import { createPlayback } from '../../lib/runtime/playback.js';
import { createTorch } from '../../lib/runtime/torch.js';
import { createLight } from '../../lib/runtime/light.js';
import { createScreenFlash } from '../../lib/runtime/screenFlash.js';
const playbackClock = createPlaybackClock();
const torch = createTorch();
const light = createLight({ torchDriver: torch, screenDriver: createScreenFlash({ onStop: () => { if (ready) stop(); } }) });
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
for (const key of ['payload','show','section','row','col']) if (params.has(key)) $(key).value = params.get(key);
let selection, player, generation = 0, loading = false, ready = false, finishTimer;
const status = text => { $('status').textContent = text; };
function renderPlan() {
  $('plan').textContent = !selection ? 'Load show to see the pulse timing.' : $('testNow').checked
    ? 'After Start: ' + selection.timeline.filter((_, i) => i % 2 === 0).map((t, i) =>
        `pulse ${i + 1} at ${(1 + t / 1000).toFixed(1)} s for ${(selection.timeline[i * 2 + 1] - t)} ms`).join('; ')
    : `Scheduled UTC start: ${selection.startUtc}.`;
}
function render() { renderPlan(); $('start').textContent = $('testNow').checked ? 'Start test now' : 'Play scheduled show'; $('start').disabled = !selection || !ready || !light.isSupported() || !$('consent').checked || !!player; }
function stop() {
  generation++; loading = false; ready = false; const previous = player; player = null; previous?.stop();
  clearTimeout(finishTimer);
  void light.stop(); status('Stopped; camera released.'); render();
}
function validate(show) {
  if (!show || typeof show !== 'object' || Object.keys(show).length !== 5) throw new Error('Invalid show payload.');
  const start = Date.parse(show.startUtc), end = Date.parse(show.endUtc);
  if (show.version !== 1 || typeof show.showId !== 'string' || !show.showId ||
      !Number.isFinite(start) || !Number.isFinite(end) || end <= start ||
      typeof show.startUtc !== 'string' || typeof show.endUtc !== 'string' || !show.startUtc.endsWith('Z') || !show.endUtc.endsWith('Z') || !show.sections || typeof show.sections !== 'object' || !Object.keys(show.sections).length || Array.isArray(show.sections))
    throw new Error('Invalid show metadata.');
  for (const [code, section] of Object.entries(show.sections)) {
    if (!code || !section || typeof section !== 'object' || Object.keys(section).length !== 3 ||
        !Number.isInteger(section.rows) || section.rows < 1 || !Number.isInteger(section.cols) || section.cols < 1 ||
        !section.cells || typeof section.cells !== 'object' || Array.isArray(section.cells)) throw new Error('Invalid section.');
    for (const [key, timeline] of Object.entries(section.cells)) {
      if (!/^(0|[1-9]\d*),(0|[1-9]\d*)$/.test(key)) throw new Error('Invalid seat key.');
      const [r,c] = key.split(',').map(Number);
      if (r >= section.rows || c >= section.cols || !Array.isArray(timeline)) throw new Error('Invalid cell.');
      createPlayback({ startUtc: show.startUtc, endUtc: show.endUtc, timeline, setTorch() {} });
      if (timeline.some((time, i) => i >= 2 && i % 2 === 0 && time - timeline[i - 2] < 334))
        throw new Error('ON transitions must be at least 334 ms apart.');
    }
  }
}
$('load').onclick = async () => {
  stop(); selection = null; render();
  const token = generation; loading = true;
  try {
    const url = new URL($('payload').value, location.href);
    if (url.origin !== location.origin) throw new Error('Payload must be on the same origin.');
    const response = await fetch(url, { cache: 'no-store', redirect: 'error' });
    if (!response.ok) throw new Error(`Payload download failed: ${response.status}`);
    const show = await response.json(); validate(show);
    await playbackClock.ready;
    const sectionCode = $('section').value;
    const section = Object.hasOwn(show.sections, sectionCode) ? show.sections[sectionCode] : undefined;
    const row = Number($('row').value), col = Number($('col').value);
    if (show.showId !== $('show').value || !section || !$('row').value.trim() || !$('col').value.trim() ||
        !Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= section.rows || col >= section.cols)
      throw new Error('Show ID or seat selection is invalid.');
    if (token !== generation) return;
    selection = { startUtc: show.startUtc, endUtc: show.endUtc, timeline: section.cells[`${row},${col}`] || [] };
    status($('testNow').checked
      ? `Loaded ${show.showId}: ${selection.timeline.length / 2} pulses, ${Date.parse(selection.endUtc) - Date.parse(selection.startUtc)} ms duration. Start test begins in 1 second; sample dates are ignored.`
      : `Loaded ${show.showId}; starts ${show.startUtc}.`);
  } catch (error) { if (token === generation) status(error.message); }
  finally { if (token === generation) loading = false; render(); }
};
$('enable').onclick = async () => {
  if (!$('consent').checked) { status('Read and acknowledge the warning first.'); return; }
  if (!selection) { status('Load a show before enabling the light.'); return; }
  if (!$('offset').value.trim() || !Number.isFinite(Number($('offset').value))) { status('Enter a finite clock correction.'); return; }
  stop(); const token = generation;
  try {
    await light.start({ screenOnly: $('screenOnly').checked });
    if (token !== generation) return;
    ready = true;
    if (light.mode === 'torch') {
      const ua = navigator.userAgent || '';
      const safari = ua.match(/Version\/([\d.]+).*Safari\//)?.[1];
      const capability = torch.getCapabilities()?.torch;
      $('deviceInfo').textContent = safari
        ? `Browser: Safari ${safari}; track.getCapabilities().torch: ${JSON.stringify(capability ?? null)}`
        : `Browser: ${ua || 'unknown'}; track.getCapabilities().torch: ${JSON.stringify(capability ?? null)}`;
    } else {
      $('deviceInfo').textContent = `Browser: ${navigator.userAgent || 'unknown'}; torch capability: unavailable/not measured; screen fallback selected.`;
    }
    status(light.mode === 'screen' ? 'Screen fallback ready; camera released.' : 'Camera ready; video is not recorded.'); render();
    // The screen overlay covers the form; its acknowledgment starts the loaded show.
    if (light.mode === 'screen') {
      if (selection) $('start').onclick();
      else { stop(); status('Load a show before enabling the screen fallback.'); }
    }
  } catch(error) { if (token === generation) { stop(); status(error.message); } }
};
$('start').onclick = () => {
  if (ready && !light.isSupported()) { stop(); status('Camera stopped. Enable camera again.'); return; }
  if (!selection || !ready || !$('consent').checked || document.hidden || loading) return;
  const offset = playbackClock.clockOffset() + Number($('offset').value);
  if (!$('offset').value.trim() || !Number.isFinite(offset)) { stop(); status('Enter a finite clock correction.'); return; }
  const token = generation;
  try {
    const testNow = $('testNow').checked;
    let schedule = selection;
    if (testNow) {
      const start = Date.now() + offset + 1000;
      const duration = Date.parse(selection.endUtc) - Date.parse(selection.startUtc);
      schedule = { ...selection, startUtc: new Date(start).toISOString(), endUtc: new Date(start + duration).toISOString() };
    }
    if (!testNow && Date.now() + offset >= Date.parse(selection.endUtc)) {
      stop();
      status('This show has ended. Load a payload with a new UTC start and end time.');
      return;
    }
    let hasFlashed = false;
    player = createPlayback({ ...schedule, clockOffset: () => offset,
      safety: { get accepted() { return $('consent').checked; } },
      setTorch: async on => {
        if (token !== generation) return;
        if (!light.isSupported()) throw new Error('Camera stopped during playback. Enable camera again.');
        await light.set(on);
        if (on) hasFlashed = true;
        if (hasFlashed && token === generation) status(on
          ? (light.mode === 'screen' ? 'ON command applied to screen.' : 'ON command applied. Check the rear flashlight.')
          : 'OFF command applied. Keep this page visible.');
      },
      onError: error => { if (token === generation) { stop(); status(error.message); } } });
    player.start(); status(testNow
      ? 'Test playback starts in one second. Keep this page visible; press Stop to release the camera.'
      : `Playback scheduled for ${schedule.startUtc}. Wait for that UTC time; keep this page visible. Press Stop to release the camera.`); render();
    if (token === generation) {
      const finishAt = performance.now() + Date.parse(schedule.endUtc) - Date.now() - offset;
      function finishTest() {
        if (token !== generation) return;
        const remaining = finishAt - performance.now();
        if (remaining > 0) { finishTimer = setTimeout(finishTest, Math.min(remaining, 60000)); return; }
        stop(); status(testNow ? 'Test complete; camera released.' : 'Show complete; light stopped and camera released.');
      }
      finishTimer = setTimeout(finishTest, Math.min(Math.max(0, finishAt - performance.now()), 60000));
    }
  } catch(error) { stop(); status(`${error.code || error.name}: ${error.message}`); }
};
$('stop').onclick = stop;
for (const key of ['payload','show','section','row','col']) $(key).oninput = () => { stop(); selection = null; render(); };
$('offset').oninput = stop;
$('screenOnly').onchange = stop;
$('testNow').onchange = render;
$('consent').onchange = () => { if (!$('consent').checked) stop(); render(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
window.addEventListener('pagehide',stop);
render();
