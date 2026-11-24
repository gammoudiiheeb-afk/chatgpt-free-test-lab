import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const results = process.env.AITRENDS_PREFLIGHT_RESULTS;
if (!results) throw new Error('AITRENDS_PREFLIGHT_RESULTS must name the evidence directory');
const output = path.resolve(results);
const framesDir = path.join(output, 'frames');
const width = 320, height = 180, fps = 24, frameCount = 24;
const launchArguments = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const evidence = {
  schema: 'aitrends.environment-preflight.v1',
  scope: 'environment preflight only',
  mission003Acceptance: false,
  status: 'RUNNING',
  githubSha: process.env.GITHUB_SHA ?? null,
  githubRunId: process.env.GITHUB_RUN_ID ?? null,
  startedAt: new Date().toISOString(),
  nodeVersion: process.version,
  browser: { channel: 'chrome', chromiumSandboxRequested: true, launchArguments },
  canvas: { width, height, fps, intendedDurationSeconds: 1, expectedFrames: frameCount, frames: [] },
  webgl: { modeRequested: 'swiftshader', passed: false },
};

const html = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;background:#0f172a;overflow:hidden}canvas{display:block}</style>
</head><body><canvas id="scene" width="${width}" height="${height}"></canvas>
<script>
window.drawFrame = index => {
  const canvas = document.getElementById('scene');
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas2D unavailable');
  const t = index / ${fps};
  g.fillStyle = '#0f172a'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#cbd5e1'; g.font = '16px sans-serif';
  g.fillText('aiTrends environment preflight', 18, 30);
  g.strokeStyle = '#64748b'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(18, 132); g.lineTo(302, 132); g.stroke();
  g.fillStyle = '#fbbf24'; g.beginPath();
  g.arc(24 + 280 * t, 92 + 18 * Math.sin(t * Math.PI * 2), 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#38bdf8'; g.fillRect(18, 151, 284 * (index + 1) / ${frameCount}, 8);
  return { timeSeconds: t, backgroundPixel: Array.from(g.getImageData(0, 0, 1, 1).data) };
};
window.checkWebGL = () => {
  const canvas = document.createElement('canvas'); canvas.width = 8; canvas.height = 8;
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
  if (!gl) return { available: false, passed: false, reason: 'WebGL2 unavailable' };
  gl.viewport(0, 0, 8, 8); gl.clearColor(0.25, 0.5, 0.75, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.finish();
  const pixel = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  const error = gl.getError();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const expected = [64, 128, 191, 255];
  return {
    available: true, renderer, pixel: Array.from(pixel), expectedPixel: expected, error,
    passed: !gl.isContextLost() && error === gl.NO_ERROR && expected.every((n, i) => Math.abs(pixel[i] - n) <= 2)
  };
};
</script></body></html>`;

let browser, server;
const fail = error => {
  evidence.status = 'FAIL';
  (evidence.errors ??= []).push(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
};

try {
  await fs.mkdir(framesDir, { recursive: true });
  assert.match(evidence.githubSha ?? '', /^[a-f0-9]{40}$/i, 'GITHUB_SHA must identify the tested commit');
  server = http.createServer((request, response) => {
    if (request.url !== '/') { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(html);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  evidence.loopbackUrl = `http://127.0.0.1:${server.address().port}/`;
  // Use Ubuntu's already-installed Chrome channel, whose normal sandbox works
  // under the runner's existing AppArmor policy. Do not relax OS restrictions.
  browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true, args: launchArguments, timeout: 30000 });
  evidence.browser.version = browser.version();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(15000);
  const response = await page.goto(evidence.loopbackUrl, { waitUntil: 'load', timeout: 30000 });
  assert.equal(response?.status(), 200, 'Chromium must reach the loopback HTTP server');

  evidence.webgl = { ...evidence.webgl, ...await page.evaluate(() => window.checkWebGL()) };
  assert.equal(evidence.webgl.passed, true, 'WebGL2 software rendering/readback must pass');
  for (let index = 0; index < frameCount; index++) {
    const sample = await page.evaluate(i => window.drawFrame(i), index);
    assert.deepEqual(sample.backgroundPixel, [15, 23, 42, 255], 'Canvas2D pixel readback must match');
    const file = `frame-${String(index).padStart(4, '0')}.png`;
    const png = await page.screenshot({ path: path.join(framesDir, file), type: 'png' });
    evidence.canvas.frames.push({ index, timeSeconds: sample.timeSeconds, file: `frames/${file}`, sha256: createHash('sha256').update(png).digest('hex') });
  }
  evidence.canvas.renderedFrames = evidence.canvas.frames.length;
  evidence.canvas.uniqueFrames = new Set(evidence.canvas.frames.map(frame => frame.sha256)).size;
  evidence.canvas.firstLastDiffer = evidence.canvas.frames[0].sha256 !== evidence.canvas.frames.at(-1).sha256;
  assert.equal(evidence.canvas.renderedFrames, frameCount, 'All 24 frames must be captured');
  assert.equal(evidence.canvas.uniqueFrames, frameCount, 'Every animation frame must differ');
  assert.equal(evidence.canvas.firstLastDiffer, true, 'First and last screenshots must differ');
  await fs.copyFile(path.join(output, evidence.canvas.frames[0].file), path.join(output, 'first-frame.png'));
  await fs.copyFile(path.join(output, evidence.canvas.frames.at(-1).file), path.join(output, 'last-frame.png'));
  evidence.canvas.passed = true;
  evidence.status = 'PASS';
} catch (error) {
  fail(error);
} finally {
  if (browser) {
    try { await browser.close(); } catch (error) { fail(error); }
  }
  if (server) {
    try {
      server.closeAllConnections();
      if (server.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    } catch (error) { fail(error); }
  }
  evidence.canvas.renderedFrames = evidence.canvas.frames.length;
  evidence.finishedAt = new Date().toISOString();
  await fs.mkdir(output, { recursive: true });
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(evidence, null, 2) + '\n');
}

console.log(`Environment preflight only: ${evidence.status}; ${evidence.canvas.renderedFrames}/${frameCount} frames; ${path.join(output, 'browser.json')}`);
if (evidence.errors) console.error(evidence.errors.join('\n'));
