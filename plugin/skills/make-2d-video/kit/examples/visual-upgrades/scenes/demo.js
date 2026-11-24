import {E,registerShot,layer,prog,ease,mood,lerp,ring} from '/engine/core.js';
import {POSES,walkPose,breathe} from '/engine/rig2d.js';
import {drawLocation} from '/engine/location-library.js';
import {drawFigureDetailed} from '/engine/character-plus.js';
import {armAt,reachArmNatural} from '/engine/visual-dna.js';
import {drawBlueprint} from '/engine/blueprint-kit.js';
import {addAtmosphere} from '/engine/atmosphere-plus.js';
import {cupDrinkPose,doorOpening} from '/engine/motion-recipes.js';

const HERO={top:'hoodie',color:'#b6533e',legs:'#28394a',head:'cap',headColor:'#604439'};
const MOM={top:'tshirt',color:'#7398ae',legs:'#38354d',head:'bun',headColor:'#453b3a'};
const Y=()=>E.H*.81;
function renderActor(g,x,s,pose,other={}){drawFigureDetailed(g,{x,y:Y(),s,pose,outfit:HERO,expr:'neutral',...other});}
registerShot('demo01',{draw(g,t,info){
  const cam={x:lerp(-65,45,ease.inOut(info.p)),z:1.04};
  drawLocation(g,'city-street',{pass:'back',camera:cam,moodName:'golden',time:t});
  layer(g,cam,1.0,g=>renderActor(g,E.W*.36+t*95,1.36,walkPose(t*6),{expr:'smile'}));
  drawLocation(g,'city-street',{pass:'front',camera:cam,moodName:'golden'});
  addAtmosphere(g,t,{moodName:'golden',type:'dust',density:.25});
}});
registerShot('demo02',{draw(g,t,info){
  const cam={z:1.03+.09*ease.inOut(info.p),x:15};
  drawLocation(g,'house-exterior',{pass:'back',moodName:'dusk',camera:cam,doorOpen:doorOpening(t,{start:.7,duration:1.5})});
  layer(g,cam,1.0,g=>renderActor(g,E.W*.38+145*ease.inOut(info.p),1.12,walkPose(t*5),{facing:1,expr:'happy'}));
  drawLocation(g,'house-exterior',{pass:'front',moodName:'dusk',camera:cam,doorOpen:doorOpening(t,{start:.7,duration:1.5})});
}});
registerShot('demo03',{draw(g,t,info){
  const cam={z:1.07,x:-70};
  drawLocation(g,'kitchen',{pass:'back',moodName:'interiorWarm',camera:cam});
  // Hand starts below the shoulder, reaches a table cup, then brings it near the mouth.
  // 'down' selects the lower IK elbow branch on both the mirrored and regular figure.
  const pose=cupDrinkPose(t,{targets:[[0,[51,-128]],[1.1,[65,-138]],[2.0,[39,-185]],[3.25,[39,-185]]]});
  layer(g,cam,1.0,g=>renderActor(g,E.W*.40,1.62,breathe(pose,t,.16),{expr:'smile',prop:{type:'cup'}}));
  drawLocation(g,'kitchen',{pass:'front',moodName:'interiorWarm',camera:cam,foregroundFurniture:false});
  addAtmosphere(g,t,{type:'dust',moodName:'interiorWarm',density:.18});
}});
registerShot('demo04',{draw(g,t,info){
  const cam={z:1.035,x:18};
  drawLocation(g,'living-room',{pass:'back',moodName:'interiorWarm',camera:cam});
  layer(g,cam,1,g=>{
    renderActor(g,E.W*.51,1.43,breathe(POSES.talk,t,.4),{expr:'happy',facing:-1});
    drawFigureDetailed(g,{x:E.W*.70,y:Y(),s:1.35,facing:-1,pose:breathe(POSES.relaxed,t,.4),outfit:MOM,expr:'smile'});
  });
  drawLocation(g,'living-room',{pass:'front',moodName:'interiorWarm',camera:cam});
}});
registerShot('demo05',{draw(g,t){
  drawBlueprint(g,{kind:'flow',title:'HOW A REACTION WORKS',subtitle:'Structured inputs become animated visuals',
    nodes:[{label:'SEE',value:'Input'},{label:'THINK',value:'Process'},{label:'MOVE',value:'Action'}],
    footer:'BLUEPRINT: DATA DRIVEN'});
}});
