import assert from 'node:assert/strict';
import {compileLayout,createLayoutItem,layoutAsset,validateLayout,drawLayout,assetBounds} from '../engine/scene-layout.js';
import {createAsset} from '../engine/transport-assets.js';
import {createCameraPlan,sampleCamera} from '../engine/camera-v2.js';
import {beginVisualQCFrame,beginVisualQCShot,getVisualQCFrame} from '../engine/visual-qc-observer.js';
import {createLayoutAudit,layoutFrameIssues} from './layout_quality.mjs';
import {sampleLayoutShot,SHOT_DURATIONS} from '../examples/transport-assets-preview/shared/layout-scene.js';
const paint=()=>{},zone=(id,layer,kinds,y,extra={})=>({id,layer,allowedKinds:kinds,anchorY:[y,y],...extra});
const simple=compileLayout({id:'regression',zones:[zone('walkway',10,['character'],707),zone('road',20,['vehicle'],862),zone('road-other',30,['vehicle'],1001)]});
const item=(id,kind,z,x,y,w,h,extra={})=>createLayoutItem({id,kind,zone:z,anchor:[x,y],bounds:{x:x-w/2,y:y-h,width:w,height:h},paint,...extra});
const human=item('hero','character','walkway',560,707,72,200,{contacts:[[550,707],[570,707]],protected:true});
// Reproduce the user's screenshot: the bus is drawn across a protected hero,
// and two near vehicles are packed onto the same road plane.
const bus=layoutAsset('bus','city-bus','road',{x:560,y:862,scale:1.42});
const sedan=layoutAsset('sedan','sedan','road',{x:390,y:862,scale:1.14});
const bad=validateLayout(simple,[human,bus,sedan]);
assert.equal(bad.status,'FAIL');assert.ok(bad.issues.some(x=>x.code==='SAME_PLANE_SPACING'));assert.ok(bad.issues.some(x=>x.code==='PROTECTED_SUBJECT_OCCLUSION'));
assert.ok(validateLayout(simple,[item('floating','character','walkway',10,680,50,100,{contacts:[[10,680]]})]).issues.some(x=>x.code==='UNSUPPORTED_ANCHOR'));
assert.ok(validateLayout(simple,[item('unplanted','character','walkway',10,707,50,100)]).issues.some(x=>x.code==='UNPLANTED_CHARACTER'));
assert.ok(validateLayout(simple,[item('wrong-zone','character','road',10,862,50,100,{contacts:[[10,862]]})]).issues.some(x=>x.code==='FORBIDDEN_KIND'));
assert.ok(validateLayout(simple,[layoutAsset('bad-parking','sedan','walkway',{x:20,y:707})]).issues.some(x=>x.code==='FORBIDDEN_KIND'));
assert.throws(()=>compileLayout({id:'bad',zones:[zone('fake',0,['vehicle'],0,{occlusion:'background'})]}));
assert.throws(()=>layoutAsset('plane','airliner','road',{x:0,y:862,gear:0}));
assert.throws(()=>validateLayout(simple,[human,human]));
const attachPlan=compileLayout({id:'attachment',zones:[zone('platform',10,['furniture'],300),zone('supported',20,['character'],200,{support:'attached'})]});
const seat=item('seat','furniture','platform',100,300,160,100,{supportAnchors:{seat:[100,200]}});
const actor=item('seated','character','supported',100,200,50,100,{support:'attached',attach:{parent:'seat',anchor:'seat',reason:'Authored seated contact'}});
assert.equal(validateLayout(attachPlan,[actor,seat]).status,'PASS');
const wrong=item('wrong','character','supported',105,200,50,100,{support:'attached',attach:{parent:'seat',anchor:'seat',reason:'Invalid contact test'}});
assert.ok(validateLayout(attachPlan,[wrong,seat]).issues.some(i=>i.code==='INVALID_ATTACHMENT'));
const behind=item('back','prop','behind',100,100,60,60);
const front=item('front','prop','front',110,120,60,60);
const z=[zone('behind',1,['prop'],100),zone('front',2,['prop'],120)];
assert.equal(validateLayout(compileLayout({id:'deny',zones:z}),[behind,front]).status,'FAIL');
const allow=compileLayout({id:'allow',zones:z,occlusionPermissions:[{front:'front',back:'back',reason:'Deliberate prop overlap',maxCoveredFraction:.6}]});
assert.equal(validateLayout(allow,[front,behind]).status,'PASS');
assert.equal(validateLayout(allow,[front,{...behind,protected:true}]).status,'FAIL');
assert.equal(validateLayout(allow,[front,behind]).approvedOcclusions.length,1);
const b=assetBounds(createAsset('airliner',{rotation:Math.PI/2,scale:2}));assert.ok(b.height>b.width);
const camera=sampleCamera(createCameraPlan({world:{x:-500,y:-500,width:2500,height:2000},duration:1,mode:'locked',from:{x:800,y:500,height:1000}}),0,{width:1920,height:1080});
const audit=createLayoutAudit();beginVisualQCFrame();beginVisualQCShot({id:'missing',layout:{version:1}});assert.equal(layoutFrameIssues(getVisualQCFrame()).length,1);
let calls=[];const drawPlan=compileLayout({id:'order',zones:[zone('far',1,['building'],100,{occlusion:'background'}),zone('near',2,['prop'],300)]});
const a=item('a','building','far',500,100,50,50,{paint:()=>calls.push('a')});
const c=item('c','prop','near',1000,300,50,50,{paint:()=>calls.push('c')});
const ctx={save(){},restore(){},translate(){},scale(){}};
beginVisualQCFrame();beginVisualQCShot({id:'one',layout:{version:1}});
drawLayout(ctx,drawPlan,[c,a],camera);assert.deepEqual(calls,['a','c']);assert.deepEqual(layoutFrameIssues(getVisualQCFrame()),[]);
audit.record(0,getVisualQCFrame());
assert.equal(audit.report({shots:[{id:'one',start:0,end:1,layout:{version:1}}],fps:2,scope:'motion'}).status,'INCOMPLETE');
let total=0,totalPairs=0;const scenes=[];
for(const [id,duration] of Object.entries(SHOT_DURATIONS)){
 let minGap=null,frameCount=0;
 for(let f=0;f<=Math.round(duration*24);f++){
  const s=sampleLayoutShot(id,f/24,{width:1920,height:1080});
  const r=validateLayout(s.layout,s.items,s.camera);
  assert.equal(r.status,'PASS',id+' @ '+(f/24)+' '+JSON.stringify(r.issues));
  const reverse=validateLayout(s.layout,[...s.items].reverse(),s.camera);
  assert.deepEqual(r.drawOrder,reverse.drawOrder,'Deterministic sort must ignore author insertion order');
  if(f<Math.round(duration*24)){total++;frameCount++;totalPairs+=r.pairs;if(r.minimumSamePlaneGap!==null)minGap=minGap===null?r.minimumSamePlaneGap:Math.min(minGap,r.minimumSamePlaneGap);}
 }
 scenes.push({id,frames:frameCount,minimum_same_plane_gap:minGap});
}
assert.equal(total,432);
console.log(JSON.stringify({status:'PASS',preflight_frames:total,checked_pairs:totalPairs,regression_reproduced:bad.issues.map(i=>i.code),scenes,tests:['same-plane spacing','protected subject','support bands','planted feet','forbidden kinds','explicit attachment','occlusion permission','deterministic sort','actual draw evidence','missing frame detection','all scene frames and shot boundaries']},null,2));
