import assert from 'node:assert/strict';
import {solveComposition,sampleComposition,drawComposition} from '../engine/adaptive-composition.js';
import {compileLayout,createLayoutItem} from '../engine/scene-layout.js';
import {beginVisualQCFrame,beginVisualQCShot,getVisualQCFrame} from '../engine/visual-qc-observer.js';
import {layoutFrameIssues,createLayoutAudit} from './layout_quality.mjs';
import {COMPOSITION_SHOTS,getComposition,compositionSample} from '../examples/composition-preview/shared/composition-scene.js';
const layout=compileLayout({id:'generic-floor',zones:[{id:'floor',layer:1,allowedKinds:['prop'],anchorY:[300,300],minGap:30}]});
const object=(id,role,xs)=>({id,role,positions:xs.map(x=>({zone:'floor',x,y:300})),scales:[.8,1],preferredScale:1,build({x,y,scale,zone}){return createLayoutItem({id,kind:'prop',zone,anchor:[x,y],bounds:{x:x-50*scale,y:y-120*scale,width:100*scale,height:120*scale},protected:role==='subject',paint(){}});}});
const generic={id:'arbitrary-props',layout,world:{x:-100,y:-200,width:1400,height:1100},duration:1,fps:12,objects:[object('subject','subject',[300]),object('support','support',[300,550])]};
const viewport={width:1080,height:1920};
const plan=solveComposition(generic,viewport);
assert.equal(plan.choices.find(x=>x.id==='support').x,550,'Overlapping candidate must be rejected');
assert.deepEqual(plan.choices,solveComposition({...generic,objects:[...generic.objects].reverse()},viewport).choices);
assert.throws(()=>solveComposition({...generic,objects:[object('subject','subject',[300]),object('support','support',[300])]},viewport),/No feasible composition/);
assert.throws(()=>solveComposition({...generic,budget:1},viewport),/budget/);
assert.throws(()=>sampleComposition(plan,-1));
assert.throws(()=>sampleComposition(plan,2));
const ctx={save(){},restore(){},translate(){},scale(){}};
beginVisualQCFrame();beginVisualQCShot({id:'one',camera:{version:2},layout:{version:1},composition:{version:1}});
assert.ok(layoutFrameIssues(getVisualQCFrame()).some(i=>i.code==='REQUIRED_COMPOSITION_NOT_VALIDATED'));
drawComposition(ctx,plan,0);assert.deepEqual(layoutFrameIssues(getVisualQCFrame()),[]);
const audit=createLayoutAudit();audit.record(0,getVisualQCFrame());
assert.equal(audit.report({shots:[{id:'one',start:0,end:1,layout:{version:1},composition:{version:1}}],fps:2,scope:'motion'}).status,'INCOMPLETE');
let frames=0;const records=[];
for(const id of COMPOSITION_SHOTS){
 const variants=[];
 for(const v of [{width:1920,height:1080},{width:1080,height:1920}]){
  const p=getComposition(id,v);assert.ok(p.search.evaluated>1&&p.search.validatedSamples===97);
  const start=compositionSample(id,0,v),end=compositionSample(id,4,v);
  assert.ok(start.metrics.some(m=>m.role==='subject'));
  for(let i=0;i<96;i++){
   const a=compositionSample(id,i/24,v);
   assert.ok(a.metrics.every(m=>m.rect.x>=.075-1e-6&&m.rect.y>=.15-1e-6&&m.rect.x+m.rect.width<=.925+1e-6&&m.rect.y+m.rect.height<=.91+1e-6));
   frames++;
  }
  assert.deepEqual(compositionSample(id,0,v).metrics,start.metrics,'Order independent evaluation');
  variants.push({viewport:v,choices:p.choices,cameraHeight:p.cameraHeight,search:p.search,initial:start.metrics,final:end.metrics});
 }
 assert.notEqual(variants[0].cameraHeight,variants[1].cameraHeight,'Aspect-adaptive framing required');
 records.push({id,variants});
}
assert.equal(frames,576);
console.log(JSON.stringify({status:'PASS',preflight_frames:frames,regressions:['collision rejection','unsatisfiable layout','bounded search','stable object order','safe area','role size','actual painted evidence','incomplete frame detection','format adaptation'],scenes:records},null,2));
