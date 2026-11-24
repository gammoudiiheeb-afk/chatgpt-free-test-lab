// Offline smoke tests; no audio, network, Chromium or dependencies required.
import assert from 'node:assert/strict';
import { E } from '../engine/core.js';
import { POSES } from '../engine/rig2d.js';
import { reachArm, rigWorldPoint, projectPoint, fallingObjectAt,
  drawLongGroundShadow, drawHeadBadge } from '../engine/visual-dna.js';

const approx = (a,b,tol=1e-5) => assert.ok(Math.abs(a-b)<tol, `Expected ${a} ~= ${b}`);
const p = reachArm(POSES.stand, [55, -170]);
assert.equal(p.head, POSES.stand.head);
assert.notEqual(p.eF, POSES.stand.eF);
assert.notEqual(p.hF, POSES.stand.hF);
approx(Math.hypot(p.eF[0]-p.sh[0], p.eF[1]-p.sh[1]),
  Math.hypot(POSES.stand.eF[0]-POSES.stand.sh[0], POSES.stand.eF[1]-POSES.stand.sh[1]));
assert.deepEqual(POSES.stand.hF, [13,-101]);
const q = reachArm(POSES.stand, [1000,-170], {side:'B',bend:-1});
assert.ok(Number.isFinite(q.hB[0]));
assert.deepEqual(q.hF, POSES.stand.hF);
const fg = {x:900,y:800,s:1.1,facing:-1,pose:POSES.stand,rot:0.2};
const [x,y] = rigWorldPoint(fg,'head');
assert.ok(Number.isFinite(x) && Number.isFinite(y));
const same = projectPoint([400,500],{},1);
assert.deepEqual(same,[400,500]);
E.W=1920; E.H=1080;
const screen = projectPoint([960,540],{x:100,y:50,z:2},1);
assert.deepEqual(screen,[760,440]);
const halfDepth = projectPoint([960,540],{x:100,y:50,z:2},0.5);
assert.deepEqual(halfDepth,[885,502.5]);
const a = fallingObjectAt(0,{from:[1,0],to:[11,100],start:0,duration:2});
const b = fallingObjectAt(1,{from:[1,0],to:[11,100],start:0,duration:2});
const c = fallingObjectAt(2,{from:[1,0],to:[11,100],start:0,duration:2});
assert.equal(a.y,0); approx(b.y,25); assert.equal(c.y,100);
assert.equal(c.landed,true); assert.equal(b.landed,false);
const calls=[];
const g = {
  globalAlpha:1, save(){calls.push('save');},restore(){calls.push('restore');},
  translate(){calls.push('translate');},rotate(){calls.push('rotate');},
  createLinearGradient(){return {addColorStop(){}};},
  beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},closePath(){},fill(){calls.push('fill');},
  arc(){},stroke(){calls.push('stroke');},fillText(){calls.push('text');}
};
drawLongGroundShadow(g,{x:200,y:500});
assert.ok(calls.includes('fill'));
const pos=drawHeadBadge(g,{x:900,y:800,pose:POSES.stand},{x:10,y:0},{label:'7'});
assert.ok(pos.every(Number.isFinite));
assert.ok(calls.includes('text'));
assert.throws(()=>reachArm(POSES.stand,[Infinity,0]),/finite/);
console.log('visual-dna optional helper tests passed');
