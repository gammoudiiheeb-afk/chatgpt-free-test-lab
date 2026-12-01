import assert from 'node:assert/strict';
import {compileAdaptiveCamera,sampleAdaptiveCamera,verifyAdaptiveFrame,auditAdaptiveJoin} from '../engine/adaptive-camera.js';
const world={x:-400,y:-300,width:2400,height:1600};
const fmt=(aspect='16:9',captions=true)=>({aspect,captions,caption_safe_zone:aspect==='9:16'?[.06,.08,.94,.24]:[.06,.72,.94,.94],width:aspect==='9:16'?720:1280,height:aspect==='9:16'?1280:720,fps:12});
const shot=(options={})=>({id:'s1',set:'novel-set',start:0,end:2,camera:{target:'hero',adaptive:{mode:'follow',lens:'medium',secondary_targets:[],anchor:{x:.5,y:.5},facing:1,look_room:.06,join:'cut',...options}}});
const moving={keyframes:[{t:0,x:300,y:400,width:100,height:200},{t:2,x:660,y:400,width:100,height:200}]};
const prop={box:{x:580,y:440,width:40,height:40}};
const tracks={hero:moving,prop};
const build=(s=shot(),f=fmt(),tr=tracks,w=world)=>compileAdaptiveCamera({shot:s,format:f,world:w,tracks:tr});
for(const aspect of ['16:9','9:16']){
 const f=fmt(aspect),v={width:f.width,height:f.height};
 const p=build(shot(),f),a=sampleAdaptiveCamera(p,0,v),b=sampleAdaptiveCamera(p,2,v);
 assert.ok(b.cx>a.cx+250,'follow actual moving target');
 assert.deepEqual(sampleAdaptiveCamera(p,0,v),a);
 for(let i=0;i<=24;i++){const t=i/12,s=sampleAdaptiveCamera(p,t,v);verifyAdaptiveFrame(p,s,{hero:{x:300+180*t,y:400,width:100,height:200}});}
 assert.throws(()=>verifyAdaptiveFrame(p,a,{hero:{x:3000,y:400,width:100,height:200}}),/ACTUAL_ROI/);
 for(const mode of ['locked','pan','dolly','reveal','two']){
  const pp=build(shot({mode,secondary_targets:mode==='two'?['prop']:[]}),f);
  for(let i=0;i<=24;i++)sampleAdaptiveCamera(pp,i/12,v);
 }
 const insert=shot({mode:'insert',lens:'insert'});insert.camera.target='prop';
 assert.equal(sampleAdaptiveCamera(build(insert,f),1,v).targets[0].id,'prop');
 const previous=build(shot({facing:0,look_room:0}),f,{hero:{box:{x:660,y:400,width:100,height:200}}});
 const next=shot({facing:0,look_room:0,join:'match'});next.id='s2';next.start=2;next.end=4;
 const m=build(next,f,{hero:{box:{x:660,y:400,width:100,height:200}}});
 assert.equal(auditAdaptiveJoin(previous,m,v).status,'PASS');
 assert.throws(()=>auditAdaptiveJoin(previous,build(next,f,{hero:{box:{x:900,y:400,width:100,height:200}}}),v),/geometry drift/);
 assert.throws(()=>auditAdaptiveJoin(previous,build({...next,set:'other'},f,{hero:{box:{x:660,y:400,width:100,height:200}}}),v),/world\/set/);
 assert.throws(()=>sampleAdaptiveCamera(p,0,{width:v.height,height:v.width}),/aspect/);
}
assert.throws(()=>build(shot(),fmt(),{}),/missing actual geometry/);
assert.throws(()=>build(shot({mode:'two'})),/two requires/);
assert.throws(()=>build(shot({anchor:{x:.5,y:.1}}),fmt('9:16')),/outside safe/);
assert.throws(()=>build(shot(),fmt(),{hero:{keyframes:[moving.keyframes[0]]}}),/endpoints/);
assert.throws(()=>sampleAdaptiveCamera(build(shot(),fmt(),{hero:{box:{x:9999,y:400,width:100,height:200}}}),0,fmt()),/TARGET_OUTSIDE_WORLD|TARGET_CLIPPED/);
// Regression from visual inspection: medium must not become an extreme
// wide shot simply because an authored background has more overscan.
for(const aspect of ['16:9','9:16']){
 const f=fmt(aspect,false),v={width:f.width,height:f.height};
 const s=shot({facing:0,look_room:0}),tr={hero:{box:{x:660,y:400,width:100,height:200}}};
 const huge={x:-10000,y:-10000,width:22000,height:22000};
 const samples=['wide','medium','close','insert'].map(lens=>{
  const a=shot({lens,facing:0,look_room:0});
  const small=sampleAdaptiveCamera(build(a,f,tr,world),1,v);
  const large=sampleAdaptiveCamera(build(a,f,tr,huge),1,v);
  assert.ok(Math.abs(small.scale-large.scale)<1e-7,'lens changed with irrelevant world extent');
  return small.targets[0].screen.height/v.height;
 });
 assert.ok(samples[1]>=.54&&samples[1]<=.56,'medium primary subject occupancy');
 assert.ok(samples.every((n,i)=>i===0||n>samples[i-1]),'tighter lenses should increase subject prominence');
}
// Reproduce the portrait failure: interpolated geometry can miss a
// moving limb when the combined subject/prop spans the available width.
// Live geometry augments fit, not the authored tracking aim. Never relax QC.
{
 const f=fmt('9:16',false),v={width:f.width,height:f.height};
 const p=build(shot({secondary_targets:['prop'],facing:0,look_room:0}),f);
 const t=1,actual={hero:{x:300,y:395,width:170,height:215},prop:prop.box};
 const old=sampleAdaptiveCamera(p,t,v);
 assert.throws(()=>verifyAdaptiveFrame(p,old,actual),/ACTUAL_ROI_OUTSIDE_SAFE_AREA/);
 const fixed=sampleAdaptiveCamera(p,t,v,actual);
 assert.ok(fixed.height>old.height,'actual limb extent must widen a tight frame');
 assert.deepEqual(fixed.targets.find(x=>x.id==='hero').box,actual.hero,'QC must record actual, not interpolated ROI');
 verifyAdaptiveFrame(p,fixed,actual);
 assert.deepEqual(sampleAdaptiveCamera(p,t,v,actual),fixed,'live fit deterministic');
 assert.throws(()=>sampleAdaptiveCamera(p,t,v,{hero:actual.hero}),/actual ROI missing/);
 assert.throws(()=>sampleAdaptiveCamera(p,t,v,{...actual,hero:{...actual.hero,x:9999}}),/TARGET_OUTSIDE_WORLD|TARGET_CLIPPED|SAFE_AREA_OVERFLOW/);
 const locked=build(shot({mode:'locked',facing:0,look_room:0}),f);
 const lockedStart=sampleAdaptiveCamera(locked,0,v);
 const lockedLive=sampleAdaptiveCamera(locked,1,v,{hero:{x:500,y:400,width:100,height:200}});
 assert.equal(lockedLive.cx,lockedStart.cx);assert.equal(lockedLive.cy,lockedStart.cy);assert.equal(lockedLive.height,lockedStart.height);
 assert.throws(()=>sampleAdaptiveCamera(locked,1,v,{hero:{x:1500,y:400,width:100,height:200}}),/TARGET_CLIPPED|SAFE_AREA_OVERFLOW/);
}
console.log('PASS adaptive camera: both aspects, 7 modes, named geometry, safe area, actual ROI, matched joins, deterministic seeks, invalid inputs, target-relative lens occupancy, exact-frame portrait fit and locked-camera invariance');
