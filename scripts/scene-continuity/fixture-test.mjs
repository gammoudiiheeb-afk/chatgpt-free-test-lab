import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const kit=path.resolve(process.argv[2]);
const {worldAt,makeWorld,makeDirection,targetsAt,frameForShot,SHOTS,TOTAL,INTENTS}=await import(pathToFileURL(path.join(kit,'examples/recurring-cast/scenes/cast.js')));
const {HERO}=await import(pathToFileURL(path.join(kit,'engine/if-invers-cast.js')));
const {cameraLayer}=await import(pathToFileURL(path.join(kit,'engine/camera-v2.js')));
const {beginVisualQCFrame,beginVisualQCShot,getVisualQCFrame}=await import(pathToFileURL(path.join(kit,'engine/visual-qc-observer.js')));
const order=Array.from({length:TOTAL},(_,i)=>(i*173+17)%TOTAL);assert.equal(new Set(order).size,TOTAL);
const fresh=makeWorld();let tests=0;
function ok(name,f){f();console.log('PASS',name);tests++;}
const o=f=>worldAt(f).objects,h=f=>worldAt(f).actors[HERO.id];
const fixedActor=a=>({x:a.options.x,y:a.options.y,s:a.options.s,pose:a.options.pose,facing:a.options.facing,expression:a.options.expression});
ok('all shots map local clocks to the same absolute scene frames',()=>{for(const shot of SHOTS)for(let f=shot.start;f<shot.end;f++)assert.equal(frameForShot(shot,(f-shot.start)/24),f);});
ok('fresh world, all frames in shuffled/reverse order',()=>{for(const f of [...order,...order.slice().reverse()])assert.deepEqual(worldAt(f),fresh.sample(f));});
ok('canonical identity, fixed decor, persistent object IDs',()=>{assert.equal(HERO.head,'#f4efe6');assert.equal(HERO.scarf,'#3d8dce');for(let f=0;f<TOTAL;f++){assert.equal(h(f).id,HERO.id);assert.deepEqual(o(f).table,o(0).table);assert.deepEqual(o(f).pillar,o(0).pillar);assert.equal(o(f).entry.x,o(0).entry.x);assert.equal(o(f).entry.y,o(0).entry.y);assert.deepEqual(Object.keys(o(f)),Object.keys(o(0)));}});
ok('door opened by 122 and never resets at later cuts',()=>{assert.equal(o(90).entry.open,0);assert.equal(o(122).entry.open,1);for(let f=122;f<TOTAL;f++)assert.equal(o(f).entry.open,1);});
ok('cup rests before contact, binds without jump, stays in actual right wrist',()=>{for(let f=0;f<204;f++)assert.deepEqual(o(f).vessel,o(0).vessel);assert.equal(o(204).vessel.x,o(203).vessel.x);assert.equal(o(204).vessel.y,o(203).vessel.y);for(let f=204;f<TOTAL;f++){const v=o(f).vessel;assert.equal(v.attachment.actor,HERO.id);assert.equal(v.attachment.socket,'right-hand');assert.ok(Math.abs(v.x-h(f).geometry.rightHand.x-18)<1e-7);assert.ok(Math.abs(v.y-h(f).geometry.rightHand.y)<1e-7);}});
ok('no positional or pose reset at hard cuts (exact held pose)',()=>{for(const f of [144,216]){assert.deepEqual(o(f-1),o(f));assert.deepEqual(fixedActor(h(f-1)),fixedActor(h(f)));}});
for(const viewport of [{width:1280,height:720},{width:720,height:1280}]){
 const p=makeDirection(viewport),q=makeDirection(viewport),cuts=[];
 ok('V3 '+viewport.width+'x'+viewport.height+' safe applied ROI and order',()=>{for(const f of order){const c=p.sample(f);assert.deepEqual(c,q.sample(f));assert.equal(c.schema,'aitrends.camera-state.v2');assert.ok(!c.issues.some(i=>i.severity==='error'));const required=c.targets.filter(t=>t.required);assert.ok(required.length>0&&required.every(t=>t.inSafe));for(const t of required)assert.deepEqual(t.box,targetsAt(f)[t.id]);const shot=SHOTS.find(s=>f<s.end);beginVisualQCFrame();beginVisualQCShot({id:shot.id,camera:{version:2}});cameraLayer({save(){},restore(){},translate(){},scale(){}},c,1,()=>{});const evidence=getVisualQCFrame();assert.equal(evidence.cameras.length,1);assert.equal(evidence.cameras[0].shot_id,shot.id);assert.deepEqual(evidence.cameras[0].targets,c.targets);if(c.cut)cuts.push(f);}assert.deepEqual(cuts.sort((a,b)=>a-b),[144,216]);});
 ok('V3 '+viewport.width+'x'+viewport.height+' cut changes camera only',()=>{for(const f of [144,216]){const a=p.sample(f-1),b=p.sample(f);assert.ok(Math.abs(a.cx-b.cx)+Math.abs(a.cy-b.cy)+Math.abs(a.height-b.height)>1);assert.equal(b.cut,true);}assert.ok(p.maxima.panSpeed<=p.limits.panSpeed&&p.maxima.panAcceleration<=p.limits.panAcceleration);});
}
console.log(tests+' actual scene continuity groups PASS');
