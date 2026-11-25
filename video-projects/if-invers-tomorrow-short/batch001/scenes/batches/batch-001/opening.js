// Production batch-001: actual motion for approved shots s001–s004 only.
// Approved shared cast, sets and phone remain unchanged. No narrator lip sync.
import { E, S, registerShot, clamp, prog, ease, mixVal, alpha, text, rr, FONTS, glow } from '/engine/core.js';
import { createCameraPlan, cameraView } from '/engine/cinematic-stage.js';
import { drawHero, heroGeometry, HERO_POSES } from '../../cast.js';
import { WORLD, GROUND, drawStation, drawHome, palette } from '../../shared/world.js';
import { drawSmallPhone, drawTicket } from '../../shared/phone.js';
import { drawProgressiveCaptions } from '../../shared/captions.js';
import { drawMovingStation, derailPose } from './train-motion.js';

const duration=id=>{
  const shot=E.shots.find(s=>s.id===id);
  if(!shot)throw new Error('Missing approved opening shot '+id);
  return shot.end-shot.start;
};
const blend=(a,b,t,aTime,bTime)=>mixVal(a,b,ease.inOut(prog(t,aTime,bTime)));
const safe={left:.075,right:.075,top:.07,bottom:.23};
const stationHero={x:418,y:GROUND,s:3.72,facing:1,light:'station'};
const homeHero={x:465,y:GROUND,s:3.6,facing:1,light:'home'};
const HOME_REACH={...HERO_POSES.phone,eF:[42,-139],hF:[67,-127]};

// The moving cab is a real region of the moving train, not a fabricated
// camera-only target. A brief physical settle creates one restrained impact jolt.
const crashKeys=Array.from({length:19},(_,i)=>{
  const t=duration('s001')*i/18,C=derailPose(t);
  return {t,x:C.x+505,y:C.y-190,width:340,height:400};
});
const crashPlan=createCameraPlan({world:WORLD,duration:duration('s001'),mode:'follow',height:1600,
  targets:[{id:'derailing-cab',keyframes:crashKeys}],safeArea:safe,
  composition:{x:.5,y:.43},smoothing:.055,lookAhead:.035});

const stationPlan=createCameraPlan({world:WORLD,duration:duration('s002'),mode:'dolly',
  from:{x:540,y:960,height:1920},to:{x:505,y:900,height:1700},
  targets:[{id:'safe-hero-and-unused-ticket',box:{x:285,y:418,width:465,height:936}}],
  safeArea:safe,composition:{x:.46,y:.45}});

// The next shot deliberately moves attention from the complete figure to the
// face, hands and phone. Feet need not remain in the close composition.
const phoneEnd={x:550,y:780,height:1450};
const recallPlan=createCameraPlan({world:WORLD,duration:duration('s003'),mode:'dolly',
  from:{x:505,y:900,height:1700},to:phoneEnd,
  targets:[{id:'face-and-held-phone',box:{x:285,y:418,width:430,height:590}}],
  safeArea:safe,composition:{x:.49,y:.44}});

// Match the same visible phone's position AND its scale across the memory cut.
// Both endpoints use the real shared wrist geometry, including its breathing.
const joinTime=9.92;
const stationJoin=heroGeometry({...stationHero,t:joinTime,pose:HERO_POSES.phone});
const homeJoin=heroGeometry({...homeHero,t:joinTime,pose:HOME_REACH});
const homeFrom={x:phoneEnd.x+homeJoin.leftHand.x-stationJoin.leftHand.x,
  y:phoneEnd.y+homeJoin.leftHand.y-stationJoin.leftHand.y,height:phoneEnd.height};
const homePlan=createCameraPlan({world:WORLD,duration:duration('s004'),mode:'reveal',
  from:homeFrom,to:{x:540,y:960,height:1920},
  targets:[{id:'home-face-phone-and-handle',box:{x:335,y:449,width:440,height:510}}],
  safeArea:safe,composition:{x:.5,y:.44}});

// Exposed for read-only director geometry checks; never painted in the picture.
export const OPENING_CAMERA_PLANS={s001:crashPlan,s002:stationPlan,s003:recallPlan,s004:homePlan};
export const OPENING_MATCH={stationJoin,homeJoin,phoneEnd,homeFrom,phoneScale:2.5,phoneTilt:-.07};

registerShot('s001',{draw(g,t,info){
  cameraView(g,{plan:crashPlan,t},w=>drawMovingStation(w,t,{pass:'all',wreck:true}));
  drawProgressiveCaptions(g,info);
}});

registerShot('s002',{draw(g,t,info){
  const gaze=ease.inOut(prog(t,.55,2.0));
  cameraView(g,{plan:stationPlan,t},w=>{
    drawStation(w,info.globalT,{pass:'back'});
    const actor=drawHero(w,{...stationHero,t:info.globalT,pose:HERO_POSES.ticket,
      expression:'shocked',look:[1.05-gaze*.45,-.18+gaze*.76]});
    drawTicket(w,actor.rightHand,{scale:3.05,tilt:.16});
    drawStation(w,info.globalT,{pass:'front'});
  });
  drawProgressiveCaptions(g,info);
}});

const POCKET_POSE={...HERO_POSES.ticket,head:[5,-207],
  eF:[26,-137],hF:[3,-112],eB:[-17,-136],hB:[0,-99]};
function recallPose(t){
  const pocket=blend(HERO_POSES.ticket,POCKET_POSE,t,.04,1.20);
  return blend(pocket,HERO_POSES.phone,t,1.15,2.36);
}
function atWrist(g,hand,xScale,draw){
  g.save();g.translate(hand.x,hand.y);g.scale(xScale,1);draw(g,{x:0,y:0});g.restore();
}

registerShot('s003',{draw(g,t,info){
  const pose=recallPose(t),lift=ease.inOut(prog(t,1.15,2.36));
  const actorOptions={...stationHero,t:info.globalT,pose,expression:'worried',
    look:[.65,.18+lift*.32]};
  const geometry=heroGeometry(actorOptions);
  cameraView(g,{plan:recallPlan,t},w=>{
    drawStation(w,info.globalT,{pass:'back'});
    // The ticket rolls nearly edge-on as the wrist returns to the waist.
    // Draw it behind the shared torso: it disappears by real occlusion, not a fade.
    if(t<1.28){
      const edge=1-.92*ease.inOut(prog(t,.25,1.12));
      atWrist(w,geometry.rightHand,edge,(p,h)=>drawTicket(p,h,{scale:3.05,tilt:.16*(1-ease.inOut(prog(t,.2,1.1)))}));
    }
    // The already-received message is brought out from the left-side grip.
    // There is no present-day incoming buzz, expanding ring or fresh notification.
    const phoneFace=.10+.90*lift;
    atWrist(w,geometry.leftHand,phoneFace,(p,h)=>drawSmallPhone(p,h,{scale:2.5,tilt:-.07,notification:true}));
    if(info.globalT>=8.15){
      const M=palette('station');
      glow(w,geometry.leftHand.x,geometry.leftHand.y-76,142,M.key,.035*ease.out(prog(info.globalT,8.15,8.5)));
    }
    drawHero(w,actorOptions);
    drawStation(w,info.globalT,{pass:'front'});
  });
  drawProgressiveCaptions(g,info);
}});

function earlier(g){
  rr(g,84,156,181,56,12);g.fillStyle=alpha(S().ink,.65);g.fill();
  text(g,'EARLIER',174,184,{font:FONTS.ui,weight:800,size:27,color:S().ui.cream,spacing:2});
}
const HOME_APPROACH={...HERO_POSES.phone,eF:[36,-136],hF:[57,-123]};
registerShot('s004',{draw(g,t,info){
  const pose=blend(HOME_APPROACH,HOME_REACH,t,0,.33);
  const arrival=info.globalT-10.25;
  const vibration=arrival>=0&&arrival<.32 ? Math.sin(arrival*65)*.009*(1-arrival/.32) : 0;
  cameraView(g,{plan:homePlan,t},w=>{
    drawHome(w,info.globalT,{pass:'back'});
    const actor=drawHero(w,{...homeHero,t:info.globalT,pose,
      expression:arrival<0?'thinking':'confused',look:[.48,.2]});
    drawSmallPhone(w,actor.leftHand,{scale:2.5,tilt:-.07+vibration,notification:arrival>=0});
    if(arrival>=0&&arrival<.55){
      const M=palette('home');
      glow(w,actor.leftHand.x,actor.leftHand.y-85,112,M.key,.065*(1-arrival/.55));
    }
    drawHome(w,info.globalT,{pass:'front'});
  });
  earlier(g);drawProgressiveCaptions(g,info);
}});
