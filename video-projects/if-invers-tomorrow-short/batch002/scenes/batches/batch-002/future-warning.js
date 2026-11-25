// Production batch 002 — s013–s016. The first impossible date and second warning.
// All shot-local motion leaves the owner-approved shared identity untouched.
import { E, S, registerShot, alpha, clamp, ease, lerp, seg } from '/engine/core.js';
import { createCameraPlan, cameraView } from '/engine/cinematic-stage.js';
import { drawHero, drawHeroFace, HERO_POSES } from '../../cast.js';
import { WORLD, GROUND, drawStation, palette } from '../../shared/world.js';
import { drawPhoneInsert } from '../../shared/phone.js';
import { drawProgressiveCaptions } from '../../shared/captions.js';
import {
  DATE_SETUP_VIEW, DATE_REVEAL_VIEW, createDatePlan, drawDateComposition,
  softStation, smallDetailsPhone, smallReadPhone,
} from './continuity.js';

export const BATCH02_WARNING_CUES = Object.freeze({
  tomorrow:37.03, secondBuzz:39.71, conversationTap:40.50,
  survived:41.07, butNow:42.51, callWarning:43.85,
});

const PHONE_BOX=Object.freeze({x:207,y:255,width:669,height:1140});
const STATION_HERO=Object.freeze({x:418,y:GROUND,s:3.72});
const blend=(t,a,b)=>ease.inOut(clamp((t-a)/(b-a)));
const range=id=>{
  const shot=E.shots.find(s=>s.id===id);
  if(!shot)throw new Error('Missing approved batch shot '+id);
  return shot.end-shot.start;
};

// The view begins at the exact s012 endpoint. Only a small framing adjustment
// continues into this shot; the unchanged phone UI first reveals TOMORROW at
//37.03. It is a fixed data field, never a changing date or a corruption effect.
const tomorrowPlan=createDatePlan('s013',{
  mode:'reveal',from:DATE_SETUP_VIEW,to:DATE_REVEAL_VIEW,duration:.65,
});
registerShot('s013',{draw(g,t,info){
  cameraView(g,{plan:tomorrowPlan,t},w=>drawDateComposition(w,info.globalT));
  drawProgressiveCaptions(g,info);
}});

function makePlan(id,{mode='locked',from={x:540,y:960,height:1920},to,
  target=PHONE_BOX,bottom=.23}={}) {
  return createCameraPlan({world:WORLD,duration:range(id),mode,from,...(to?{to}:{}),
    height:from.height,targets:[{id:id+'-visible-focus',box:target}],
    safeArea:{left:.075,right:.075,top:.07,bottom},
    composition:{x:.5,y:.45},fit:true});
}

// The handset rotates about the same left wrist and that wrist shares the tiny
// translation. Both begin and end at rest, so no prop can drift off its hand.
export function phoneBuzz(globalT) {
  const q=(globalT-BATCH02_WARNING_CUES.secondBuzz)/.38;
  if(q<=0||q>=1)return {x:0,y:0,angle:0};
  const envelope=Math.sin(q*Math.PI);
  return {x:1.2*Math.sin(q*Math.PI*6)*envelope,
    y:.65*Math.sin(q*Math.PI*4)*envelope,
    angle:.013*Math.sin(q*Math.PI*6)*envelope};
}

export function warningReactionPose(localT,globalT) {
  const buzz=phoneBuzz(globalT);
  // Reach after the bounded vibration; one contact, then a small withdrawal.
  const reach=blend(localT,1.62,1.91)*(1-.32*blend(localT,2.02,2.30));
  const startle=blend(globalT,39.71,39.91)*(1-blend(globalT,40.12,40.37));
  return {buzz,reach,pose:{...HERO_POSES.phone,
    head:[8+startle*.7,-204-startle*.7],
    hB:[45+buzz.x/STATION_HERO.s,-158+buzz.y/STATION_HERO.s],
    eB:[20+buzz.x/(STATION_HERO.s*3),-138+buzz.y/(STATION_HERO.s*3)],
    eF:[lerp(13,42,reach),lerp(-135,-143,reach)],
    hF:[lerp(18,47,reach),lerp(-103,-175,reach)],
  }};
}

function miniScreenPoint(hand,tilt,x=0,y=-38) {
  const sx=x*2.5,sy=y*2.5,c=Math.cos(tilt),s=Math.sin(tilt);
  return {x:hand.x+sx*c-sy*s,y:hand.y+sx*s+sy*c};
}

function drawRightIndex(g,actor,tilt,reach) {
  if(reach<=.01)return;
  const wrist=actor.rightHand,target=miniScreenPoint(actor.leftHand,tilt);
  const dx=target.x-wrist.x,dy=target.y-wrist.y,dist=Math.hypot(dx,dy);
  if(dist<.001)return;
  // Fixed-length finger follows the moving arm rather than stretching to the UI.
  const length=Math.min(dist,34.6)*ease.out(clamp(reach/.22));
  const tip={x:wrist.x+dx/dist*length,y:wrist.y+dy/dist*length};
  seg(g,[[wrist.x,wrist.y],[tip.x,tip.y]],13,S().ink);
  seg(g,[[wrist.x-2,wrist.y-1],[tip.x-2,tip.y-1]],1.8,alpha(palette('station').rim,.57));
}

const buzzPlan=makePlan('s014',{
  mode:'dolly',from:{x:511,y:675,height:900},to:{x:514,y:670,height:880},
  target:{x:325,y:445,width:335,height:430},bottom:.23,
});
registerShot('s014',{draw(g,t,info){
  const {buzz,reach,pose}=warningReactionPose(t,info.globalT),tilt=-.07+buzz.angle;
  cameraView(g,{plan:buzzPlan,t},w=>{
    drawStation(w,info.globalT,{pass:'back',wreck:true});
    const actor=drawHero(w,{...STATION_HERO,t:info.globalT,pose,expression:'worried',
      look:[.25,.38],light:'station',breathing:false,blink:false});
    // The miniature phone keeps the same two-field information view until the
    // right index reaches its notification. No quoted new text appears here.
    if(info.globalT<BATCH02_WARNING_CUES.conversationTap)
      smallDetailsPhone(w,actor.leftHand,{tilt,notification:info.globalT>=39.71});
    else smallReadPhone(w,actor.leftHand,{tilt,notification:false});
    drawRightIndex(w,actor,tilt,reach);
    drawStation(w,info.globalT,{pass:'front',wreck:true});
  });
  drawProgressiveCaptions(g,info);
}});

function reflectedConcern(g,globalT) {
  const fix=blend(globalT,42.34,42.92);
  g.save();g.beginPath();g.rect(754,417,65,125);g.clip();g.globalAlpha=.045;
  drawHeroFace(g,{x:777,y:482,r:75,t:globalT,expression:'worried',light:'station',
    look:[lerp(.42,.06,fix),lerp(.20,.08,fix)],tilt:0,blink:false});
  g.restore();
}

// One held reading composition spans both new bubbles. The original message
// remains conversation history outside this latest-message view. No typing,
// live-connection icon, caller card, sister identity or answer state is added.
const survivedPlan=makePlan('s015');
const warningPlan=makePlan('s016');
function drawSecondMessage(g,t,info,plan) {
  cameraView(g,{plan,t},w=>{
    softStation(w,info.globalT);
    drawPhoneInsert(w,{mode:'second',globalT:info.globalT});
    reflectedConcern(w,info.globalT);
  });
  drawProgressiveCaptions(g,info);
}
registerShot('s015',{draw(g,t,info){drawSecondMessage(g,t,info,survivedPlan);}});
registerShot('s016',{draw(g,t,info){drawSecondMessage(g,t,info,warningPlan);}});

export const BATCH02_FUTURE_CAMERA_PLANS=Object.freeze({
  s013:tomorrowPlan,s014:buzzPlan,s015:survivedPlan,s016:warningPlan,
});
