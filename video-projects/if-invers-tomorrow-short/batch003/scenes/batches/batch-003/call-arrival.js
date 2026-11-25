// Production batch003 — the held reaction and the sister's incoming call.
import { registerShot } from '/engine/core.js';
import { createCameraPlan, cameraView } from '/engine/cinematic-stage.js';
import { WORLD } from '../../shared/world.js';
import { drawProgressiveCaptions } from '../../shared/captions.js';
import {
  shotDuration, createCallReadingPlan, drawCallReadingComposition,
  drawHeldReaction,
} from './continuity.js';

// After the warning insert, hold eyes and phone together. A quiet still pose
// makes the arrival feel consequential; the caller is not revealed here.
const waitingPlan=createCameraPlan({world:WORLD,duration:shotDuration('s017'),
  mode:'locked',from:{x:511,y:675,height:900},height:900,
  targets:[{id:'s017-eyes-and-held-phone',box:{x:325,y:445,width:335,height:430}}],
  safeArea:{left:.075,right:.075,top:.07,bottom:.23},
  composition:{x:.5,y:.45},fit:true});

registerShot('s017',{draw(g,t,info){
  cameraView(g,{plan:waitingPlan,t},w=>drawHeldReaction(w,info.globalT));
  drawProgressiveCaptions(g,info);
}});

// Enter the existing message view before the cue, then let the unchanged
// shared phone draw the lower call card at48.21. No premature label or timer.
const callPlan=createCallReadingPlan('s018');
registerShot('s018',{draw(g,t,info){
  cameraView(g,{plan:callPlan,t},w=>drawCallReadingComposition(w,info.globalT,{cacheBackground:true}));
  drawProgressiveCaptions(g,info);
}});

export const BATCH03_ARRIVAL_CAMERA_PLANS=Object.freeze({
  s017:waitingPlan,s018:callPlan,
});
