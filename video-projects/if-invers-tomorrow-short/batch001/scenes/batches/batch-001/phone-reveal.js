// Production batch 001 — s005–s008. Approved shared art stays byte-identical.
// These are deterministic world-space compositions; captions stay screen-space.
import { E, S, registerShot, alpha, clamp, ease, lerp, rr, mood, shade } from '/engine/core.js';
import { createCameraPlan, cameraView } from '/engine/cinematic-stage.js';
import { drawHero, drawHeroFace, HERO_POSES } from '../../cast.js';
import { WORLD, GROUND, drawHome } from '../../shared/world.js';
import { drawPhoneInsert, drawSmallPhone } from '../../shared/phone.js';
import { drawProgressiveCaptions } from '../../shared/captions.js';

export const BATCH01_PHONE_CUES = Object.freeze({
  firstWarning:12.85, noExplanation:15.49,
  terrifyingDetail:19.93, senderIdentity:24.01,
});

const PHONE_BOX=Object.freeze({x:207,y:255,width:669,height:1140});
const HOME_POSE=Object.freeze({...HERO_POSES.phone,eF:[42,-139],hF:[67,-127]});
const blend=(t,from,to)=>ease.inOut(clamp((t-from)/(to-from)));
const range=id=>{
  const shot=E.shots.find(s=>s.id===id);
  if(!shot)throw new Error('Missing approved batch shot '+id);
  return shot.end-shot.start;
};
function makePlan(id,{mode='locked',from={x:540,y:960,height:1920},to,
  target=PHONE_BOX,duration=range(id),bottom=.23}={}) {
  return createCameraPlan({world:WORLD,duration,mode,from,...(to?{to}:{}),
    height:from.height,targets:[{id:id+'-visible-focus',box:target}],
    safeArea:{left:.075,right:.075,top:.07,bottom},
    composition:{x:.5,y:.45},fit:true});
}

function softHome(g,t,{dim=.30}={}) {
  g.save();g.filter='blur(11px)';
  drawHome(g,t,{pass:'all',atmosphere:false});g.restore();
  g.fillStyle=alpha(S().ink,dim);g.fillRect(WORLD.x,WORLD.y,WORLD.width,WORLD.height);
}

function smallReadPhone(g,hand) {
  drawSmallPhone(g,hand,{scale:2.5,tilt:-.07,notification:false});
  // Same handset after the read insert: retain its open-message state instead
  // of returning to an unread-envelope icon. These are tiny text strokes only.
  g.save();g.translate(hand.x,hand.y);g.rotate(-.07);g.scale(2.5,2.5);
  rr(g,-11,-46,22,18,2);g.fillStyle=shade(mood('interiorCool').dark,.105);g.fill();
  g.fillStyle=alpha(S().ui.cream,.92);g.fillRect(-8,-41,16,2);g.fillRect(-8,-36,12,2);
  g.restore();
}

// Deliberately locked for reading. The original warning appears only when the
// shared phone's 12.85 cue is reached; no sender/date is available in this shot.
const warningPlan=makePlan('s005');
registerShot('s005',{draw(g,t,info){
  cameraView(g,{plan:warningPlan,t},w=>{
    softHome(w,info.globalT);
    drawPhoneInsert(w,{mode:'warning',globalT:info.globalT});
    // Empty thread under the sole warning remains visible for “No explanation.”
    // The hand, bezel and text stay stable while the viewer reads both lines.
  });
  drawProgressiveCaptions(g,info);
}});

// Match s004's persistent hero/door/phone positions, then frame the reaction.
// The feet are intentionally outside this close reaction crop, not relocated.
const reactionPlan=makePlan('s006',{
  mode:'dolly',from:{x:570,y:778,height:1060},to:{x:568,y:762,height:1000},
  target:{x:386,y:473,width:397,height:442},bottom:.24,
});
registerShot('s006',{draw(g,t,info){
  const lookDoor=blend(t,.55,1.12)*(1-blend(t,1.62,2.17));
  const pose={...HOME_POSE,
    head:[8+3.2*lookDoor,-204-1.2*lookDoor],
    // A small lift is shared by the visible wrist and attached phone.
    hB:[45,-158-.7*Math.sin(t*Math.PI/range('s006'))],
  };
  cameraView(g,{plan:reactionPlan,t},w=>{
    drawHome(w,info.globalT,{pass:'back'});
    const actor=drawHero(w,{x:465,y:GROUND,s:3.6,t:info.globalT,
      pose,expression:'confused',look:[lerp(.25,.95,lookDoor),lerp(.65,-.12,lookDoor)],
      light:'home',breathing:.18});
    smallReadPhone(w,actor.leftHand);
    drawHome(w,info.globalT,{pass:'front'});
  });
  drawProgressiveCaptions(g,info);
}});

// The same white head and scarf form a softly cropped near shoulder. Its facial
// features fall beyond the left edge: this is one protagonist, viewed over-shoulder.
function nearShoulder(g,globalT) {
  g.save();g.filter='blur(3px)';
  drawHeroFace(g,{x:-108,y:659,r:218,t:globalT,expression:'worried',
    light:'home',look:[.3,.5],tilt:-.025,blink:false});
  g.restore();
}

const detailPlan=makePlan('s007',{
  mode:'dolly',from:{x:540,y:972,height:1970},to:{x:540,y:960,height:1920},
  target:{x:207,y:255,width:669,height:1150},
});
registerShot('s007',{draw(g,t,info){
  const approach=blend(t,.05,1.75);
  const scale=lerp(.94,1,approach),lift=lerp(22,0,approach);
  cameraView(g,{plan:detailPlan,t},w=>{
    softHome(w,info.globalT);
    nearShoulder(w,info.globalT);
    // An object transform carries both phone and its supporting hand together.
    // It is not a second camera; the fixed set remains in the V2 world space.
    w.save();w.translate(540,1120+lift);w.scale(scale,scale);w.translate(-540,-1120);
    drawPhoneInsert(w,{mode:'warning',globalT:info.globalT});w.restore();
  });
  drawProgressiveCaptions(g,info);
}});

// The upward framing change settles before the spoken identity reveal. The
// shared UI's sender gate remains the authority: no own-number text before24.01.
const identityPlan=makePlan('s008',{
  mode:'reveal',duration:2.22,
  from:{x:540,y:960,height:1920},to:{x:540,y:920,height:1810},
});
function reflectedGaze(g,globalT) {
  const fix=blend(globalT,23.75,24.10);
  g.save();g.beginPath();g.rect(754,417,65,125);g.clip();g.globalAlpha=.045;
  drawHeroFace(g,{x:777,y:482,r:75,t:globalT,expression:'worried',
    look:[lerp(.55,.05,fix),lerp(.3,0,fix)],light:'home',tilt:0,blink:false});
  g.restore();
}
registerShot('s008',{draw(g,t,info){
  cameraView(g,{plan:identityPlan,t},w=>{
    softHome(w,info.globalT);
    drawPhoneInsert(w,{mode:'warning',globalT:info.globalT});
    reflectedGaze(w,info.globalT);
  });
  drawProgressiveCaptions(g,info);
}});
