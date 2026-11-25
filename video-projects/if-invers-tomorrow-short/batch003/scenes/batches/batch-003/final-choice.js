// Production batch 003 — s019–s021. The choice remains unresolved.
// The same approved cast, phone, caller controls and original narration persist.
import { E, registerShot, clamp, ease } from '/engine/core.js';
import { createCameraPlan, cameraView } from '/engine/cinematic-stage.js';
import { WORLD } from '../../shared/world.js';
import { drawProgressiveCaptions } from '../../shared/captions.js';
import {
  CALL_READING_VIEW, HELD_PHONE_POSE,
  createCallReadingPlan, drawCallReadingComposition, drawHeldReaction,
} from './continuity.js';

function shotDuration(id) {
  const shot=E.shots.find(item=>item.id===id);
  if(!shot)throw new Error('Missing approved final-choice shot '+id);
  return shot.end-shot.start;
}

// The closer crop keeps the actual head and held handset together. There is no
// camera move to compete with the stare, and no narrator-driven mouth motion.
const starePlan=createCameraPlan({
  world:WORLD,duration:shotDuration('s019'),mode:'locked',
  from:{x:499,y:650,height:740},
  targets:[{id:'hesitating-face-and-held-call',box:{x:330,y:448,width:317,height:324}}],
  safeArea:{left:.075,right:.075,top:.07,bottom:.23},
  composition:{x:.5,y:.45},fit:true,
});

function hesitationPose(t) {
  const settle=ease.inOut(clamp(t/.78));
  // Only the upper body settles; both wrists retain their approved positions.
  // The left wrist continues to be the single phone attachment point.
  return {...HELD_PHONE_POSE,
    head:[8,-204+.52*settle],
    sh:[2,-172+.18*settle],
  };
}

registerShot('s019',{draw(g,t,info){
  cameraView(g,{plan:starePlan,t},w=>{
    drawHeldReaction(w,info.globalT,{pose:hesitationPose(t),look:[.25,.35],
      softBackground:true,cacheBackground:true});
  });
  drawProgressiveCaptions(g,info);
}});

// Reuse the shared screen and right-hand animation. Its motion starts at 52.25,
// settles before the question and leaves a visible gap to the green control.
// This module never draws a pressed button, an answered state or a call timer.
const answerPlan=createCallReadingPlan('s020');
export const FINAL_CHOICE_END_VIEW=Object.freeze({x:540,y:980,height:1960});
const endingPlan=createCallReadingPlan('s021',{
  mode:'dolly',from:CALL_READING_VIEW,to:FINAL_CHOICE_END_VIEW,
});

// Keep the approved progressive words and lower caption band while reserving
// the lower-right hand's approach path. The shared caption source is unchanged.
export const CHOICE_CAPTION_LAYOUT=Object.freeze({scale:.85,centerX:480,anchorY:1590});
function drawChoiceCaptions(g,info) {
  const {scale,centerX,anchorY}=CHOICE_CAPTION_LAYOUT;
  g.save();
  g.translate(centerX,anchorY);g.scale(scale,scale);
  g.translate(-E.W/2,-anchorY);
  drawProgressiveCaptions(g,info);
  g.restore();
}

function drawUnresolvedCall(g,t,info,plan) {
  cameraView(g,{plan,t},w=>{
    drawCallReadingComposition(w,info.globalT,{withFinger:true,
      cacheBackground:info.shot.id==='s020'});
  });
  drawChoiceCaptions(g,info);
}

registerShot('s020',{draw(g,t,info){drawUnresolvedCall(g,t,info,answerPlan);}});
registerShot('s021',{draw(g,t,info){drawUnresolvedCall(g,t,info,endingPlan);}});

// Read-only inspection exports; they never add diagnostics to the picture.
export const BATCH03_CHOICE_CAMERA_PLANS=Object.freeze({
  s019:starePlan,s020:answerPlan,s021:endingPlan,
});
