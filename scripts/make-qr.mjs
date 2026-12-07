// Generate the one-QR-for-everyone assets: SVG, PNG and a printable one-page HTML sheet.
// Usage: node scripts/make-qr.mjs <site-url> [--show <id>] [--out <dir>]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const QR_OPTIONS = { errorCorrectionLevel: 'M', margin: 4 };

export function buildJoinUrl(siteUrl, showId) {
  const url = new URL(siteUrl);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error(`site URL must be http(s): ${siteUrl}`);
  if (showId) url.searchParams.set('show', showId);
  return url.toString();
}

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function renderSheet(url, svg) {
  const shown = escapeHtml(url.replace(/^https?:\/\//, ''));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Join the light show</title>
<style>
  @page { size: letter portrait; margin: 0.75in; }
  body { font-family: system-ui, sans-serif; text-align: center; margin: 0; }
  h1 { font-size: 40pt; margin: 0.4in 0 0.2in; }
  .qr { width: 6in; height: 6in; margin: 0 auto; }
  .qr svg { width: 100%; height: 100%; }
  .url { font: 20pt ui-monospace, monospace; margin: 0.2in 0; word-break: break-all; }
  p.how { font-size: 18pt; margin: 0.2in auto; max-width: 6.5in; }
</style>
</head>
<body>
<h1>Scan to join the light show</h1>
<div class="qr">${svg}</div>
<div class="url">${shown}</div>
<p class="how">Enter your section code, turn your screen brightness all the way up, and keep this page open until the show ends.</p>
</body>
</html>
`;
}

export async function makeQr({ siteUrl, showId, outDir }) {
  const url = buildJoinUrl(siteUrl, showId);
  const svg = await QRCode.toString(url, { ...QR_OPTIONS, type: 'svg' });
  const png = await QRCode.toBuffer(url, { ...QR_OPTIONS, type: 'png', width: 1024 });
  await mkdir(outDir, { recursive: true });
  const files = { svg: path.join(outDir, 'qr.svg'), png: path.join(outDir, 'qr.png'), sheet: path.join(outDir, 'qr-sheet.html') };
  await writeFile(files.svg, svg);
  await writeFile(files.png, png);
  await writeFile(files.sheet, renderSheet(url, svg));
  return { url, files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const take = (flag) => {
    const i = args.indexOf(flag);
    return i < 0 ? undefined : args.splice(i, 2)[1];
  };
  const showId = take('--show');
  const outDir = take('--out') ?? 'out/qr';
  const siteUrl = args[0];
  if (!siteUrl) {
    console.error('usage: node scripts/make-qr.mjs <site-url> [--show <id>] [--out <dir>]');
    process.exit(2);
  }
  const { url, files } = await makeQr({ siteUrl, showId, outDir });
  console.log(`QR for ${url}`);
  for (const f of Object.values(files)) console.log(`  ${f}`);
}
