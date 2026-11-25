// Batch-003 continuity only. Approved shared art and earlier shots stay intact.
import { E, S, alpha, circle, mood, rr, seg, shade } from '/engine/core.js';
import { createCameraPlan } from '/engine/cinematic-stage.js';
import { drawHero, HERO_POSES } from '../../cast.js';
import { WORLD, drawStation } from '../../shared/world.js';
import { drawPhoneInsert, drawSmallPhone } from '../../shared/phone.js';
import { STATION_ACTOR, softStation } from '../batch-002/continuity.js';

export { STATION_ACTOR };
export const SISTER_CALL_AT=48.21;
export const CALL_READING_VIEW=Object.freeze({x:540,y:960,height:1920});
export const CALL_READING_BOX=Object.freeze({x:207,y:255,width:669,height:1140});
export const HELD_PHONE_POSE=Object.freeze({...HERO_POSES.phone,
  head:[8,-204],eF:[13,-135],hF:[18,-103]});

export function shotDuration(id) {
  const shot=E.shots.find(s=>s.id===id);
  if(!shot)throw new Error('Missing approved batch-003 shot '+id);
  return shot.end-shot.start;
}

// The same readable phone pose continues from the second warning. The lower
// call card fits under that warning, with captions reserved below the handset.
export function createCallReadingPlan(id,{mode='locked',from=CALL_READING_VIEW,
  to,duration=shotDuration(id)}={}) {
  return createCameraPlan({world:WORLD,duration,mode,from,...(to?{to}:{}),
    height:from.height,
    targets:[{id:id+'-warning-caller-and-controls',box:CALL_READING_BOX}],
    safeArea:{left:.075,right:.075,top:.07,bottom:.23},
    composition:{x:.5,y:.45},fit:true});
}

export function drawCallReadingComposition(g,globalT,{withFinger=false}={}) {
  softStation(g,globalT);
  // The approved shared drawing gates SISTER and both controls at48.21. Its
  // finger starts at52.25 and stops with a gap; it has no answered state.
  drawPhoneInsert(g,{mode:'call',globalT,withFinger});
}

function tinyCard(g,x,y,width,height,color) {
  rr(g,x,y,width,height,1.5);g.fillStyle=color;g.fill();
}

// A scale-appropriate view of the same conversation, never a new interface or
// an early caller disclosure. Legible wording belongs in the large inserts.
export function smallConversationPhone(g,hand,globalT,{tilt=-.07,scale=2.5}={}) {
  drawSmallPhone(g,hand,{scale,tilt,notification:false});
  g.save();g.translate(hand.x,hand.y);g.rotate(tilt);g.scale(scale,scale);
  const bubble=shade(mood('interiorCool').dark,.105);
  tinyCard(g,-10,-46,20,8,bubble);
  tinyCard(g,-10,-35,20,14,bubble);
  g.fillStyle=alpha(S().ui.cream,.86);
  g.fillRect(-7,-43,14,1.6);
  g.fillRect(-7,-31,14,1.6);g.fillRect(-7,-27,10,1.6);
  if(globalT>=SISTER_CALL_AT) {
    tinyCard(g,-10,-18,20,13,bubble);
    g.fillStyle=alpha(S().ui.cream,.86);g.fillRect(-5,-15,10,1.4);
    circle(g,-5,-8,2.25,'#df786d');circle(g,5,-8,2.25,'#42bf8d');
  }
  // Restore the same native front thumb over the mini UI, so the drawn screen
  // can never paint over its supporting hand at the right bezel.
  seg(g,[[12,-4],[14,-17]],6,S().ink);
  g.restore();
}

export function drawHeldReaction(g,globalT,{pose=HELD_PHONE_POSE,
  look=[.25,.35],phoneTilt=-.07,softBackground=false,faceActing}={}) {
  if(softBackground)softStation(g,globalT,{dim:.13});
  else drawStation(g,globalT,{pass:'back',wreck:true,atmosphere:false});
  const actor=drawHero(g,{...STATION_ACTOR,t:globalT,pose,expression:'worried',
    look,faceActing,breathing:false,blink:false});
  smallConversationPhone(g,actor.leftHand,globalT,{tilt:phoneTilt});
  if(!softBackground)drawStation(g,globalT,{pass:'front',wreck:true,atmosphere:false});
  return actor;
}
