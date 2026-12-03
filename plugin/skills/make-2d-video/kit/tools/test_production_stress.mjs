import assert from 'node:assert/strict';
import fs from 'node:fs';
import {E,setStyle,getShot} from '../engine/core.js';
import {compileAssetSelection,getSelectedShot} from '../engine/asset-selection.js';
import {beginVisualQCFrame,beginVisualQCShot,getVisualQCFrame} from '../engine/visual-qc-observer.js';
import {layoutFrameIssues,createLayoutAudit} from './layout_quality.mjs';
import {registerStressPreview,STRESS_COMBINED_SHOTS,stressPlan,stressSample} from '../examples/stress-preview/shared/stress-scene.js';
import {interactionSample} from '../examples/interaction-preview/shared/interaction-scene.js';
import {preflightExpansion} from '../examples/expansion-preview/shared/expansion-scene.js';
const load=dir=>JSON.parse(fs.readFileSync(new URL('../examples/'+dir+'/story/shots.json',import.meta.url),'utf8'));
const story=load('stress-preview');
assert.deepEqual(load('stress-preview-portrait'),story);
assert.equal(story.duration,40);assert.equal(story.shots.length,9);
let end=0;for(const s of story.shots){assert.equal(s.start,end);end=s.end;}assert.equal(end,40);
const selection=compileAssetSelection(story);assert.equal(selection.status,'PASS');
const refs=selection.shots.flatMap(s=>s.requests.filter(r=>r.entity).map(r=>[r.entity,r.selected.id]));
assert.equal(new Set(refs.filter(r=>r[0]==='service-van').map(r=>r[1])).size,1);
assert.equal(new Set(refs.filter(r=>r[0]==='hospital-site').map(r=>r[1])).size,1);
const changed=JSON.parse(JSON.stringify(story));changed.shots.find(s=>s.id==='arrival').assetSelection.requirements.find(r=>r.id==='van').name='sedan';
assert.equal(compileAssetSelection(changed).status,'BLOCKED');
const ctx=new Proxy({globalAlpha:1},{get(o,k){if(k in o)return o[k];if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});return ()=>{};}});
setStyle('dusk');E.shots=story.shots;E.assetSelection=selection;
registerStressPreview();let frames=0,combined=0,seekChecks=0,observed=0;const results=[];
for(const v of [{width:1920,height:1080},{width:1080,height:1920}]){
 E.W=v.width;E.H=v.height;E.vertical=v.height>v.width;
 const audit=createLayoutAudit(),stats=[];
 for(const s of story.shots){
  const count=(s.end-s.start)*24,first=s.start*24;
  const isCombined=STRESS_COMBINED_SHOTS.includes(s.id);
  if(isCombined){const p=stressPlan(selection,s.id,v);assert.equal(p.composition.search.validatedSamples,count+1);}
  const draw=f=>{beginVisualQCFrame();beginVisualQCShot(s);getShot(s.id).draw(ctx,f/24);const evidence=getVisualQCFrame();assert.deepEqual(layoutFrameIssues(evidence),[]);return evidence;};
  for(let f=0;f<count;f++){
   const t=f/24;
   if(isCombined){stressSample(selection,s.id,t,v);combined++;}
   else if(s.interaction){assert.equal(interactionSample(s.id,t,v).evidence.status,'PASS');}
   else{assert.equal(preflightExpansion(getSelectedShot(selection,s.id),s,t,v).status,'PASS');}
   const evidence=draw(f);assert.deepEqual(audit.record(first+f,evidence),[]);frames++;observed++;
  }
  for(const f of [count-1,0,Math.floor(count/2),1]){
   const a=draw(f),b=draw(f);assert.deepEqual(a,b);
   assert.deepEqual(audit.record(first+f,a),[]);seekChecks++;
  }
  stats.push({id:s.id,frames:count,combined:isCombined});
 }
 const report=audit.report({shots:story.shots,fps:24,scope:'motion'});assert.equal(report.status,'PASS');assert.equal(report.valid_frames,960);
 results.push({viewport:v,frames:report.valid_frames,shots:stats});
}
assert.equal(frames,1920);assert.equal(combined,768);assert.equal(observed,1920);
console.log(JSON.stringify({status:'PASS',frames,combined,observed,seek_checks:seekChecks,shots:9,results},null,2));
