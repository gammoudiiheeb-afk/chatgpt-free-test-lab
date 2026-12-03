import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {setStyle,E} from '../engine/core.js';
import {EXPANDED_ASSET_IDS,expandedAssetCatalog,createExpandedAsset,expandedAssetAnchor,expandedAssetBounds,expandedWheelPhase,expandedRotorPhase,drawExpandedAsset} from '../engine/expanded-assets.js';
import {assetCatalog} from '../engine/transport-assets.js';
import {compileAssetSelection,resolveVisualRequest,getSelectedShot,selectionCatalog} from '../engine/asset-selection.js';
import {expandedLayoutAsset} from '../engine/expanded-layout.js';
import {drawSelectedLayout} from '../engine/selected-assets.js';
import {compileLayout,validateLayout} from '../engine/scene-layout.js';
import {beginVisualQCFrame,beginVisualQCShot,getVisualQCFrame} from '../engine/visual-qc-observer.js';
import {layoutFrameIssues,createLayoutAudit} from './layout_quality.mjs';
import {auditVisualRequirements} from './visual_gap_report.mjs';
import {expansionFrame,preflightExpansion} from '../examples/expansion-preview/shared/expansion-scene.js';
setStyle('dusk');E.W=1920;E.H=1080;
const catalog=expandedAssetCatalog(),near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
assert.equal(catalog.length,16);assert.equal(new Set(EXPANDED_ASSET_IDS).size,16);
assert.ok(catalog.every(a=>!assetCatalog().some(b=>a.id===b.id)));
assert.equal(selectionCatalog().length,57);
const resolve=(name,extra={})=>resolveVisualRequest({id:'test',type:'asset',name,...extra});
assert.equal(resolve('submarine').status,'UNAVAILABLE');
assert.equal(resolve('ambulance',{requires:['motion:rotorPhase']}).status,'INCOMPATIBLE');
assert.equal(resolve('plane').status,'AMBIGUOUS');
assert.equal(resolve('medical bed',{requires:['anchor:mattress']}).selected.id,'hospital-bed');
assert.equal(resolve('notebook computer',{requires:['anchor:ground']}).selected.id,'laptop');
assert.throws(()=>createExpandedAsset('submarine'),/Unknown expanded asset/);
assert.throws(()=>createExpandedAsset('laptop',{scale:0}));
assert.throws(()=>createExpandedAsset('laptop',{rotation:NaN}));
assert.throws(()=>createExpandedAsset('laptop',{facing:0}));
assert.throws(()=>createExpandedAsset('laptop',{color:'red'}));
assert.throws(()=>expandedAssetAnchor(createExpandedAsset('laptop'),'unknown'));
assert.throws(()=>expandedLayoutAsset('test','laptop','zone',{}, {support:'air'}));
assert.throws(()=>expandedWheelPhase(createExpandedAsset('laptop')));
assert.throws(()=>expandedRotorPhase(createExpandedAsset('laptop')));
function recordingContext(){
 const trace=[],stack=[],state={globalAlpha:1};let depth=0;
 const record=(k,args)=>{assert.ok(args.every(x=>typeof x!=='number'||Number.isFinite(x)),'non-finite canvas argument: '+k);trace.push([k,...args]);};
 const ctx=new Proxy(state,{get(o,k){if(k in o)return o[k];if(k==='save')return ()=>{stack.push({...o});depth++;record('save',[]);};if(k==='restore')return ()=>{assert.ok(depth>0);for(const prop of Object.keys(o))delete o[prop];Object.assign(o,stack.pop());depth--;record('restore',[]);};if(k==='createLinearGradient'||k==='createRadialGradient')return (...a)=>{record(k,a);return {addColorStop:(...v)=>record('colorStop',v)};};return (...a)=>record(String(k),a);},set(o,k,v){record('set',[String(k),typeof v==='object'?'gradient':v]);o[k]=v;return true;}});
 return {ctx,finish(){assert.equal(depth,0,'balanced canvas transforms');return trace;}};
}
function trace(a){const r=recordingContext();drawExpandedAsset(r.ctx,a);const t=r.finish();assert.ok(t.length>25);return JSON.stringify(t);}
const hashes=[],wheelIds=[],motionIds=[];
for(const c of catalog){
 const a=createExpandedAsset(c.id,{x:123,y:456,scale:1.5,rotation:.22,facing:-1,time:.13,travel:65,rpm:680,shadow:false});
 const b=expandedAssetBounds(a);assert.ok(b.width>0&&b.height>0);
 for(const name of c.anchors){const [x,y]=expandedAssetAnchor(a,name);assert.ok(x>=b.x-1e-6&&x<=b.x+b.width+1e-6&&y>=b.y-1e-6&&y<=b.y+b.height+1e-6,c.id+':'+name);}
 near(expandedAssetAnchor(a,'ground')[0],123);near(expandedAssetAnchor(a,'ground')[1],456);
 const plain=createExpandedAsset(c.id,{x:0,y:0,scale:2,shadow:false});
 assert.deepEqual(expandedAssetBounds(plain),{x:-c.width,y:-c.height*2,width:c.width*2,height:c.height*2});
 assert.equal(resolve(c.id,{category:c.category}).selected.id,c.id);
 for(const alias of c.aliases)assert.equal(resolve(alias,{category:c.category}).selected.id,c.id);
 for(const motion of c.motion)assert.ok(resolve(c.id,{requires:['motion:'+motion]}).selected);
 const t=trace(a);assert.equal(trace(a),t);hashes.push(createHash('sha256').update(t).digest('hex'));
 if(c.motion.includes('wheelRotation')){
  const d=createExpandedAsset(c.id,{scale:2,travel:2*a.s.radius*Math.PI*2,facing:-1,shadow:false});
  near(expandedWheelPhase(d),-Math.PI*2);wheelIds.push(c.id);
  assert.notEqual(trace(plain),trace(createExpandedAsset(c.id,{scale:2,travel:15,shadow:false})));
 }
 if(c.motion.includes('rotorPhase')){near(expandedRotorPhase(a),.13*680*Math.PI/30);motionIds.push(c.id);}
 if(c.motion.includes('waveform')||c.motion.includes('beacon')||c.motion.includes('rotorPhase')){
  const a1=createExpandedAsset(c.id,{time:.01,rpm:680,shadow:false}),a2=createExpandedAsset(c.id,{time:.32,rpm:680,shadow:false});
  assert.notEqual(trace(a1),trace(a2),c.id+' dynamic paint');motionIds.push(c.id);
 }
}
assert.equal(new Set(hashes).size,16);
assert.equal(auditVisualRequirements({style:'dusk'},{shots:[{id:'a',requiredVisuals:catalog.map(a=>({type:'asset',name:a.id}))}]},[]).length,0);
const story=JSON.parse(fs.readFileSync(new URL('../examples/expansion-preview/story/shots.json',import.meta.url),'utf8'));
const plan=compileAssetSelection(story);assert.equal(plan.status,'PASS',JSON.stringify(plan));assert.equal(plan.shots.length,7);
assert.deepEqual([...new Set(plan.shots.flatMap(s=>s.requests.map(r=>r.selected.id)))].sort(),[...EXPANDED_ASSET_IDS].sort());
const hospital=plan.shots.flatMap(s=>s.requests.filter(r=>r.entity==='hospital-site'));assert.equal(hospital.length,2);assert.ok(hospital.every(r=>r.selected.id==='hospital-building'));
let frames=0,paints=0,attachments=0;const summaries=[];
for(const v of [{width:1920,height:1080},{width:1080,height:1920}]){
 const audit=createLayoutAudit();
 for(const [j,brief] of story.shots.entries()){
  const shot=getSelectedShot(plan,brief.id);
  for(let f=0;f<72;f++){
   const t=f/24,r=expansionFrame(shot,brief,t,v),check=validateLayout(r.layout,r.items,r.camera);
   assert.equal(check.status,'PASS',JSON.stringify({shot:brief.id,f,v,issues:check.issues}));
   frames++;
   beginVisualQCFrame();beginVisualQCShot(brief);
   assert.ok(layoutFrameIssues(getVisualQCFrame()).some(x=>x.code==='REQUIRED_SELECTION_NOT_PAINTED'));
   const ctx=recordingContext(),receipt=drawSelectedLayout(ctx.ctx,shot,r.layout,r.items,r.camera);ctx.finish();
   assert.equal(receipt.painted.length,shot.requests.length);
   assert.deepEqual(layoutFrameIssues(getVisualQCFrame()),[]);assert.deepEqual(audit.record(j*72+f,getVisualQCFrame()),[]);
   paints+=receipt.painted.length;
   if(brief.id==='office'){
    const desk=r.items.find(x=>x.id==='desk'),laptop=r.items.find(x=>x.id==='laptop');
    assert.deepEqual(laptop.anchor,desk.supportAnchors.top);near(laptop.bounds.y+laptop.bounds.height,desk.supportAnchors.top[1]);attachments++;
    if(f===0){const wrong=expandedLayoutAsset('laptop','laptop',laptop.zone,{x:laptop.anchor[0]+10,y:laptop.anchor[1],scale:1},{support:'attached',attach:{parent:'desk',anchor:'top',reason:'negative test'},protected:true});assert.ok(validateLayout(r.layout,r.items.map(x=>x.id==='laptop'?wrong:x),r.camera).issues.some(i=>i.code==='INVALID_ATTACHMENT'));}
   }
  }
  assert.equal(preflightExpansion(shot,brief,3,v).status,'PASS');
 }
 const report=audit.report({shots:story.shots,fps:24,scope:'motion'});
 assert.equal(report.status,'PASS',JSON.stringify(report));assert.equal(report.valid_frames,504);
 summaries.push({viewport:v,frames:report.valid_frames,shots:report.shots.map(s=>({id:s.id,frames:s.selection_frames,assets:s.selected_assets}))});
}
assert.equal(frames,1008);assert.equal(paints,2448);assert.equal(attachments,144);
console.log(JSON.stringify({status:'PASS',expanded_assets:16,total_catalog:57,preflight_frames:frames,native_paints:paints,attached_frames:attachments,wheel_assets:wheelIds,dynamic_assets:[...new Set(motionIds)],distinct_trace_hashes:hashes.length,continuity:{entity:'hospital-site',shots:2,asset:'hospital-building'},aspects:summaries},null,2));
