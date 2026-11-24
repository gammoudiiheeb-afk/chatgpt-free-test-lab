// Optional visual-production helpers derived from visual-motion research.
// No changes to the existing rig, camera, styles, sound, FX or render defaults.
// All coordinates below use the studio's logical canvas units.
import { E, clamp, circle, ring, text, alpha, FONTS } from './core.js';
import { POSES } from './rig2d.js';

const finite = n => typeof n === 'number' && Number.isFinite(n);
const checkPoint = (p, label) => {
  if (!Array.isArray(p) || p.length !== 2 || !p.every(finite)) {
    throw new TypeError(`${label} must be a finite [x, y] point`);
  }
};
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Move one arm to an authored hand target without changing the source pose.
// target is in LOCAL rig units, like POSES.stand.hF; not in screen pixels.
// Existing walkPose/posesAt/face/drawFigure remain unchanged.
export function reachArm(pose, target, o = {}) {
  if (!pose?.sh) throw new TypeError('A rig pose with shoulder point sh is required');
  checkPoint(target, 'target');
  const side = o.side ?? 'F';
  if (side !== 'F' && side !== 'B') throw new RangeError('side must be F or B');
  const ek = side === 'F' ? 'eF' : 'eB';
  const hk = side === 'F' ? 'hF' : 'hB';
  checkPoint(pose.sh, 'pose.sh');
  checkPoint(pose[ek], `pose.${ek}`);
  checkPoint(pose[hk], `pose.${hk}`);
  const L1 = o.upper ?? distance(pose.sh, pose[ek]);
  const L2 = o.lower ?? distance(pose[ek], pose[hk]);
  if (!finite(L1) || !finite(L2) || L1 <= 0 || L2 <= 0) {
    throw new RangeError('upper and lower arm lengths must be positive finite values');
  }
  const bend = o.bend ?? 1;
  if (bend !== 1 && bend !== -1) throw new RangeError('bend must be 1 or -1');
  const a = pose.sh;
  const dx = target[0] - a[0], dy = target[1] - a[1];
  const theta = Math.atan2(dy, dx);
  const rawD = Math.hypot(dx, dy);
  const minD = Math.abs(L1 - L2) + 1e-5;
  const maxD = L1 + L2 - 1e-5;
  const d = clamp(rawD, Math.min(minD, maxD), maxD);
  const hand = [a[0] + d * Math.cos(theta), a[1] + d * Math.sin(theta)];
  const cosine = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const elbowAngle = theta + bend * Math.acos(cosine);
  const elbow = [a[0] + L1 * Math.cos(elbowAngle), a[1] + L1 * Math.sin(elbowAngle)];
  return { ...pose, [ek]: elbow, [hk]: hand };
}

// Return a figure joint's WORLD position, accounting for orientation, size
// and rotation about the rig's hip. This matches drawFigure's transform.
export function rigWorldPoint(figure, joint = 'head') {
  if (!figure || !finite(figure.x) || !finite(figure.y)) {
    throw new TypeError('figure must include finite x and y');
  }
  const p = figure.pose ?? POSES.stand;
  checkPoint(p[joint], `pose.${joint}`);
  checkPoint(p.hip, 'pose.hip');
  const scale = (figure.s ?? 1) * (figure.outfit?.kid ? 0.72 : 1);
  const facing = figure.facing ?? 1;
  const rot = figure.rot ?? 0;
  const dx = p[joint][0] - p.hip[0], dy = p[joint][1] - p.hip[1];
  const c = Math.cos(rot), s = Math.sin(rot);
  const x = p.hip[0] + dx * c - dy * s;
  const y = p.hip[1] + dx * s + dy * c;
  return [figure.x + x * facing * scale, figure.y + y * scale];
}

// Convert the world position to logical screen coordinates using the EXACT
// transform used by core.layer. Draw any following overlay *outside* layer().
export function projectPoint(point, cam = {}, depth = 1) {
  checkPoint(point, 'point');
  if (!finite(depth) || depth < 0) throw new RangeError('depth must be finite and >= 0');
  const z = 1 + ((cam.z ?? 1) - 1) * depth;
  const a = (cam.r ?? 0) * Math.min(1, depth);
  const c = Math.cos(a), s = Math.sin(a);
  const px = point[0] - E.W / 2 - (cam.x ?? 0) * depth;
  const py = point[1] - E.H / 2 - (cam.y ?? 0) * depth;
  return [E.W / 2 + z * (c * px - s * py), E.H / 2 + z * (s * px + c * py)];
}

// Original, optional head-following circular HUD. Different from ui2d.badge,
// which uses a fixed screen location. Call after the figure's camera layer.
export function drawHeadBadge(g, figure, cam = {}, o = {}) {
  const depth = o.depth ?? 1;
  const [x, y0] = projectPoint(rigWorldPoint(figure, 'head'), cam, depth);
  const r = o.radius ?? 27;
  const y = y0 - (o.offsetY ?? 73);
  const color = o.color ?? '#f7ce80';
  const label = String(o.label ?? '1');
  g.save();
  circle(g, x, y, r, o.fill ?? 'rgba(16,22,32,0.86)');
  ring(g, x, y, r, o.lineWidth ?? 3, color);
  text(g, label, x, y, { size: o.size ?? 25, font: FONTS.ui, color,
    weight: 900, align: 'center', base: 'middle' });
  g.restore();
  return [x, y];
}

// Independent object path with authored time bounds: object is NOT parented
// to drawFigure. Only a suggested gravity-like curve, not recovered source code.
export function fallingObjectAt(t, o) {
  if (!o) throw new TypeError('options are required');
  checkPoint(o.from, 'from');
  checkPoint(o.to, 'to');
  const start = o.start ?? 0, duration = o.duration ?? 1;
  if (![t, start, duration].every(finite) || duration <= 0) {
    throw new RangeError('time and start must be finite, duration must be > 0');
  }
  const u = clamp((t - start) / duration);
  return { x: o.from[0] + (o.to[0] - o.from[0]) * u,
    y: o.from[1] + (o.to[1] - o.from[1]) * u * u,
    progress: u, landed: u >= 1 };
}

// Draw optional directional ground shading for an overhead-lit 2D composition.
// Draw on the ground plane BEFORE figures; it is an original 2D approximation.
export function drawLongGroundShadow(g, o = {}) {
  const { x, y, length = 200, width = 40, angle = 0,
    color = '#04070b', opacity = 0.34 } = o;
  if (![x,y,length,width,angle,opacity].every(finite) || length <= 0 || width <= 0) {
    throw new RangeError('shadow position, length, width, angle and opacity must be valid');
  }
  g.save(); g.translate(x, y); g.rotate(angle); g.globalAlpha *= clamp(opacity);
  const fade = g.createLinearGradient(0, 0, length, 0);
  fade.addColorStop(0, alpha(color, 0.9));
  fade.addColorStop(1, alpha(color, 0));
  g.fillStyle = fade;
  g.beginPath();
  g.moveTo(0, -width / 2);
  g.lineTo(length, -width * 0.22);
  g.quadraticCurveTo(length + width * 0.15, 0, length, width * 0.22);
  g.lineTo(0, width / 2); g.closePath(); g.fill(); g.restore();
}

// Anatomically consistent elbow selection for reach/pick-up/drinking.
// Local coordinate y grows DOWN. For a cup in front of the chest, the elbow
// should normally select the lower of the two mathematical IK branches.
// The original reachArm remains intact for backward compatibility.
export function reachArmNatural(pose, target, options = {}) {
  const policy = options.elbow ?? 'down'; // 'down', 'up', 'near', or 'legacy'
  if (!['down', 'up', 'near', 'legacy'].includes(policy)) throw new RangeError('unknown elbow policy');
  if (policy === 'legacy') return reachArm(pose, target, options);
  const side = options.side ?? 'F', ek = side === 'F' ? 'eF' : 'eB';
  const a = reachArm(pose, target, {...options, bend:1});
  const b = reachArm(pose, target, {...options, bend:-1});
  const base = options.previousElbow || pose[ek];
  checkPoint(base, 'previousElbow');
  if (policy === 'near') return distance(a[ek],base) <= distance(b[ek],base) ? a : b;
  // Prefer elbow down on face-directed cup movements; elbow up for overhead poses.
  // Compare y in rig coordinates to respect mirrored facing and stage coordinates.
  const compare = a[ek][1] - b[ek][1];
  return (policy === 'down' ? compare >= 0 : compare <= 0) ? a : b;
}

// Produce a time-continuous, reachable hand target along keyframes; the same
// elbow policy is applied on every frame to prevent branch flipping.
// frames: [[time,[x,y]], ...]; authored local-space target points.
export function armAt(pose, t, frames, options={}) {
  if (!Array.isArray(frames)||frames.length===0) throw new TypeError('nonempty arm frames required');
  if (!finite(t)) throw new TypeError('time must be finite');
  let pt=frames[0][1];checkPoint(pt,'arm target');
  for(let i=1;i<frames.length;i++){
    const [end,target]=frames[i], [start,prior]=frames[i-1];
    checkPoint(target,'arm target');
    if (!finite(start)||!finite(end)||end<=start) throw new RangeError('arm keys must ascend in time');
    if(t<end){const u=clamp((t-start)/(end-start));const smooth=u*u*(3-2*u);
      pt=[prior[0]+(target[0]-prior[0])*smooth,prior[1]+(target[1]-prior[1])*smooth];break;}
    pt=target;
  }
  return reachArmNatural(pose,pt,options);
}
