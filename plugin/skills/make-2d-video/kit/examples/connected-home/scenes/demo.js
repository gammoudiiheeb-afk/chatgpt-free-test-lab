// Connected multi-room 2D camera-follow example: no new asset spawned mid shot.
import {E,registerShot,lerp,ease,clamp} from '/engine/core.js';
import {drawFigureDetailed} from '/engine/character-plus.js';
import {POSES,walkPose} from '/engine/rig2d.js';
import {createSpaceMap,drawConnectedSpace,drawWorldActors,followWorldCamera} from '/engine/spatial-continuity.js';
const model=await (await fetch('/project/story/space-map.json')).json();
const world=createSpaceMap(model);
const OUTFIT={top:'hoodie',color:'#c0533c',legs:'#263449',head:'cap'};
function actor(g,t,x,moving=true){
  drawFigureDetailed(g,{x,y:E.H*.83,s:1.7,facing:1,pose:moving?walkPose(t*5.7):POSES.relaxed,
    expr:'happy',outfit:OUTFIT});
}
function scene(g,t,x,moving=true){
  const cam=followWorldCamera(x,{min:E.W*.5,max:world.width-E.W*.5,lead:E.W*.08});
  const doorOpen=Object.fromEntries(world.connections.map(c=>[c.id,clamp((x-c.x+E.W*.33)/(E.W*.20),0,1)]));
  drawConnectedSpace(g,world,{cameraX:cam,pass:'back',time:t,doorOpen});
  drawWorldActors(g,cam,g=>actor(g,t,x,moving));
  drawConnectedSpace(g,world,{cameraX:cam,pass:'front',time:t,doorOpen});
}
registerShot('move_01',{draw(g,t,i){const x=lerp(E.W*.42,E.W*1.59,ease.inOut(i.p));scene(g,t,x);}});
registerShot('move_02',{draw(g,t,i){const x=lerp(E.W*1.59,E.W*2.45,ease.inOut(i.p));scene(g,5+t,x);}});
registerShot('move_03',{draw(g,t,i){const x=E.W*2.45+E.W*.12*ease.out(i.p);scene(g,9+t,x,i.p<.35);}});
