// Approved batch-002 performance: s009–s012 only. No narrator-driven mouth.
import { E, S, registerShot, alpha, rr, text, FONTS, lerp } from '/engine/core.js';
import { createCameraPlan, cameraView } from '/engine/cinematic-stage.js';
import { compileFaceTrack, sampleFace } from '/engine/facial-acting.js';
import { drawHero, HERO_POSES } from '../../cast.js';
import { WORLD, drawHome, drawStation } from '../../shared/world.js';
import { drawPhoneInsert } from '../../shared/phone.js';
import { drawProgressiveCaptions } from '../../shared/captions.js';
import { STATION_ACTOR, HOME_ACTOR, HOME_PHONE_POSE, shotDuration, phase,
  DATE_APPROACH_VIEW, DATE_SETUP_VIEW, createDatePlan, drawDateComposition,
  softStation, smallReadPhone, stationShoulder, drawDetailsTap, DETAILS_OPEN_AT } from './continuity.js';

const safe={left:.075,right:.075,top:.07,bottom:.23};
const homeEnd={x:568,y:770,height:1120};
const homePlan=createCameraPlan({world:WORLD,duration:shotDuration('s009'),mode:'dolly',
  from:{x:570,y:778,height:1160},to:homeEnd,
  targets:[{id:'skeptical-home-face-and-held-phone',box:{x:388,y:478,width:362,height:450}}],
  safeArea:safe,composition:{x:.5,y:.45}});
const skeptical=compileFaceTrack([
  {at:0,gazeX:.45,gazeY:.25,eye:.98,liftL:0,liftR:.15,weightL:.25,weightR:.45,smile:.02,open:0},
  {at:.47,gazeX:.64,gazeY:.20,eye:.85,liftR:.85,weightR:.85,weightL:.18,smile:.32},
  {at:1.20,gazeX:.55,gazeY:.26,eye:.90,liftR:.70,weightR:.75,smile:.26},
  {at:1.69,gazeX:.55,gazeY:.26,eye:.90,liftR:.70,weightR:.75,smile:.24},
]);
function earlier(g) {
  rr(g,84,156,181,56,12);g.fillStyle=alpha(S().ink,.65);g.fill();
  text(g,'EARLIER',174,184,{font:FONTS.ui,weight:800,size:27,color:S().ui.cream,spacing:2});
}

registerShot('s009',{draw(g,t,info){
  const tilt=phase(t,.10,.68)*1.9;
  const pose={...HOME_PHONE_POSE,head:[8+tilt,-204+tilt*.35]};
  cameraView(g,{plan:homePlan,t},w=>{
    drawHome(w,info.globalT,{pass:'back'});
    const actor=drawHero(w,{...HOME_ACTOR,t:info.globalT,pose,
      expression:'smirk',faceActing:sampleFace(skeptical,t,{headPixels:177}),breathing:.18});
    smallReadPhone(w,actor.leftHand);
    drawHome(w,info.globalT,{pass:'front'});
  });
  earlier(g);drawProgressiveCaptions(g,info);
}});

// An authored face match bridges the warm memory to the SAME settled wreck.
// The scale ratio preserves the head size; the pullback then reveals its proof.
const scaleRatio=STATION_ACTOR.s/HOME_ACTOR.s;
const homeHead={x:HOME_ACTOR.x+8*HOME_ACTOR.s,y:HOME_ACTOR.y-204*HOME_ACTOR.s};
const stationHead={x:STATION_ACTOR.x+8*STATION_ACTOR.s,y:STATION_ACTOR.y-204*STATION_ACTOR.s};
const stationFrom={x:stationHead.x+(homeEnd.x-homeHead.x)*scaleRatio,
  y:stationHead.y+(homeEnd.y-homeHead.y)*scaleRatio,height:homeEnd.height*scaleRatio};
const proofPlan=createCameraPlan({world:WORLD,duration:shotDuration('s010'),mode:'reveal',
  from:stationFrom,to:{x:540,y:960,height:1920},
  targets:[{id:'present-face-and-phone',box:{x:342,y:458,width:305,height:385}}],
  safeArea:safe,composition:{x:.5,y:.45}});
registerShot('s010',{draw(g,t,info){
  const returnLook=phase(t,.25,1.35);
  cameraView(g,{plan:proofPlan,t},w=>{
    drawStation(w,info.globalT,{pass:'back',wreck:true});
    const actor=drawHero(w,{...STATION_ACTOR,t:info.globalT,pose:HERO_POSES.phone,
      expression:'worried',look:[lerp(.48,1.0,returnLook),lerp(.3,-.12,returnLook)],breathing:.18});
    smallReadPhone(w,actor.leftHand);
    drawStation(w,info.globalT,{pass:'front',wreck:true});
  });
  drawProgressiveCaptions(g,info);
}});

// One over-shoulder hand action opens the original message's information view.
// The finger first contacts the empty lower-right padding of its existing bubble.
const noticePlan=createCameraPlan({world:WORLD,duration:shotDuration('s011'),mode:'dolly',
  from:{x:540,y:960,height:1920},to:DATE_APPROACH_VIEW,
  targets:[{id:'original-message-and-information-tap',box:{x:245,y:340,width:585,height:760}}],
  safeArea:safe,composition:{x:.5,y:.45}});
registerShot('s011',{draw(g,t,info){
  cameraView(g,{plan:noticePlan,t},w=>{
    softStation(w,info.globalT);
    stationShoulder(w,info.globalT);
    drawPhoneInsert(w,{mode:info.globalT>=DETAILS_OPEN_AT?'details':'warning',globalT:info.globalT});
    drawDetailsTap(w,info.globalT);
  });
  drawProgressiveCaptions(g,info);
}});

const setupPlan=createDatePlan('s012',{from:DATE_APPROACH_VIEW,to:DATE_SETUP_VIEW});
registerShot('s012',{draw(g,t,info){
  cameraView(g,{plan:setupPlan,t},w=>drawDateComposition(w,info.globalT));
  drawProgressiveCaptions(g,info);
}});

export const BATCH02_PERFORMANCE_PLANS=Object.freeze({s009:homePlan,s010:proofPlan,s011:noticePlan,s012:setupPlan});
