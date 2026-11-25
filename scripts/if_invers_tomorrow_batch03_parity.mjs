// Read-only native-player acceptance check for the batch-003 background cache.
// This creates diagnostic evidence in REPORTS only, never a production receipt.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert.ok(process.argv[i].startsWith('--') && process.argv[i + 1], 'Expected named path arguments');
  args[process.argv[i].slice(2)] = process.argv[i + 1];
}
assert.deepEqual(Object.keys(args).sort(), ['project', 'reports', 'studio']);
const STUDIO = path.resolve(args.studio);
const PROJECT = path.resolve(args.project);
const REPORTS = path.resolve(args.reports);
assert.ok(REPORTS !== PROJECT && !REPORTS.startsWith(PROJECT + path.sep), 'Diagnostics must stay outside project');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const statePath = path.join(PROJECT, 'production/state.json');
const state = read(statePath);
const current = state.stages.find(s => s.id === 'batch-003');
assert.equal(state.project_id, 'da994519839f44edaa07aacd9a6db1db');
assert.equal(current?.status, 'IN_PROGRESS', 'Official manager begin is required before acceptance checks');
assert.deepEqual(current.shots, ['s017', 's018', 's019', 's020', 's021']);
for (const stage of state.stages) {
  if (['intake', 'storyboard', 'style', 'batch-001', 'batch-002'].includes(stage.id)) assert.equal(stage.status, 'APPROVED');
  if (['sound', 'preview', 'final'].includes(stage.id)) assert.equal(stage.status, 'NOT_STARTED');
}
assert.equal(state.stages.find(s => s.id === 'batch-002').review.id, 'd1218693d2e64ff9b12d908e91274caa');
const stateBefore = sha(statePath);
const config = read(path.join(PROJECT, 'config.json'));
assert.equal(config.aspect, '9:16');
assert.equal(config.resolution, '1080p');
assert.equal(config.fps, 24);
const sourceFiles = ['config.json', 'story/shots.json', 'timeline/words.json',
  'scenes/shared/phone.js', 'scenes/shared/captions.js',
  'scenes/batches/batch-003/continuity.js', 'scenes/batches/batch-003/call-arrival.js',
  'scenes/batches/batch-003/final-choice.js'];
const sourceHashes = Object.fromEntries(sourceFiles.map(f => [f, sha(path.join(PROJECT, f))]));
const { verifyRelease } = await import(pathToFileURL(path.join(STUDIO, 'tools/version_guard.mjs')).href);
const guard = verifyRelease(STUDIO);
assert.equal(guard.status, 'PASS');
const { cameraFrameIssues } = await import(pathToFileURL(path.join(STUDIO, 'tools/camera_quality.mjs')).href);
// Resolve Playwright from the verified runtime installation, not repo/scripts.
const requireStudio = createRequire(path.join(STUDIO, 'package.json'));
const { chromium } = requireStudio('playwright');
const channel = process.env.AITRENDS_BROWSER_CHANNEL;
const executable = process.env.AITRENDS_CHROMIUM;
assert.ok(!(channel && executable), 'Select either browser channel or executable');
const supportedChannels = new Set(['chromium', 'chrome', 'chrome-beta', 'chrome-dev', 'chrome-canary',
  'msedge', 'msedge-beta', 'msedge-dev', 'msedge-canary']);
if (channel) assert.ok(supportedChannels.has(channel), 'Unsupported browser channel');
const selection = channel ? { channel } : executable ? { executablePath: executable } : {};
const launch = { ...selection, chromiumSandbox: true, args: [
  '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage',
  ...(process.platform === 'linux' ? ['--use-angle=swiftshader'] : []),
] };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const bundled = new Set(Object.keys(read(path.join(STUDIO, 'release-manifest.json')).files));
function listScenes(dir, prefix) {
  let out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (['.git', 'node_modules', '__pycache__', '.version_guard_backups'].includes(name)) continue;
    const file = path.join(dir, name);
    assert.ok(!fs.lstatSync(file).isSymbolicLink(), 'Scene symlinks are not served');
    if (fs.statSync(file).isDirectory()) out = out.concat(listScenes(file, prefix + '/' + name));
    else if (name.endsWith('.js') && !name.startsWith('_')) out.push(prefix + '/' + name);
  }
  return out;
}
const manifest = listScenes(path.join(PROJECT, 'scenes'), '/project/scenes');
const server = http.createServer((req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/__manifest') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : JSON.stringify(manifest));
    }
    const isProject = url.startsWith('/project/');
    const base = isProject ? PROJECT : STUDIO;
    const file = path.resolve(base, '.' + (isProject ? url.slice(8) : url));
    const rel = path.relative(base, file).split(path.sep);
    const exampleModule = rel[0] === 'examples' && /\.m?js$/.test(file) && bundled.has(rel.join('/'));
    const reserved = isProject
      ? (['production', 'build', 'out'].includes(rel[0]) || rel.some(x => ['.git', 'node_modules', '__pycache__', '.version_guard_backups'].includes(x)))
      : (!['engine', 'node_modules', 'player.html'].includes(rel[0]) && !exampleModule);
    if (reserved || !file.startsWith(base + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404); return res.end();
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  } catch { res.writeHead(400); res.end(); }
});
let browser;
const report = { schema: 'if-invers.batch03-background-cache-parity.v1', status: 'IN_PROGRESS',
  scope: 'Read-only native player diagnostic. Official silent batch preview is still required after this passes.',
  stage: 'batch-003', source_sha256: sourceHashes, production_state_sha256_before: stateBefore,
  engine_release: guard.version, engine_tracked_files: guard.tracked, scale: 0.5, fps: 24,
  browser: { channel: channel || null, sandbox: true, launch_args: launch.args }, cases: [],
  limitations: ['Three representative frames compare cache compositing, not the complete motion sequence.',
    'Caption clearance uses a conservative round-stroke geometry model plus actual loaded-font measurements.',
    'No audio, approval, production receipt or final-delivery certification is created.'] };
const output = path.join(REPORTS, 'background-cache-parity.json');
const saveReport = () => { fs.mkdirSync(REPORTS, { recursive: true }); fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n'); };
try {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  browser = await chromium.launch(launch);
  report.browser.version = browser.version();
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  page.on('console', message => { if (/ERROR|font missing/i.test(message.text())) runtimeErrors.push(message.text()); });
  await page.goto('http://127.0.0.1:' + server.address().port + '/player.html?scale=0.5');
  await page.waitForFunction('window.READY === true || !!window.BOOT_ERROR', null, { timeout: 120000 });
  assert.equal(await page.evaluate(() => window.BOOT_ERROR || null), null);
  const size = await page.evaluate(() => window.OUT);
  assert.deepEqual(size, [540, 960]);
  await page.setViewportSize({ width: size[0], height: size[1] });
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts).map(f => ({ family: f.family, weight: f.weight, style: f.style, status: f.status }));
  });
  assert.equal(fonts.length, 5);
  assert.ok(fonts.every(f => f.status === 'loaded'));
  assert.ok(fonts.some(f => f.family === 'Nunito' && f.weight === '900'));
  report.fonts = fonts;
  for (const item of [{ shot: 's018', seconds: 48.5 }, { shot: 's019', seconds: 50.75 }, { shot: 's020', seconds: 52.75 }]) {
    const frame = Math.round(item.seconds * 24);
    const row = await page.evaluate(async ({ frame, shot }) => {
      const hooks = await import('/project/scenes/batches/batch-003/continuity.js');
      const stats = () => structuredClone(hooks.getBatch03BackgroundCacheStats());
      const canvas = document.getElementById('main');
      const g = canvas.getContext('2d');
      const draw = () => {
        window.renderFrame(frame);
        return { pixels: g.getImageData(0, 0, canvas.width, canvas.height).data,
          structural: window.GET_VISUAL_QC_FRAME(), stats: stats(), errors: [...window.ERRORS] };
      };
      const hash = async data => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
        .map(x => x.toString(16).padStart(2, '0')).join('');
      const diff = (a, b) => {
        if (a.length !== b.length) throw new Error('Pixel buffers differ in length');
        let bytes = 0, pixels = 0, max = 0;
        for (let i = 0; i < a.length; i += 4) {
          let changed = false;
          for (let c = 0; c < 4; c++) { const d = Math.abs(a[i + c] - b[i + c]); if (d) { bytes++; changed = true; if (d > max) max = d; } }
          if (changed) pixels++;
        }
        return { differing_bytes: bytes, differing_pixels: pixels, max_channel_difference: max };
      };
      if (!stats().enabled) throw new Error('Cache must be enabled by default');
      hooks.setBatch03BackgroundCacheEnabled(false); hooks.clearBatch03BackgroundCache();
      const baseline = draw();
      hooks.setBatch03BackgroundCacheEnabled(true); hooks.clearBatch03BackgroundCache();
      const cold = draw();
      const warm = draw();
      const result = { shot, frame, global_seconds: frame / 24,
        raw_rgba_bytes: baseline.pixels.length,
        baseline_sha256: await hash(baseline.pixels), cold_sha256: await hash(cold.pixels), warm_sha256: await hash(warm.pixels),
        cold_difference: diff(baseline.pixels, cold.pixels), warm_difference: diff(baseline.pixels, warm.pixels),
        passes: Object.fromEntries([['disabled', baseline], ['cold_enabled', cold], ['warm_enabled', warm]]
          .map(([key, value]) => [key, { structural: value.structural, cache: value.stats, errors: value.errors }])) };
      hooks.clearBatch03BackgroundCache();
      return result;
    }, { frame, shot: item.shot });
    report.cases.push(row); saveReport();
    assert.deepEqual(runtimeErrors, []);
    assert.equal(row.cold_difference.differing_bytes, 0, item.shot + ' cold cache changes pixels');
    assert.equal(row.warm_difference.differing_bytes, 0, item.shot + ' warm cache changes pixels');
    for (const pass of Object.values(row.passes)) {
      assert.deepEqual(pass.errors, []);
      assert.equal(pass.structural.cameras.length, 1, 'Exactly one main native Camera V2 observation is required');
      assert.equal(pass.structural.cameras[0].shot_id, item.shot);
      assert.deepEqual(pass.structural.cameraExpected, [item.shot]);
      assert.equal(cameraFrameIssues(pass.structural).filter(x => x.severity === 'error').length, 0);
    }
    assert.equal(row.passes.disabled.cache.enabled, false);
    assert.ok(row.passes.disabled.cache.bypasses > 0);
    assert.ok(row.passes.cold_enabled.cache.misses > 0 && row.passes.cold_enabled.cache.entries > 0);
    assert.ok(row.passes.warm_enabled.cache.hits > row.passes.cold_enabled.cache.hits, 'Warm render did not reuse cached pixels');
    assert.ok(row.passes.warm_enabled.cache.entries <= 3 && row.passes.warm_enabled.cache.bytes <= 24 * 1024 * 1024);
    console.log('[background cache parity] ' + item.shot + ' frame ' + frame + ': zero differing bytes, warm hit observed');
  }
  report.caption_clearance = await page.evaluate(async () => {
    const { E, FONTS, measure } = await import('/engine/core.js');
    const { sampleCamera, worldToScreen } = await import('/engine/camera-v2.js');
    const { visibleCaption } = await import('/project/scenes/shared/captions.js');
    const { fingerTip } = await import('/project/scenes/shared/phone.js');
    const { CHOICE_CAPTION_LAYOUT: layout, BATCH03_CHOICE_CAMERA_PLANS: plans } = await import('/project/scenes/batches/batch-003/final-choice.js');
    const g = document.getElementById('main').getContext('2d');
    const pointSegment = (p, a, b) => {
      const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
      const u = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
      return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy);
    };
    const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const between = (p, a, b) => p.x >= Math.min(a.x, b.x) - 1e-8 && p.x <= Math.max(a.x, b.x) + 1e-8 && p.y >= Math.min(a.y, b.y) - 1e-8 && p.y <= Math.max(a.y, b.y) + 1e-8;
    const intersects = (a, b, c, d) => {
      const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
      if (((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) && ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0))) return true;
      return (Math.abs(abC) < 1e-8 && between(c, a, b)) || (Math.abs(abD) < 1e-8 && between(d, a, b)) ||
        (Math.abs(cdA) < 1e-8 && between(a, c, d)) || (Math.abs(cdB) < 1e-8 && between(b, c, d));
    };
    const segmentRectangle = (a, b, r) => {
      const corners = [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }];
      const inside = p => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
      if (inside(a) || inside(b)) return 0;
      let distance = Infinity;
      for (let j = 0; j < 4; j++) {
        const c = corners[j], d = corners[(j + 1) % 4];
        if (intersects(a, b, c, d)) return 0;
        distance = Math.min(distance, pointSegment(a, c, d), pointSegment(b, c, d), pointSegment(c, a, b), pointSegment(d, a, b));
      }
      return distance;
    };
    let checked = 0, captionFrames = 0, worst = null;
    for (let frame = 1240; frame < 1402; frame++) {
      checked++;
      const globalT = frame / E.fps, shot = E.shots.find(s => s.start <= globalT && globalT < s.end);
      if (!shot || !['s020', 's021'].includes(shot.id)) throw new Error('Caption frame escaped the authorized ending');
      const words = visibleCaption({ shot, globalT });
      if (!words.length) continue;
      captionFrames++;
      const line = words.map(w => w.word).join(' ');
      let size = 64;
      while (size > 44 && measure(g, line, size, FONTS.ui, 900) > 840) size -= 2;
      const total = measure(g, line, size, FONTS.ui, 900);
      const r = { x: layout.centerX - layout.scale * (total / 2 + 26), y: layout.anchorY - layout.scale * 51,
        w: layout.scale * (total + 52), h: layout.scale * 102 };
      const camera = sampleCamera(plans[shot.id], globalT - shot.start, { width: E.W, height: E.H });
      const tip = fingerTip(globalT), bend = { x: tip.x + 92, y: tip.y + 168 };
      const paths = [
        { width: 106, points: [{ x: 1130, y: 1950 }, { x: 1040, y: 1687 }, { x: bend.x + 33, y: bend.y + 126 }] },
        { width: 46, points: [{ x: bend.x + 21, y: bend.y + 112 }, bend, tip] },
        { width: 28, points: [{ x: bend.x + 55, y: bend.y + 80 }, { x: bend.x + 75, y: bend.y + 33 }] },
      ];
      for (const stroke of paths) {
        const points = stroke.points.map(p => worldToScreen(camera, p));
        for (let j = 1; j < points.length; j++) {
          const gap = segmentRectangle(points[j - 1], points[j], r) - stroke.width * camera.scale / 2;
          if (!worst || gap < worst.logical_gap) worst = { frame, global_seconds: globalT, shot: shot.id, caption: line,
            measured_width: total, caption_font_size: size, caption_rect: r, hand_stroke_width: stroke.width,
            logical_gap: gap, preview_pixel_gap: gap * E.PX };
        }
      }
    }
    return { status: worst && worst.logical_gap > 0 ? 'PASS' : 'FAIL', method: 'Loaded native Nunito font and conservative capsule-to-rectangle clearance; no additional full-frame rasterization',
      layout, checked_frames: checked, caption_frames: captionFrames, worst };
  });
  assert.equal(report.caption_clearance.status, 'PASS', 'Caption plate intersects the modeled right-hand strokes');
  assert.equal(report.caption_clearance.checked_frames, 162);
  assert.deepEqual(runtimeErrors, []);
  report.production_state_sha256_after = sha(statePath);
  assert.equal(report.production_state_sha256_after, stateBefore, 'Acceptance check changed production state');
  for (const [file, hash] of Object.entries(sourceHashes)) assert.equal(sha(path.join(PROJECT, file)), hash);
  report.status = 'PASS'; report.completed_at = new Date().toISOString();
  saveReport();
  console.log('[background cache parity] PASS: three exact native-frame comparisons; caption clearance positive; project state unchanged');
} catch (error) {
  report.status = 'FAIL'; report.error = error.message; report.completed_at = new Date().toISOString();
  saveReport(); console.error('[background cache parity] FAIL: ' + error.message); process.exitCode = 1;
} finally {
  try { await browser?.close(); } finally { if (server.listening) await new Promise(resolve => server.close(resolve)); }
}
