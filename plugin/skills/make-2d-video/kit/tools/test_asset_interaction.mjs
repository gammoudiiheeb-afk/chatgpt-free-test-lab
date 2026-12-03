import assert from 'node:assert/strict';
import {createSlidingPortal,portalAt,inspectInteraction,gripActor,compileInteraction,drawInteraction} from '../engine/asset-interaction.js';
import {POSES} from '../engine/rig2d.js';
import {setStyle} from '../engine/core.js';
import {beginVisualQCFrame,beginVisualQCShot,getVisualQCFrame} from '../engine/visual-qc-observer.js';
import {layoutFrameIssues} from './layout_quality.mjs';
import {INTERACTION_SHOTS,interactionPlan,interactionSample} from '../examples/interaction-preview/shared/interaction-scene.js';
const p=createSlidingPortal({opening:{x:10,y:20,width:100,height:200},control:[80,120],handle:true});
assert.equal(portalAt(p,0).clear.width,0);assert.equal(portalAt(p,1).clear.width,100);
assert.equal(portalAt(p,.5).leaf.x,-40);assert.deepEqual(portalAt(p,.5).control,[30,120]);
assert.throws(()=>portalAt(p,1.1));
const actor={x:100,y:300,s:1,t:0,pose:POSES.stand,facing:1,breathing:false,shadow:false};
const state={actor,phase:'test',support:'ground',floor:300,bounds:{x:0,y:0,width:300,height:320},paint(){}};
assert.equal(inspectInteraction(state).status,'PASS');
assert.ok(inspectInteraction({...state,grip:[999,999]}).issues.some(i=>i.code==='GRIP_MISSED'));
assert.throws(()=>gripActor(actor,[999,999]),/reachable/);
assert.ok(inspectInteraction({...state,crossing:true,open:.5}).issues.some(i=>i.code==='BLOCKED_PORTAL'));
assert.ok(inspectInteraction({...state,moving:true,open:0}).issues.some(i=>i.code==='UNSAFE_DEPARTURE'));
assert.ok(inspectInteraction({...state,support:'seat',seat:[0,0]}).issues.some(i=>i.code==='SEAT_MISSED'));
assert.ok(inspectInteraction({...state,support:'inside'}).issues.some(i=>i.code==='MISSING_INTERIOR_MASK'));
assert.throws(()=>compileInteraction({id:'bad',duration:1,fps:12,world:{x:-500,y:-500,width:2000,height:1500},floor:300,evaluate:t=>({...state,open:t})},{width:1920,height:1080}),/before actual handle/);
setStyle('dusk');
const ctx=new Proxy({globalAlpha:1},{get(o,k){if(k in o)return o[k];if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});return ()=>{};}});
let total=0;const scenes=[];
for(const v of [{width:1920,height:1080},{width:1080,height:1920}]){
 for(const [id,d] of Object.entries(INTERACTION_SHOTS)){
  const plan=interactionPlan(id,v);assert.equal(plan.sampleCount,d*24+1);
  let grips=0,seats=0,masks=0,moving=0;const phases={};
  for(let f=0;f<d*24;f++){
   const t=f/24,e=interactionSample(id,t,v).evidence;assert.equal(e.status,'PASS');
   phases[e.phase]=(phases[e.phase]??0)+1;
   if(e.gripError!==null)grips++;if(e.seatError!==null)seats++;if(e.masked)masks++;if(e.moving)moving++;
   assert.deepEqual(interactionSample(id,t,v).evidence,e);
   if(f%24===0||f===d*24-1){beginVisualQCFrame();beginVisualQCShot({id,camera:{version:2},layout:{version:1},interaction:{version:1}});assert.ok(layoutFrameIssues(getVisualQCFrame()).length);assert.equal(drawInteraction(ctx,plan,t).actorDraws,1);assert.deepEqual(layoutFrameIssues(getVisualQCFrame()),[]);}
   total++;
  }
  scenes.push({id,viewport:v,frames:d*24,phases,grips,seats,masks,moving});
  if(id==='entry')assert.ok(grips&&masks);if(id==='seat')assert.ok(seats);if(id==='boarding')assert.ok(grips&&seats&&moving&&masks);
 }
}
assert.equal(total,864);
console.log(JSON.stringify({status:'PASS',preflight_frames:total,scenes},null,2));
