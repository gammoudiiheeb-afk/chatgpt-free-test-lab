// Mission 003 acceptance checks: world geometry, frame-order independence and
// composition are asserted from the public state, not implementation helpers.
import assert from 'node:assert/strict';
import { createCameraPlan, sampleCamera, worldToScreen, screenToWorld, cameraLayer } from '../engine/camera-v2.js';
import { cameraView, scenery, SET, LENSES } from '../engine/cinematic-stage.js';
import { E, ease, setStyle } from '../engine/core.js';
import { beginVisualQCFrame, beginVisualQCShot, getVisualQCFrame } from '../engine/visual-qc-observer.js';
import { cameraFrameIssues, createCameraAudit } from './camera_quality.mjs';
import { buildVisualQualityReport } from './visual_quality.mjs';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`PASS ${name}`); };
const near = (actual, expected, tolerance = 1e-7) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `${actual} differs from ${expected} by more than ${tolerance}`);
const landscape = { width: 1920, height: 1080 };
const portrait = { width: 1080, height: 1920 };
const world = { x: -1000, y: -500, width: 6000, height: 2400 };
const base = extra => ({ world, duration: 4, mode: 'locked', height: 650, ...extra });
const finiteState = state => {
  for (const key of ['cx', 'cy', 'height', 'width', 'scale']) assert.ok(Number.isFinite(state[key]), key);
  assert.ok(state.height > 0 && state.width > 0 && state.scale > 0);
};
const containedWorld = state => {
  finiteState(state);
  const v = state.visible, w = state.world, eps = 1e-6;
  assert.ok(v.x >= w.x - eps && v.y >= w.y - eps, 'visible start is inside world');
  assert.ok(v.x + v.width <= w.x + w.width + eps, 'visible right is inside world');
  assert.ok(v.y + v.height <= w.y + w.height + eps, 'visible bottom is inside world');
  near(v.x + v.width / 2, state.cx); near(v.y + v.height / 2, state.cy);
};
const insideSafe = state => {
  const { viewport: v, safeArea: s } = state, eps = 1e-5;
  for (const target of state.targets) {
    const b = target.screen;
    assert.ok(b.x >= s.left * v.width - eps, `${target.id} violates left safety`);
    assert.ok(b.y >= s.top * v.height - eps, `${target.id} violates top safety`);
    assert.ok(b.x + b.width <= (1 - s.right) * v.width + eps, `${target.id} violates right safety`);
    assert.ok(b.y + b.height <= (1 - s.bottom) * v.height + eps, `${target.id} violates bottom safety`);
  }
};
const noErrors = s => assert.equal(s.issues.filter(i => i.severity === 'error').length, 0, JSON.stringify(s.issues));
const traceContext = () => {
  const calls = [];
  return { calls, save: () => calls.push(['save']), restore: () => calls.push(['restore']),
    translate: (...v) => calls.push(['translate', ...v]), scale: (...v) => calls.push(['scale', ...v]) };
};

test('arbitrary origins, dimensions and aspect ratios keep every sampled viewport inside the world', () => {
  for (const bounds of [
    { x: 0, y: 0, width: 1200, height: 800 },
    { x: -1700, y: -850, width: 3300, height: 1700 },
    { x: 12000, y: 8000, width: 4100, height: 950 },
  ]) for (const viewport of [landscape, portrait, { width: 1000, height: 1000 }]) {
    const plan = createCameraPlan({ world: bounds, duration: 3, mode: 'pan', height: bounds.height * 0.4,
      from: { x: bounds.x, y: bounds.y }, to: { x: bounds.x + bounds.width, y: bounds.y + bounds.height } });
    for (let f = 0; f <= 72; f++) containedWorld(sampleCamera(plan, f / 24, viewport));
  }
});

test('wide pan moves across a genuinely larger world', () => {
  const plan = createCameraPlan(base({ mode: 'pan', lens: 'wide', height: undefined,
    from: { x: 900, y: 700 }, to: { x: 3300, y: 700 } }));
  const a = sampleCamera(plan, 0, landscape), b = sampleCamera(plan, 4, landscape);
  assert.ok(b.cx - a.cx > 1000, 'wide framing must not freeze a feasible pan');
  containedWorld(a); containedWorld(b);
});

test('all declared camera modes return valid finite states', () => {
  for (const mode of ['locked', 'pan', 'dolly', 'follow', 'reveal', 'two', 'insert']) {
    const plan = createCameraPlan(base({ mode,
      targets: [{ id: 'a', box: { x: 900, y: 450, width: 100, height: 200 } },
        { id: 'b', box: { x: 1200, y: 450, width: 100, height: 200 } }],
      ...(['pan', 'dolly', 'reveal'].includes(mode) ? {
        from: { x: 1050, y: 550 }, to: { x: 1200, y: 550 },
      } : {}) }));
    const state = sampleCamera(plan, 2, landscape);
    finiteState(state); containedWorld(state); noErrors(state);
  }
});

test('single target respects asymmetric safe area in both orientations', () => {
  for (const viewport of [landscape, portrait]) {
    const plan = createCameraPlan(base({ mode: 'follow', height: 300, smoothing: 0, lookAhead: 0,
      safeArea: { left: 0.14, right: 0.08, top: 0.11, bottom: 0.22 },
      targets: [{ id: 'actor', box: { x: 1100, y: 450, width: 120, height: 230 } }] }));
    const state = sampleCamera(plan, 1.3, viewport);
    noErrors(state); insideSafe(state); containedWorld(state);
  }
});

test('group framing fits every subject instead of only their mean center', () => {
  const plan = createCameraPlan(base({ mode: 'two', height: 250,
    targets: [{ id: 'left', box: { x: 700, y: 350, width: 120, height: 240 } },
      { id: 'right', box: { x: 1700, y: 470, width: 100, height: 150 } }] }));
  for (const viewport of [landscape, portrait]) {
    const state = sampleCamera(plan, 2, viewport);
    noErrors(state); insideSafe(state); containedWorld(state);
    assert.ok(state.height > 250, 'small requested framing must expand for the group');
  }
});

test('rule-of-thirds composition and facing look room change framing deliberately', () => {
  const spec = base({ mode: 'follow', smoothing: 0, lookAhead: 0, height: 900,
    targets: [{ id: 'actor', box: { x: 1800, y: 500, width: 100, height: 200 } }],
    composition: { x: 1 / 3, y: 0.45 } });
  const thirds = sampleCamera(createCameraPlan(spec), 1, landscape), screen = thirds.targets[0].screen;
  near((screen.x + screen.width / 2) / landscape.width, 1 / 3);
  near((screen.y + screen.height / 2) / landscape.height, 0.45);
  const right = sampleCamera(createCameraPlan({ ...spec, composition: { x: 0.5, y: 0.5, facing: 1, lookRoom: 0.12 } }), 1, landscape);
  const left = sampleCamera(createCameraPlan({ ...spec, composition: { x: 0.5, y: 0.5, facing: -1, lookRoom: 0.12 } }), 1, landscape);
  assert.ok(right.targets[0].screen.x < left.targets[0].screen.x, 'facing right reserves space to the right');
  insideSafe(right); insideSafe(left);
});

test('headroom increases the actual reserved top margin', () => {
  const plan = createCameraPlan(base({ mode: 'follow', smoothing: 0, lookAhead: 0, height: 300,
    safeArea: { top: 0.1, bottom: 0.15, left: 0.1, right: 0.1 }, composition: { headroom: 0.12 },
    targets: [{ id: 'actor', box: { x: 1400, y: 400, width: 100, height: 240 } }] }));
  const state = sampleCamera(plan, 1, portrait);
  near(state.safeArea.top, 0.22);
  insideSafe(state); noErrors(state);
});

test('moving subjects remain safely framed along a continuous follow trajectory', () => {
  const plan = createCameraPlan(base({ mode: 'follow', duration: 5, height: 650,
    smoothing: 0.25, lookAhead: 0.18,
    targets: [{ id: 'walker', keyframes: [
      { t: 0, x: 500, y: 450, width: 90, height: 210 },
      { t: 2, x: 1300, y: 450, width: 90, height: 210 },
      { t: 5, x: 2500, y: 450, width: 90, height: 210 },
    ] }] }));
  let previous;
  for (let f = 0; f <= 120; f++) {
    const state = sampleCamera(plan, f / 24, landscape);
    containedWorld(state); insideSafe(state); noErrors(state);
    if (previous) { assert.ok(state.cx >= previous.cx - 1e-6); assert.ok(state.cx - previous.cx < 30); }
    previous = state;
  }
});

test('follow sampling is exactly repeatable in shuffled frame order', () => {
  const plan = createCameraPlan(base({ mode: 'follow',
    targets: [{ id: 'moving', keyframes: [
      { t: 0, x: 400, y: 400, width: 80, height: 180 },
      { t: 1.8, x: 1300, y: 500, width: 80, height: 180 },
      { t: 4, x: 2000, y: 300, width: 80, height: 180 },
    ] }] }));
  const times = [0, 0.04, 0.7, 1.8, 2, 2.01, 3.1, 4];
  const expected = times.map(t => sampleCamera(plan, t, landscape));
  for (const i of [7, 2, 4, 0, 6, 1, 5, 3, 7, 0])
    assert.deepEqual(sampleCamera(plan, times[i], landscape), expected[i]);
});

test('locked camera remains fixed while a departing target is reported', () => {
  const plan = createCameraPlan(base({ mode: 'locked', height: 400,
    targets: [{ id: 'departing', keyframes: [
      { t: 0, x: 900, y: 400, width: 80, height: 180 },
      { t: 4, x: 3200, y: 400, width: 80, height: 180 },
    ] }] }));
  const a = sampleCamera(plan, 0, landscape), b = sampleCamera(plan, 4, landscape);
  near(a.cx, b.cx); near(a.cy, b.cy); near(a.height, b.height);
  assert.ok(b.issues.some(i => i.code === 'TARGET_CLIPPED' && i.severity === 'error'));
});

test('pan and reveal preserve explicit endpoints and hold outside shot duration', () => {
  for (const mode of ['pan', 'reveal']) {
    const plan = createCameraPlan(base({ mode, from: { x: 1000, y: 400 }, to: { x: 3000, y: 900 } }));
    for (const t of [-10, 0]) { const s = sampleCamera(plan, t, landscape); near(s.cx, 1000); near(s.cy, 400); }
    for (const t of [4, 10]) { const s = sampleCamera(plan, t, landscape); near(s.cx, 3000); near(s.cy, 900); }
    const middle = sampleCamera(plan, 2, landscape); near(middle.cx, 2000); near(middle.cy, 650);
  }
});

test('planned moves ease to rest at both endpoints', () => {
  const plan = createCameraPlan(base({ mode: 'pan', from: { x: 1000, y: 400 }, to: { x: 3000, y: 900 } }));
  const dt = 0.0001, a = sampleCamera(plan, 0, landscape), b = sampleCamera(plan, dt, landscape);
  const c = sampleCamera(plan, 4 - dt, landscape), d = sampleCamera(plan, 4, landscape);
  assert.ok(Math.abs(b.cx - a.cx) / dt < 0.01);
  assert.ok(Math.abs(d.cx - c.cx) / dt < 0.01);
});

test('dolly interpolates scale without a midpoint jump', () => {
  const plan = createCameraPlan(base({ mode: 'dolly',
    from: { x: 1300, y: 700, height: 700 }, to: { x: 1300, y: 700, height: 350 } }));
  const a = sampleCamera(plan, 0, landscape), b = sampleCamera(plan, 2, landscape), c = sampleCamera(plan, 4, landscape);
  near(a.height, 700); near(c.height, 350); near(b.height, Math.sqrt(700 * 350));
  assert.ok(a.scale < b.scale && b.scale < c.scale);
});

test('projection round trips independently of parallax depth and origin', () => {
  const state = sampleCamera(createCameraPlan(base({ from: { x: 1400, y: 700 } })), 0, landscape);
  for (const depth of [0, 0.35, 1, 1.6]) for (const origin of [undefined, { x: 170, y: -230 }]) {
    const point = { x: 1823.5, y: 588.25 }, opts = origin ? { origin } : {};
    const screen = worldToScreen(state, point, depth, opts), back = screenToWorld(state, screen, depth, opts);
    near(back.x, point.x); near(back.y, point.y);
  }
  const center = worldToScreen(state, { x: state.cx, y: state.cy });
  near(center.x, landscape.width / 2); near(center.y, landscape.height / 2);
});

test('parallax gives a fixed far layer and proportional near-layer camera displacement', () => {
  const plan = createCameraPlan(base({ mode: 'pan', from: { x: 1000, y: 600 }, to: { x: 3000, y: 600 } }));
  const a = sampleCamera(plan, 0, landscape), b = sampleCamera(plan, 4, landscape), point = { x: 2400, y: 600 };
  for (const depth of [0, 0.3, 1, 1.6]) {
    const pa = worldToScreen(a, point, depth), pb = worldToScreen(b, point, depth);
    near(pb.x - pa.x, -(b.cx - a.cx) * a.scale * depth);
    near(pb.y, pa.y);
  }
});

test('camera drawing transforms restore context even when scene drawing throws', () => {
  const state = sampleCamera(createCameraPlan(base({})), 1, landscape), g = traceContext();
  assert.throws(() => cameraLayer(g, state, 1, () => { throw new Error('scene failed'); }), /scene failed/);
  assert.equal(g.calls[0][0], 'save'); assert.equal(g.calls.at(-1)[0], 'restore');
  assert.equal(g.calls.filter(c => c[0] === 'save').length, 1);
  assert.equal(g.calls.filter(c => c[0] === 'restore').length, 1);
});

test('impossible world versus viewport framing yields explicit clipping evidence', () => {
  const plan = createCameraPlan({ world: { width: 200, height: 200 }, duration: 2, mode: 'follow', height: 200,
    targets: [{ id: 'whole-world', box: { x: 0, y: 0, width: 200, height: 200 } }] });
  const state = sampleCamera(plan, 1, portrait);
  containedWorld(state);
  assert.ok(state.issues.some(i => i.code === 'TARGET_CLIPPED' && i.severity === 'error'));
});

test('explicit fit=false permits a deliberate crop but still reports it', () => {
  const plan = createCameraPlan(base({ mode: 'insert', fit: false, height: 170,
    targets: [{ id: 'portrait', box: { x: 1800, y: 450, width: 120, height: 300 } }] }));
  const state = sampleCamera(plan, 1, landscape);
  containedWorld(state);
  assert.ok(state.issues.some(i => i.code === 'TARGET_CLIPPED' && i.severity === 'info'));
  noErrors(state);
});

test('an out-of-world subject cannot receive a clean framing result', () => {
  const plan = createCameraPlan(base({ targets: [{ id: 'outside', box: { x: -1500, y: 0, width: 150, height: 220 } }] }));
  const state = sampleCamera(plan, 1, landscape);
  containedWorld(state);
  assert.ok(state.issues.some(i => i.code === 'TARGET_OUTSIDE_WORLD' && i.severity === 'error'));
});

test('camera plans own a stable snapshot of caller data', () => {
  const spec = base({ targets: [{ id: 'actor', box: { x: 1200, y: 400, width: 90, height: 180 } }] });
  const plan = createCameraPlan(spec), initial = sampleCamera(plan, 0, landscape);
  spec.world = { width: 1, height: 1 };
  spec.targets[0].box.x = 4000;
  assert.deepEqual(sampleCamera(plan, 0, landscape), initial);
  assert.ok(Object.isFrozen(plan));
});

test('invalid geometry and ambiguous trajectories fail before rendering', () => {
  const malformed = [
    base({ world: { width: 0, height: 1000 } }), base({ world: { x: NaN, width: 1000, height: 1000 } }),
    base({ duration: 0 }), base({ duration: Infinity }), base({ height: -5 }),
    base({ mode: 'invented' }), base({ lens: 'invented', height: undefined }),
    base({ from: { x: NaN, y: 100 } }),
    base({ safeArea: { left: 0.7, right: 0.5 } }), base({ safeArea: { top: -0.1 } }),
    base({ targets: [{ id: 'a', box: { x: 0, y: 0, width: 0, height: 200 } }] }),
    base({ targets: [{ id: 'a', box: { x: 0, y: 0, width: 40, height: 200 } },
      { id: 'a', box: { x: 50, y: 0, width: 40, height: 200 } }] }),
    base({ targets: [{ id: 'a', keyframes: [
      { t: 2, x: 0, y: 0, width: 40, height: 200 }, { t: 1, x: 100, y: 0, width: 40, height: 200 },
    ] }] }),
  ];
  for (const spec of malformed) assert.throws(() => createCameraPlan(spec));
  const valid = createCameraPlan(base({}));
  for (const v of [{ width: 0, height: 100 }, { width: 100, height: NaN }]) assert.throws(() => sampleCamera(valid, 0, v));
  assert.throws(() => sampleCamera(valid, NaN, landscape));
});

test('legacy cameraView transformation stays identical for all existing lenses', () => {
  const original = { W: E.W, H: E.H, vertical: E.vertical };
  try {
    for (const viewport of [landscape, portrait]) {
      Object.assign(E, { W: viewport.width, H: viewport.height, vertical: viewport.height > viewport.width });
      for (const lens of Object.keys(LENSES)) for (const t of [0, 1.3, 3.4]) {
        const opts = { lens, x: 590, y: 488, t, pan: 21, push: 0.055 }, g = traceContext();
        cameraView(g, opts, () => {});
        const k = ease.sine(t / 3), scale = Math.max(E.H / LENSES[lens], E.W / SET.width) * (1 + opts.push * k);
        const halfW = E.W / (2 * scale), halfH = E.H / (2 * scale);
        const cx = Math.max(halfW, Math.min(SET.width - halfW, opts.x + opts.pan * k));
        const cy = Math.max(halfH, Math.min(SET.height - halfH, opts.y));
        assert.deepEqual(g.calls, [['save'], ['translate', E.W / 2, E.H / 2], ['scale', scale, scale], ['translate', -cx, -cy], ['restore']]);
      }
    }
  } finally { Object.assign(E, original); }
});

test('legacy and V2 wrappers both preserve context on callback error', () => {
  const original = { W: E.W, H: E.H, vertical: E.vertical };
  try {
    Object.assign(E, { W: 1920, H: 1080, vertical: false });
    for (const opts of [{ lens: 'medium', x: 600, y: 450 }, { plan: createCameraPlan(base({})), t: 1 }]) {
      const g = traceContext();
      assert.throws(() => cameraView(g, opts, () => { throw new Error('draw broke'); }), /draw broke/);
      assert.equal(g.calls.at(-1)[0], 'restore');
    }
  } finally { Object.assign(E, original); }
});

const drawingStub = (fail = false) => {
  let depth = 0;
  const calls = [], target = { globalAlpha: 1, calls,
    depth: () => depth,
    save() { depth++; calls.push(['save']); },
    restore() { depth--; assert.ok(depth >= 0, 'canvas restore underflow'); calls.push(['restore']); },
    translate(...args) { calls.push(['translate', ...args]); },
    fillRect(...args) {
      calls.push(['fillRect', ...args, E.W, E.H, E.vertical]);
      if (fail) throw new Error('location failed');
    },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(s) { return { width: String(s).length * 10 }; },
  };
  return new Proxy(target, { get(obj, key) { return key in obj ? obj[key] : (...args) => calls.push([key, ...args]); } });
};

test('scenery adapter renders in declared world units and returns absolute placement anchors', () => {
  const original = { W: E.W, H: E.H, vertical: E.vertical, style: E.style, styleId: E.styleId };
  try {
    setStyle('dusk');
    const w = { x: -900, y: -240, width: 3200, height: 1600 }, g = drawingStub();
    const result = scenery(g, 'park', 'back', { world: w });
    assert.ok(g.calls.some(c => c[0] === 'translate' && c[1] === w.x && c[2] === w.y));
    assert.ok(g.calls.some(c => c[0] === 'fillRect' && c.at(-3) === w.width && c.at(-2) === w.height && c.at(-1) === false));
    near(result.ground, w.y + w.height * 0.81);
    near(result.anchor.centre[0], w.x + w.width * 0.5);
    near(result.anchor.centre[1], w.y + w.height * 0.81);
    near(result.anchor.door[0], w.x + w.width * 0.52);
    assert.equal(g.depth(), 0);
    near(E.W, original.W); near(E.H, original.H); assert.equal(E.vertical, original.vertical);
  } finally { Object.assign(E, original); }
});

test('scenery adapter restores globals and nested draw contexts after an actual location error', () => {
  const original = { W: E.W, H: E.H, vertical: E.vertical, style: E.style, styleId: E.styleId };
  try {
    setStyle('dusk');
    const g = drawingStub(true);
    assert.throws(() => scenery(g, 'park', 'back', { world: { x: -300, y: 20, width: 2600, height: 900 } }), /location failed/);
    assert.equal(g.depth(), 0); near(E.W, original.W); near(E.H, original.H); assert.equal(E.vertical, original.vertical);
  } finally { Object.assign(E, original); }
});

test('scenery adapter rejects invalid worlds and accidental stacked camera transforms', () => {
  for (const bad of [null, { width: 0, height: 800 }, { x: NaN, width: 1000, height: 800 }, { x: null, width: 1000, height: 800 }])
    assert.throws(() => scenery(drawingStub(), 'park', 'back', { world: bad }));
  assert.throws(() => scenery(drawingStub(), 'park', 'back', { world: { width: 1000, height: 800 }, camera: { x: 20 } }));
});

// These are actual observer/audit/quality-library calls with a tiny mock draw
// context. They prove code-path propagation, not a browser or pixel render.
const requiredShot = { id: 'camera-proof', start: 0, end: 2, camera: { version: 2 } };
const observedPlan = () => createCameraPlan(base({ duration: 2,
  targets: [{ id: 'actor', box: { x: 1400, y: 500, width: 100, height: 180 } }] }));
const observe = (plan, t = 0, shot = requiredShot, depth = 1) => {
  beginVisualQCFrame(); beginVisualQCShot(shot);
  if (plan) cameraLayer(traceContext(), sampleCamera(plan, t, landscape), depth, () => {});
  return getVisualQCFrame();
};
const qualityWith = camera => buildVisualQualityReport({ project: 'camera-test', shots: [requiredShot], camera,
  planned: [{ frame: 0, shot_id: requiredShot.id }],
  frames: [{ frame: 0, shot_id: requiredShot.id, risks: [], material_contrast: null, window_helper_calls: 0 }] });

test('observer records applied main camera with the active shot, not unused samples or decorative passes', () => {
  const plan = observedPlan();
  beginVisualQCFrame(); beginVisualQCShot(requiredShot);
  sampleCamera(plan, 1, landscape);
  assert.equal(getVisualQCFrame().cameras.length, 0, 'sampling alone is not evidence of drawing');
  const decorative = observe(plan, 1, requiredShot, 0.3);
  assert.equal(decorative.cameras.length, 0);
  assert.ok(cameraFrameIssues(decorative).some(i => i.code === 'camera-v2-not-observed' && i.severity === 'error'));
  const actual = observe(plan, 1);
  assert.equal(actual.cameras.length, 1);
  assert.equal(actual.cameras[0].shot_id, requiredShot.id);
  assert.equal(actual.cameras[0].targets[0].id, 'actor');
  assert.deepEqual(cameraFrameIssues(actual), []);
});

test('observer snapshots cannot mutate state and a new frame clears old evidence', () => {
  const snapshot = observe(observedPlan());
  snapshot.cameras[0].targets[0].screen.x = -999;
  snapshot.cameraExpected.length = 0;
  const intact = getVisualQCFrame();
  assert.notEqual(intact.cameras[0].targets[0].screen.x, -999);
  assert.deepEqual(intact.cameraExpected, [requiredShot.id]);
  beginVisualQCFrame();
  assert.deepEqual(getVisualQCFrame(), { clippedWindows: 0, cameras: [], cameraExpected: [] });
});

test('legacy scenes receive NOT_TESTED camera status instead of an invented pass', () => {
  const shot = { id: 'legacy', start: 0, end: 2 }, audit = createCameraAudit();
  for (let f = 0; f < 4; f++) audit.record(f, observe(null, f / 2, shot));
  const report = audit.report({ shots: [shot], fps: 2, scope: 'motion', range: [0, 4] });
  assert.equal(report.status, 'NOT_TESTED');
  assert.equal(report.observed_frames, 0); assert.equal(report.required_shots, 0);
  assert.equal(report.shots[0].status, 'NOT_TESTED');
});

test('a required V2 transform missing from a checked frame blocks the quality report', () => {
  const audit = createCameraAudit(); audit.record(0, observe(null));
  const report = audit.report({ shots: [requiredShot], fps: 2, scope: 'motion', range: [0, 4] });
  assert.equal(report.status, 'BLOCKED'); assert.equal(report.shots[0].status, 'BLOCKED');
  assert.ok(report.issues.some(i => i.code === 'camera-v2-not-observed'));
  assert.equal(qualityWith(report).status, 'BLOCKED');
});

test('motion evidence requires all planned V2 frames, while sampled scope remains explicit', () => {
  const audit = createCameraAudit(); audit.record(0, observe(observedPlan()));
  const partial = audit.report({ shots: [requiredShot], fps: 2, scope: 'motion', range: [0, 4] });
  assert.equal(partial.status, 'INCOMPLETE'); assert.equal(partial.shots[0].planned_frames, 4);
  assert.equal(partial.shots[0].observed_frames, 1); assert.equal(qualityWith(partial).status, 'INCOMPLETE');
  const sampled = audit.report({ shots: [requiredShot], fps: 2, scope: 'sampled', range: [0, 4] });
  assert.equal(sampled.status, 'PASS'); assert.equal(sampled.scope, 'sampled');
  assert.equal(sampled.shots[0].observed_frames, 1);
});

test('out-of-order worker observations count unique frames and complete valid evidence passes', () => {
  const audit = createCameraAudit(), plan = observedPlan();
  for (const f of [3, 0, 2, 1, 0, 3]) audit.record(f, observe(plan, f / 2));
  const report = audit.report({ shots: [requiredShot], fps: 2, scope: 'motion', range: [0, 4] });
  assert.equal(report.status, 'PASS'); assert.equal(report.checked_frames, 4); assert.equal(report.observed_frames, 4);
  assert.equal(report.shots[0].observed_frames, 4); assert.deepEqual(report.issues, []);
  const visual = qualityWith(report);
  assert.equal(visual.checks.find(c => c.id === 'camera_v2_framing').status, 'PASS');
  assert.equal(visual.status, 'PARTIALLY_TESTED', 'geometry does not turn all visual checks into a pass');
});

test('geometric failure survives a later valid resample of the same frame', () => {
  const bad = createCameraPlan(base({ duration: 2,
    targets: [{ id: 'actor', box: { x: -1500, y: 500, width: 100, height: 180 } }] }));
  const audit = createCameraAudit(), good = observedPlan();
  audit.record(1, observe(bad, 0.5));
  for (let f = 0; f < 4; f++) audit.record(f, observe(good, f / 2));
  const report = audit.report({ shots: [requiredShot], fps: 2, scope: 'motion', range: [0, 4] });
  assert.equal(report.status, 'BLOCKED'); assert.equal(report.checked_frames, 4);
  const issue = report.issues.find(i => i.code === 'TARGET_OUTSIDE_WORLD');
  assert.equal(issue.first_frame, 1); assert.equal(issue.last_frame, 1); assert.equal(issue.frame_count, 1);
  assert.equal(qualityWith(report).status, 'BLOCKED');
});

test('world-edge safe-area sacrifices remain review warnings with retained evidence', () => {
  const plan = createCameraPlan(base({ duration: 2,
    targets: [{ id: 'edge', box: { x: world.x, y: 500, width: 100, height: 180 } }] }));
  const audit = createCameraAudit();
  for (let f = 0; f < 4; f++) audit.record(f, observe(plan, f / 2));
  const report = audit.report({ shots: [requiredShot], fps: 2, scope: 'motion', range: [0, 4] });
  assert.equal(report.status, 'REVIEW');
  const warning = report.issues.find(i => i.code === 'SAFE_AREA_OVERFLOW');
  assert.equal(warning.severity, 'warning'); assert.equal(warning.frame_count, 4);
  assert.equal(qualityWith(report).status, 'REVIEW');
});

test('deliberate crop remains visible in the audit without becoming a geometric blocker', () => {
  const plan = createCameraPlan(base({ mode: 'insert', duration: 2, fit: false, height: 170,
    targets: [{ id: 'portrait', box: { x: 1400, y: 450, width: 120, height: 300 } }] }));
  const audit = createCameraAudit();
  for (let f = 0; f < 4; f++) audit.record(f, observe(plan, f / 2));
  const report = audit.report({ shots: [requiredShot], fps: 2, scope: 'motion', range: [0, 4] });
  assert.equal(report.status, 'PASS');
  assert.ok(report.issues.some(i => i.code === 'TARGET_CLIPPED' && i.severity === 'info' && i.frame_count === 4));
  assert.ok(report.limitations.some(x => /artistic/i.test(x)));
});

console.log(`Cinematic Camera V2: ${passed} acceptance groups passed.`);
