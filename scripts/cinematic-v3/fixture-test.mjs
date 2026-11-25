import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const kit=path.resolve(process.argv[2]);
const load=rel=>import(pathToFileURL(path.join(kit,rel)).href);
const {compileCinematicDirection}=await load('engine/cinematic-direction-v3.js');
const {WORLD,EVENTS,targetsAt,actorAt,makeBaseline}=await load('examples/recurring-cast/scenes/cast.js');
const {HERO,heroGeometry}=await load('engine/if-invers-cast.js');
assert.equal(HERO.head,'#f4efe6');assert.equal(HERO.scarf,'#3d8dce');
for(const viewport of [{width:1920,height:1080},{width:1080,height:1920}]){
 const opts={world:WORLD,viewport,events:EVENTS,sampleTargets:targetsAt};
 const p=compileCinematicDirection(opts),a=makeBaseline(viewport),again=compileCinematicDirection(opts);
 assert.equal(p.total,288);assert.ok(p.segments[0].holdFrames>0);
 const frames=Array.from({length:288},(_,i)=>p.sample(i));
 for(let f=0;f<288;f++){
  assert.ok(!a.sample(f).issues.some(x=>x.severity==='error'));
  for(const t of frames[f].targets)if(t.required)assert.ok(t.inSafe,f+':'+t.id);
  assert.equal(frames[f].cut,[144,216].includes(f));
  assert.deepEqual(frames[f].targets.find(t=>t.id==='entry').box,frames[0].targets.find(t=>t.id==='entry').box);
  if(f<72)assert.ok(frames[f].targets.find(t=>t.id==='entry').outside);
  if(f>=137&&f<144)assert.ok(frames[f].targets.find(t=>t.id==='entry').inSafe);
 }
 for(const f of Array.from({length:288},(_,i)=>(173*i+17)%288))assert.deepEqual(again.sample(f),frames[f]);
 for(const f of [168,192]){const h=heroGeometry(actorAt(f/24)).rightHand;assert.ok(Math.hypot(h.x-1230,h.y-475)<1e-6,'shared contact');}
 const enter=frames.findIndex(s=>!s.targets.find(t=>t.id==='entry').outside);
 console.log(JSON.stringify({viewport,frames:288,deadZoneHoldFrames:p.segments[0].holdFrames,entryFirstVisibleFrame:enter,cutFrames:[144,216],maxima:p.maxima,limits:p.limits,requiredRoiViolations:0,deterministic:true,baselineErrors:0}));
}
console.log('Shared fixture geometry PASS (both aspects, all 288 frames; not a pixel test)');
