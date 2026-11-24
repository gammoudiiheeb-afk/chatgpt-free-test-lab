// Offline engine checks for the 2D/2.5D persistent room graph and safe glass clipping.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSpaceMap, auditSpatialContinuity, followWorldCamera, connected } from '../engine/spatial-continuity.js';
import { drawClippedWindow, LOCATION_IDS } from '../engine/location-library.js';
import { mood, setStyle } from '../engine/core.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(here, '../examples/connected-home');
const read = f => JSON.parse(fs.readFileSync(path.join(project, 'story', f), 'utf8'));
const spec = read('space-map.json');
const world = createSpaceMap(spec);
const original = read('shots.json').shots;
assert.equal(world.rooms.length, 3);
assert.ok(LOCATION_IDS.includes('bedroom'));
assert.ok(connected(world, 'home-bedroom', 'home-hallway'));
assert.ok(!connected(world, 'home-bedroom', 'home-kitchen'));
assert.deepEqual(auditSpatialContinuity(world, original), []);
assert.equal(followWorldCamera(500,{min:300,max:1500}), 500);
assert.equal(followWorldCamera(-20,{min:300,max:1500}), 300);
assert.equal(followWorldCamera(9000,{min:300,max:1500}), 1500);

const issueKinds = shots => auditSpatialContinuity(world, shots).map(x=>x.kind);
const swap = edit => { const shots=structuredClone(original); edit(shots); return shots;};
assert.ok(issueKinds(swap(s=>{s[1].space.layoutId='new-layout';})).includes('layout-drift'));
assert.ok(issueKinds(swap(s=>{s[1].space.setPieces=[{id:'random-door',x:800,y:700}];})).includes('set-piece-spawn'));
assert.ok(issueKinds(swap(s=>{s[1].space.events=[{type:'spawn',id:'door',major:true}];})).includes('unmotivated-geometry'));
assert.ok(issueKinds(swap(s=>{s[0].space.roomChanges=[];s[1].space.transition='instant';s[1].in.type='instant';})).includes('missing-transition'));
assert.ok(issueKinds(swap(s=>{s[0].space.roomChanges=[{to:'home-kitchen',mode:'follow'}];})).includes('disconnected-rooms'));
assert.throws(()=>createSpaceMap({...spec, rooms:[...spec.rooms, {...spec.rooms[0]}]}),/unique/);
assert.throws(()=>createSpaceMap({...spec,connections:[...spec.connections,{...spec.connections[0]}]}),/unique/);

// Mock drawing context records that outside-world skyline fills happen only
// while a strict rectangle clip is active. Test all known mood styles later in CI.
function mockCanvas() {
  const ops=[];let clipDepth=0,saveDepth=0;
  const gradient=()=>({addColorStop(){}});
  const g={
    ops,
    save(){saveDepth++;ops.push(['save',saveDepth]);},
    restore(){saveDepth--;clipDepth=0;ops.push(['restore',saveDepth]);},
    beginPath(){ops.push(['beginPath']);},
    rect(x,y,w,h){ops.push(['rect',x,y,w,h]);},
    clip(){clipDepth++;ops.push(['clip',clipDepth]);},
    fillRect(x,y,w,h){ops.push(['fillRect',x,y,w,h,clipDepth]);},
    fill(){ops.push(['fill',clipDepth]);},
    createLinearGradient:gradient,
  };
  return g;
}
setStyle('dusk');
const g=mockCanvas();
drawClippedWindow(g,170,90,300,190,mood('interiorWarm'),{city:true,seed:2});
assert.equal(g.ops.filter(x=>x[0]==='clip').length,1);
const firstClip=g.ops.findIndex(x=>x[0]==='clip'),firstRestore=g.ops.findIndex((x,i)=>i>firstClip&&x[0]==='restore');
assert.ok(firstClip>0 && firstRestore>firstClip);
const outsideLayer=g.ops.slice(firstClip+1,firstRestore);
assert.ok(outsideLayer.filter(x=>x[0]==='fillRect').length>25);
assert.ok(outsideLayer.filter(x=>x[0]==='fillRect').every(x=>x[5]>0));
assert.ok(g.ops.slice(firstRestore+1).filter(x=>x[0]==='fillRect').length>0); // frame
assert.throws(()=>drawClippedWindow(g,0,0,-1,20,mood('interiorWarm')),RangeError);
console.log('Spatial continuity tests passed: 3-room world, follow camera, invalid transitions, static prop drift, strict glass clipping.');
