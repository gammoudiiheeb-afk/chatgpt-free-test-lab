import assert from 'node:assert/strict';
import {compileCinematicDirection,DEFAULT_LIMITS} from '../engine/cinematic-direction-v3.js';
import {cameraLayer} from '../engine/camera-v2.js';
import {beginVisualQCFrame,beginVisualQCShot,getVisualQCFrame} from '../engine/visual-qc-observer.js';
const views=[{width:1920,height:1080},{width:1080,height:1920}];
let passed=0;const test=(name,fn)=>{fn();console.log('PASS '+name);passed++;};
const box=(x,y,width,height)=>({x,y,width,height});
const world=box(-900,-500,3400,1800),events=[{kind:'travel',start:0,end:72,subject:'actor',anchor:'root',hidden:['signal'],facing:1,minHeight:650},{kind:'discover',start:72,end:144,subject:'actor',focus:'signal',revealBy:137},{kind:'contact',start:144,end:216,details:['wrist','switch'],minHeight:220},{kind:'reaction',start:216,end:288,focus:'face',minHeight:160}];
const ease=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
function targets(f){const x=f<72?370+290*ease(f/72):660+455*ease((f-72)/72),hand=1150+80*ease((f-144)/24);return {actor:box(x-40,350,80,390),root:box(x-.5,500,1,1),face:box(x-43,355,86,86),signal:box(1270,360,80,100),wrist:box(hand-12,485,24,24),switch:box(1225,475,30,30)};}
for(const viewport of views){
 const aspect=viewport.width/viewport.height,build=(extra={})=>compileCinematicDirection({world,viewport,events,sampleTargets:targets,...extra}),d=build();
 test(aspect+' generic signal: four intent modes, independent of asset kind',()=>{
  assert.deepEqual(d.segments.map(s=>s.mode),['follow','reveal','locked-insert','reaction-cut']);
  assert.equal(d.total,288);assert.ok(d.segments[0].holdFrames>0);for(let f=0;f<72;f++)assert.ok(d.sample(f).targets.find(t=>t.id==='signal').outside);
  for(let f=137;f<144;f++)assert.ok(d.sample(f).targets.find(t=>t.id==='signal').inSafe);
  for(const f of [0,71,72,143,144,215,216,287])assert.equal(d.sample(f).cut,[144,216].includes(f));
 });
 test(aspect+' safe ROIs and actual camera movement bounds',()=>{
  for(let f=0;f<288;f++)for(const t of d.sample(f).targets)if(t.required)assert.ok(t.inSafe,`${f}: ${t.id}`);
  for(const k of Object.keys(DEFAULT_LIMITS))assert.ok(d.maxima[k]<=DEFAULT_LIMITS[k]);
  for(const [a,b] of [[144,215],[216,287]])for(let f=a;f<=b;f++)assert.deepEqual([d.sample(f).cx,d.sample(f).cy,d.sample(f).height],[d.sample(a).cx,d.sample(a).cy,d.sample(a).height]);
 });
 test(aspect+' stateless seek: all frames forward, reverse, permutation and fresh plan',()=>{
  const fresh=build(),expected=Array.from({length:288},(_,f)=>JSON.stringify(d.sample(f)));
  for(const order of [Array.from({length:288},(_,f)=>287-f),Array.from({length:288},(_,f)=>(f*173+17)%288)])for(const f of order)assert.equal(JSON.stringify(fresh.sample(f)),expected[f]);
 });
 test(aspect+' actual Camera V2 cameraLayer emits matching evidence',()=>{
  const ctx={save(){},restore(){},translate(){},scale(){}};
  for(let f=0;f<288;f++){beginVisualQCFrame();beginVisualQCShot({id:'test',camera:{version:2}});const s=d.sample(f);cameraLayer(ctx,s,1,()=>{});const actual=getVisualQCFrame();assert.equal(actual.cameras.length,1);assert.deepEqual(actual.cameras[0].targets,s.targets);assert.equal(actual.cameras[0].cx,s.cx);assert.ok(!actual.cameras[0].issues.some(x=>x.severity==='error'));}
 });
 test(aspect+' missing ROI and impossible motion fail closed',()=>{
  assert.throws(()=>build({sampleTargets:f=>{const {signal,...rest}=targets(f);return rest;}}),/missing ROI/);
  assert.throws(()=>build({limits:{panSpeed:.001}}),/panSpeed/);
 });
 test(aspect+' small travel stays in dead zone',()=>{
  const p=build({events:[{kind:'travel',start:0,end:24,subject:'actor',anchor:'root',minHeight:650}],sampleTargets:f=>({actor:box(400+f/4,350,80,390),root:box(440+f/4,500,1,1)})});
  for(let f=0;f<24;f++)assert.equal(p.sample(f).cx,p.sample(0).cx);
 });
}
console.log(passed+' intent groups PASS');
