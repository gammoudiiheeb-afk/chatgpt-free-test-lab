// Batch-002-only continuity. No registrations, no changes to approved shared art.
import { E, S, alpha, clamp, ease, lerp, rr, seg, mood, shade } from '/engine/core.js';
import { createCameraPlan } from '/engine/cinematic-stage.js';
import { drawHeroFace, HERO_POSES } from '../../cast.js';
import { WORLD, GROUND, drawStation } from '../../shared/world.js';
import { drawPhoneInsert, drawSmallPhone } from '../../shared/phone.js';

export const STATION_ACTOR=Object.freeze({x:418,y:GROUND,s:3.72,facing:1,light:'station'});
export const HOME_ACTOR=Object.freeze({x:465,y:GROUND,s:3.6,facing:1,light:'home'});
export const HOME_PHONE_POSE=Object.freeze({...HERO_POSES.phone,eF:[42,-139],hF:[67,-127]});
export const DATE_APPROACH_VIEW=Object.freeze({x:540,y:880,height:1780});
export const DATE_SETUP_VIEW=Object.freeze({x:540,y:910,height:1840});
export const DATE_REVEAL_VIEW=Object.freeze({x:540,y:946,height:1900});
export const DETAILS_OPEN_AT=31.82;
export const DETAILS_TAP_AT=31.70;

export function shotDuration(id) {
  const shot=E.shots.find(s=>s.id===id);
  if(!shot)throw new Error('Missing approved batch-002 shot '+id);
  return shot.end-shot.start;
}
export const phase=(t,start,end)=>ease.inOut(clamp((t-start)/(end-start)));

export function createDatePlan(id,{mode='dolly',from=DATE_APPROACH_VIEW,
  to=DATE_SETUP_VIEW,duration=shotDuration(id)}={}) {
  return createCameraPlan({world:WORLD,duration,mode,from,to,
    targets:[{id:id+'-message-details-reading-region',box:{x:267,y:420,width:552,height:650}}],
    safeArea:{left:.075,right:.075,top:.07,bottom:.23},
    composition:{x:.5,y:.45},fit:true});
}

export function softStation(g,globalT,{dim=.30}={}) {
  g.save();g.filter='blur(11px)';
  drawStation(g,globalT,{pass:'all',wreck:true,atmosphere:false});g.restore();
  g.fillStyle=alpha(S().ink,dim);g.fillRect(WORLD.x,WORLD.y,WORLD.width,WORLD.height);
}

export function drawDateComposition(g,globalT) {
  softStation(g,globalT);
  // The date fields stay fixed. The approved shared helper withholds TOMORROW
  // until37.03; there is no old value, opaque cover, date mutation or glitch.
  drawPhoneInsert(g,{mode:'details',globalT});
}

function miniState(g,hand,{tilt=-.07,notification=false,scale=2.5}={},kind) {
  drawSmallPhone(g,hand,{scale,tilt,notification});
  if(notification)return;
  g.save();g.translate(hand.x,hand.y);g.rotate(tilt);g.scale(scale,scale);
  const dark=shade(mood('interiorCool').dark,.105);
  if(kind==='details') {
    rr(g,-11,-47,22,12,2);g.fillStyle=dark;g.fill();
    rr(g,-11,-31,22,13,2);g.fillStyle=dark;g.fill();
    // Tiny fixed field marks signify the information view without premature text.
    g.fillStyle=alpha(S().ui.cream,.86);g.fillRect(-8,-43,10,1.6);g.fillRect(-8,-39,14,1.8);
    g.fillStyle=alpha(S().ui.cream,.54);g.fillRect(-8,-27,8,1.4);
  } else {
    rr(g,-11,-46,22,18,2);g.fillStyle=dark;g.fill();
    g.fillStyle=alpha(S().ui.cream,.92);g.fillRect(-8,-41,16,2);g.fillRect(-8,-36,12,2);
  }
  g.restore();
}
export function smallReadPhone(g,hand,options={}) {miniState(g,hand,options,'read');}
export function smallDetailsPhone(g,hand,options={}) {miniState(g,hand,options,'details');}

export function stationShoulder(g,globalT) {
  g.save();g.filter='blur(3px)';
  drawHeroFace(g,{x:-108,y:659,r:218,t:globalT,expression:'worried',
    light:'station',look:[.3,.5],tilt:-.025,blink:false});
  g.restore();
}

export function detailsFingerTip(globalT) {
  const arrive=phase(globalT,30.77,DETAILS_TAP_AT);
  const leave=phase(globalT,31.93,32.82);
  const amount=arrive*(1-leave);
  return {x:lerp(1190,748,amount),y:lerp(1830,786,amount)};
}

export function drawDetailsTap(g,globalT) {
  const tip=detailsFingerTip(globalT),bend={x:tip.x+96,y:tip.y+169};
  // Same black rounded index/knuckle recipe as the shared answer-hand. The
  // wrist and forearm are one continuous shape entering from the lower right.
  seg(g,[[1480,2140],[1300,1830],[bend.x+34,bend.y+127]],106,shade(S().ink,.055));
  seg(g,[[bend.x+22,bend.y+113],[bend.x,bend.y],[tip.x,tip.y]],46,S().ink);
  const rim=alpha(S().ui.cream,.22);
  seg(g,[[bend.x+3,bend.y+100],[bend.x-11,bend.y+4],[tip.x-10,tip.y+15]],3,rim);
  seg(g,[[bend.x+55,bend.y+80],[bend.x+75,bend.y+33]],28,S().ink);
}
