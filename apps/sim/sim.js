// Browser glue for the simulator: loads a payload, draws the grid, drives the model each frame.
import { createSimulator } from './model.js';

const $ = id => document.getElementById(id);
const canvas = $('grid'), ctx = canvas.getContext('2d');
const playButton = $('play'), scrub = $('scrub'), clockOut = $('clock'), status = $('status');
const MAX_FRAME_MS = 100; // A backgrounded tab resumes without a huge jump.
let sim = null, cell = 20, lastFrame = null;
const PAD = 12, LABEL = 18;

function load(payload, source) {
  try {
    sim = createSimulator(payload);
  } catch (error) {
    sim = null;
    status.textContent = `Cannot preview ${source}: ${error.message}`;
    playButton.disabled = scrub.disabled = true;
    return;
  }
  status.textContent = '';
  const { width, height } = sim.layout;
  cell = Math.max(4, Math.min(40, Math.floor(860 / Math.max(1, width))));
  canvas.width = PAD * 2 + width * cell;
  canvas.height = PAD * 2 + LABEL + height * cell;
  scrub.max = String(sim.durationMs);
  scrub.value = '0';
  playButton.disabled = scrub.disabled = false;
  render();
}

function render() {
  if (!sim) return;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = '12px system-ui, sans-serif';
  ctx.textBaseline = 'top';
  for (const section of sim.layout.sections) {
    const x = PAD + section.x * cell, y = PAD + LABEL + section.y * cell;
    ctx.strokeStyle = '#333';
    ctx.strokeRect(x + 0.5, y + 0.5, section.cols * cell - 1, section.rows * cell - 1);
    ctx.fillStyle = '#888';
    ctx.fillText(section.code, x + 2, PAD);
  }
  const radius = Math.max(1.5, cell * 0.35);
  for (const seat of sim.layout.seats) {
    ctx.fillStyle = sim.isOn(seat.id) ? '#ffe680' : '#2a2a2a';
    ctx.beginPath();
    ctx.arc(PAD + (seat.x + 0.5) * cell, PAD + LABEL + (seat.y + 0.5) * cell, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  scrub.value = String(sim.time);
  clockOut.textContent = `${(sim.time / 1000).toFixed(2)} / ${(sim.durationMs / 1000).toFixed(2)} s`;
  playButton.textContent = sim.playing ? 'Pause' : 'Play';
}

function frame(now) {
  if (sim?.playing && lastFrame !== null) sim.advance(Math.min(MAX_FRAME_MS, now - lastFrame));
  lastFrame = now;
  render();
  requestAnimationFrame(frame);
}

playButton.addEventListener('click', () => {
  if (!sim) return;
  if (sim.playing) sim.pause(); else sim.play();
  render();
});
scrub.addEventListener('input', () => { if (sim) { sim.seek(Number(scrub.value)); render(); } });

$('file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try { load(JSON.parse(await file.text()), file.name); }
  catch (error) { status.textContent = `Cannot read ${file.name}: ${error.message}`; }
});

async function loadFromQuery() {
  const param = new URLSearchParams(location.search).get('payload');
  if (!param) return;
  let url;
  try { url = new URL(param, location.href); } catch { url = null; }
  if (!url || url.origin !== location.origin) {
    status.textContent = 'The payload parameter must be a same-origin URL.';
    return;
  }
  try {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    load(await response.json(), url.pathname);
  } catch (error) {
    status.textContent = `Cannot load ${url.pathname}: ${error.message}`;
  }
}

loadFromQuery();
requestAnimationFrame(frame);
