import { createPlayback } from '../../src/lib/playback.js';
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
for (const key of ['payload','show','section','row','col']) if (params.has(key)) $(key).value = params.get(key);
let selection, stream, track, player, generation = 0, loading = false, ready = false;
const status = text => { $('status').textContent = text; };
function render() { $('start').textContent = $('testNow').checked ? 'Start test now' : 'Play scheduled show'; $('start').disabled = !selection || !ready || !track || !$('consent').checked || !!player; }
function stop() {
  generation++; loading = false; ready = false; const previous = player; player = null; previous?.stop();
  stream?.getTracks().forEach(t => t.stop()); stream = track = null;
  $('camera').srcObject = null; status('Stopped; camera released.'); render();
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
    const sectionCode = $('section').value;
    const section = Object.hasOwn(show.sections, sectionCode) ? show.sections[sectionCode] : undefined;
    const row = Number($('row').value), col = Number($('col').value);
    if (show.showId !== $('show').value || !section || !$('row').value.trim() || !$('col').value.trim() ||
        !Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= section.rows || col >= section.cols)
      throw new Error('Show ID or seat selection is invalid.');
    if (token !== generation) return;
    selection = { startUtc: show.startUtc, endUtc: show.endUtc, timeline: section.cells[`${row},${col}`] || [] };
    status(`Loaded ${show.showId}; starts ${show.startUtc}.`);
  } catch (error) { if (token === generation) status(error.message); }
  finally { if (token === generation) loading = false; render(); }
};
$('enable').onclick = async () => {
  if (!$('consent').checked) { status('Read and acknowledge the warning first.'); return; }
  stop(); const token = generation;
  try {
    if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires a supported browser and HTTPS.');
    const capture = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
    if (token !== generation || document.hidden) { capture.getTracks().forEach(t=>t.stop()); return; }
    stream = capture; const device = capture.getVideoTracks()[0]; track = device;
    device.addEventListener('ended', () => { if (track === device) stop(); }, {once:true});
    if (track.getCapabilities?.().torch !== true) throw new Error('Torch unavailable on this camera/browser. The website screen fallback is tracked in #23.');
    $('camera').srcObject = stream; await $('camera').play();
    if (token !== generation) return;
    await device.applyConstraints({ advanced: [{ torch: false }] });
    if (token !== generation) return;
    if (device.readyState !== 'live') throw new Error('Camera ended during setup.');
    ready = true; status('Camera ready; video is not recorded.'); render();
  } catch(error) { if (token === generation) { stop(); status(error.message); } }
};
$('start').onclick = () => {
  if (!selection || !ready || !track || !$('consent').checked || document.hidden || loading) return;
  const offset = Number($('offset').value);
  if (!$('offset').value.trim() || !Number.isFinite(offset)) { status('Enter a finite clock correction.'); return; }
  const device = track, token = generation;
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
    player = createPlayback({ ...schedule, clockOffset: () => offset,
      setTorch: on => device.applyConstraints({ advanced: [{ torch: on }] }),
      onError: error => { if (token === generation) { stop(); status(error.message); } } });
    player.start(); status(testNow
      ? 'Test playback starts in one second. Keep this page visible; press Stop to release the camera.'
      : `Playback scheduled for ${schedule.startUtc}. Wait for that UTC time; keep this page visible. Press Stop to release the camera.`); render();
  } catch(error) { stop(); status(error.message); }
};
$('stop').onclick = stop;
for (const key of ['payload','show','section','row','col']) $(key).oninput = () => { stop(); selection = null; render(); };
$('offset').oninput = stop;
$('testNow').onchange = render;
$('consent').onchange = () => { if (!$('consent').checked) stop(); render(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
window.addEventListener('pagehide',stop);
render();
