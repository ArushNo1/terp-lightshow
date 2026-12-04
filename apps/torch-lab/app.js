import { createPlayback } from '../../src/lib/playback.js';
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
for (const key of ['payload','show','section','row','col']) if (params.has(key)) $(key).value = params.get(key);
let selection, stream, track, player, generation = 0, loading = false;
const status = text => { $('status').textContent = text; };
function render() { $('start').disabled = !selection || !track || !$('consent').checked || !!player; }
function stop() {
  generation++; player?.stop(); player = null;
  stream?.getTracks().forEach(t => t.stop()); stream = track = null;
  $('camera').srcObject = null; status('Stopped; camera released.'); render();
}
function validate(show) {
  const start = Date.parse(show.startUtc), end = Date.parse(show.endUtc);
  if (show.version !== 1 || typeof show.showId !== 'string' || !show.showId ||
      !Number.isFinite(start) || !Number.isFinite(end) || end <= start ||
      !show.startUtc.endsWith('Z') || !show.endUtc.endsWith('Z') || !show.sections || Array.isArray(show.sections))
    throw new Error('Invalid show metadata.');
  for (const section of Object.values(show.sections)) {
    if (!Number.isInteger(section.rows) || section.rows < 1 || !Number.isInteger(section.cols) || section.cols < 1 ||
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
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Payload download failed: ${response.status}`);
    const show = await response.json(); validate(show);
    const section = show.sections[$('section').value];
    const row = Number($('row').value), col = Number($('col').value);
    if (show.showId !== $('show').value || !section || !$('row').value.trim() || !$('col').value.trim() ||
        !Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= section.rows || col >= section.cols)
      throw new Error('Show ID or seat selection is invalid.');
    if (token !== generation) return;
    selection = { startUtc: show.startUtc, endUtc: show.endUtc, timeline: section.cells[`${row},${col}`] || [] };
    status(`Loaded ${show.showId}; starts ${show.startUtc}.`);
  } catch (error) { if (token === generation) status(error.message); }
  finally { loading = false; render(); }
};
$('enable').onclick = async () => {
  if (!$('consent').checked) { status('Read and acknowledge the warning first.'); return; }
  stop(); const token = generation;
  try {
    if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires a supported browser and HTTPS.');
    const capture = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
    if (token !== generation || document.hidden) { capture.getTracks().forEach(t=>t.stop()); return; }
    stream = capture; track = stream.getVideoTracks()[0];
    if (track.getCapabilities?.().torch !== true) throw new Error('Torch unavailable on this camera/browser. The website screen fallback is tracked in #23.');
    $('camera').srcObject = stream; await $('camera').play();
    await track.applyConstraints({ advanced: [{ torch: false }] });
    if (token !== generation) return;
    track.addEventListener('ended',stop,{once:true}); status('Camera ready; video is not recorded.'); render();
  } catch(error) { if (token === generation) { stop(); status(error.message); } }
};
$('start').onclick = () => {
  if (!selection || !track || !$('consent').checked || document.hidden || loading) return;
  const offset = Number($('offset').value);
  if (!$('offset').value.trim() || !Number.isFinite(offset)) { status('Enter a finite clock correction.'); return; }
  const device = track;
  try {
    player = createPlayback({ ...selection, clockOffset: () => offset,
      setTorch: on => device.applyConstraints({ advanced: [{ torch: on }] }),
      onError: error => { stop(); status(error.message); } });
    player.start(); status('Playback scheduled. Keep this page visible; press Stop to release the camera.'); render();
  } catch(error) { stop(); status(error.message); }
};
$('stop').onclick = stop;
for (const key of ['payload','show','section','row','col']) $(key).oninput = () => { stop(); selection = null; render(); };
$('offset').oninput = stop;
$('consent').onchange = () => { if (!$('consent').checked) stop(); render(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
window.addEventListener('pagehide',stop);
render();
