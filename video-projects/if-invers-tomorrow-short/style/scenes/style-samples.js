// STYLE REVIEW ONLY: eight authored representative still compositions.
// Remove this registration module before authoring batch-001. Shared cast, sets,
// phone and captions are retained; no other storyboard shots are registered here.
import { E, S, registerShot, alpha, text, rr, FONTS } from '/engine/core.js';
import { createCameraPlan, cameraView } from '/engine/cinematic-stage.js';
import { drawHero, drawHeroFace, HERO_POSES } from './cast.js';
import { WORLD, GROUND, drawStation, drawHome } from './shared/world.js';
import { drawPhoneInsert, drawSmallPhone, drawTicket } from './shared/phone.js';
import { drawProgressiveCaptions } from './shared/captions.js';

function planFor(id,target,{x=540,y=960,height=1920,bottom=.23}={}) {
  const shot=E.shots.find(s=>s.id===id);
  if(!shot)throw new Error('Style sample missing approved storyboard ID: '+id);
  return createCameraPlan({world:WORLD,duration:shot.end-shot.start,mode:'locked',
    from:{x,y,height},height,
    targets:[{id:id+'-focus',box:target}],
    safeArea:{left:.075,right:.075,top:.07,bottom},
    composition:{x:.5,y:.45},fit:true});
}

function earlier(g) {
  rr(g,84,156,181,56,12);g.fillStyle=alpha(S().ink,.65);g.fill();
  text(g,'EARLIER',174,184,{font:FONTS.ui,weight:800,size:27,color:S().ui.cream,spacing:2});
}
function backdropForInsert(g,t,home=false) {
  g.save();g.filter='blur(11px)';
  (home?drawHome:drawStation)(g,t,{pass:'all',atmosphere:false});g.restore();
  g.fillStyle=alpha(S().ink,.30);g.fillRect(WORLD.x,WORLD.y,WORLD.width,WORLD.height);
}

const stationPlan=planFor('s002',{x:288,y:408,width:452,height:946});
registerShot('s002',{draw(g,t,info){
  cameraView(g,{plan:stationPlan,t},w=>{
    drawStation(w,info.globalT,{pass:'back'});
    const actor=drawHero(w,{x:418,y:GROUND,s:3.72,t:info.globalT,pose:'ticket',expression:'shocked',look:[.6,.45],light:'station'});
    drawTicket(w,actor.rightHand,{scale:3.05,tilt:.16});
    drawStation(w,info.globalT,{pass:'front'});
  });
  drawProgressiveCaptions(g,info);
}});

const homePose={...HERO_POSES.phone,eF:[42,-139],hF:[67,-127]};
const homePlan=planFor('s004',{x:335,y:449,width:440,height:902});
registerShot('s004',{draw(g,t,info){
  cameraView(g,{plan:homePlan,t},w=>{
    drawHome(w,info.globalT,{pass:'back'});
    const actor=drawHero(w,{x:465,y:GROUND,s:3.6,t:info.globalT,pose:homePose,expression:'confused',look:[.5,.2],light:'home'});
    drawSmallPhone(w,actor.leftHand,{scale:2.5,tilt:-.07,notification:true});
    drawHome(w,info.globalT,{pass:'front'});
  });
  earlier(g);drawProgressiveCaptions(g,info);
}});

function phoneSample(id,mode,{home=false,finger=false}={}) {
  const plan=planFor(id,{x:207,y:255,width:669,height:1139},{bottom:.23});
  registerShot(id,{draw(g,t,info){
    cameraView(g,{plan,t},w=>{
      backdropForInsert(w,info.globalT,home);
      drawPhoneInsert(w,{mode,globalT:info.globalT,withFinger:finger});
    });
    drawProgressiveCaptions(g,info);
  }});
}
phoneSample('s005','warning',{home:true});
phoneSample('s008','warning',{home:true});
phoneSample('s013','details');
phoneSample('s016','second');
phoneSample('s020','call',{finger:true});

const facePlan=planFor('s019',{x:160,y:380,width:690,height:900},{bottom:.23});
registerShot('s019',{draw(g,t,info){
  cameraView(g,{plan:facePlan,t},w=>{
    backdropForInsert(w,info.globalT,false);
    drawHeroFace(w,{x:500,y:708,r:300,t:info.globalT,expression:'worried',look:[.2,.65],light:'station',tilt:-.025,blink:false});
  });
  drawProgressiveCaptions(g,info);
}});
