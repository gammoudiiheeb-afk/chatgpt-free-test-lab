// The set and actor paths live in world space. Only the camera changes framing.
// No random state, previous-frame state, or regenerated props are used.
import { E, S, mood, shade, alpha, registerShot, circle, ring, seg, rr, text, lerp } from '/engine/core.js';
import { drawFigure, POSES, walkPose, breathe } from '/engine/rig2d.js';
import { createCameraPlan, sampleCamera, cameraLayer } from '/engine/camera-v2.js';

const WORLD = { x:-700, y:-850, width:4200, height:2100 };
const FLOOR = 820;
const SAFE = { left:.08, right:.08, top:.12, bottom:.10 };
const bodyBox = x => ({ x:x-78, y:FLOOR-350, width:166, height:362 });
const TARGET = { id:'beacon-core', box:{x:2420,y:430,width:120,height:120} };

const pan = createCameraPlan({
  world:WORLD, duration:3, mode:'pan',
  // Keep the establishing subject inside both aspect ratios throughout the
  // authored move; declaring its box also makes clipping a measurable error.
  from:{x:330,y:620,height:900}, to:{x:530,y:620,height:900},
  targets:[{id:'walker',box:bodyBox(450)}], safeArea:SAFE,
});
const follow = createCameraPlan({
  world:WORLD, duration:4, mode:'follow', height:650,
  targets:[{id:'walker',keyframes:[{t:0,...bodyBox(450)},{t:4,...bodyBox(1650)}]}],
  safeArea:SAFE, composition:{x:.5,y:.52,lookRoom:.10,facing:1},
  smoothing:.22, lookAhead:.18,
});
const two = createCameraPlan({
  world:WORLD, duration:3, mode:'two', height:620,
  targets:[{id:'walker',box:bodyBox(1650)},{id:'partner',box:bodyBox(1910)}],
  safeArea:SAFE, composition:{x:.5,y:.55},
});
const reveal = createCameraPlan({
  world:WORLD, duration:4, mode:'reveal',
  // Begin with the complete pair, then land on the next shot's exact camera
  // pose so the reveal-to-dolly transition has no framing jump.
  from:{x:1785,y:610,height:1000}, to:{x:2480,y:490,height:900},
  // The beacon may be outside the opening frame. It already exists in the set.
  targets:[TARGET], fit:false, safeArea:SAFE,
});
const dolly = createCameraPlan({
  world:WORLD, duration:4, mode:'dolly',
  from:{x:2480,y:490,height:900}, to:{x:2480,y:490,height:310},
  targets:[TARGET], safeArea:SAFE,
});

function rounded(g,x,y,w,h,r,col){rr(g,x,y,w,h,r);g.fillStyle=col;g.fill();}

function background(g){
  const m=mood('dusk'),sky=g.createLinearGradient(0,0,0,E.H);
  sky.addColorStop(0,m.sky[0]);sky.addColorStop(.72,m.sky[1]);sky.addColorStop(1,m.sky.at(-1));
  g.fillStyle=sky;g.fillRect(0,0,E.W,E.H);
}

function distantSet(g){
  const m=mood('dusk');
  // Distant decoration is extended beyond the world for parallax overscan.
  for(let n=-6;n<23;n++){
    const x=WORLD.x+320*n, h=110+((n*73)%170+170)%170;
    rounded(g,x,410-h,230,h+110,12,alpha(m.wall,.42));
    seg(g,[[x+24,410-h+20],[x+24,470]],3,alpha(m.rim,.13));
  }
}

function fixedSet(g){
  const m=mood('dusk'), u=S().ui;
  // Every grounded element stays at depth 1, including its contact shadow.
  g.fillStyle=shade(m.wall,-.16);g.fillRect(WORLD.x,520,WORLD.width,300);
  seg(g,[[WORLD.x,520],[WORLD.x+WORLD.width,520]],8,alpha(m.key,.35));
  for(const x of [-250,650,1550,2850]){
    rounded(g,x-29,160,58,660,7,shade(m.wall,-.28));
    rounded(g,x-23,166,8,647,3,alpha(m.rim,.38));
    rounded(g,x-54,150,108,28,7,shade(m.wall,.1));
    circle(g,x,184,12,m.practical);
  }
  g.fillStyle=m.floor;g.fillRect(WORLD.x,FLOOR,WORLD.width,WORLD.y+WORLD.height-FLOOR);
  seg(g,[[WORLD.x,FLOOR],[WORLD.x+WORLD.width,FLOOR]],6,alpha(m.rim,.42));
  for(let x=WORLD.x;x<WORLD.x+WORLD.width;x+=240){
    seg(g,[[x,FLOOR],[x-140,WORLD.y+WORLD.height]],2,alpha(m.key,.09));
  }
  for(const y of [887,990,1150])seg(g,[[WORLD.x,y],[WORLD.x+WORLD.width,y]],2,alpha(m.key,.11));
  // Three low plinths are persistent navigational landmarks.
  for(const [x,col] of [[-100,u.blueprint],[1030,u.accent],[2160,u.gold]]){
    rounded(g,x-75,724,150,96,10,shade(m.wall,-.38));
    rounded(g,x-66,718,132,16,6,col);
    circle(g,x,767,9,alpha(col,.65));
  }
  // The reveal target is painted in EVERY shot, even while outside the viewport.
  rounded(g,2392,754,176,66,10,shade(m.wall,-.42));
  seg(g,[[2480,754],[2480,612]],24,shade(m.wall,.12));
  circle(g,2480,490,151,shade(m.dark,.08));
  ring(g,2480,490,141,17,alpha(m.practical,.72));
  ring(g,2480,490,107,5,alpha(u.blueprint,.72));
  for(let k=0;k<8;k++){
    const a=k*Math.PI/4;
    seg(g,[[2480+Math.cos(a)*113,490+Math.sin(a)*113],[2480+Math.cos(a)*128,490+Math.sin(a)*128]],4,m.practical);
  }
  circle(g,2480,490,60,m.practical);
  circle(g,2480,490,43,shade(m.practical,.25));
  seg(g,[[2455,490],[2473,508],[2510,470]],8,shade(m.wall,-.18));
}

function person(g,x,t,{moving=false,partner=false}={}){
  const m=mood('dusk'),u=S().ui;
  drawFigure(g,{
    x,y:FLOOR,s:1.35,facing:partner?-1:1,
    pose:moving?walkPose(t*5.7):breathe(partner?POSES.explain:POSES.relaxed,t,.45,partner?2:0),
    expr:partner?'happy':'smile',
    outfit:{top:partner?'tshirt':'hoodie',color:partner?u.blueprint:u.accent,head:partner?'none':'cap'},
    rim:{color:m.rim,dir:[-.8,-.5],w:2.5},
  });
}

function label(g,index,title,detail,t,duration){
  const ui=S().ui,pad=E.vertical?58:76,w=E.vertical?E.W-2*pad:650;
  rounded(g,pad,pad,w,104,15,alpha(ui.bpBg,.79));
  rounded(g,pad,pad,7,104,3,ui.gold);
  text(g,`${index}  ${title}`,pad+26,pad+36,{size:E.vertical?33:30,color:ui.cream,align:'left',font:'Nunito, DejaVu Sans, sans-serif',weight:900});
  text(g,detail,pad+26,pad+74,{size:E.vertical?24:22,color:ui.text,align:'left',font:'Nunito, DejaVu Sans, sans-serif',weight:800});
  const bottom=E.H-(E.vertical?52:44);
  rounded(g,pad,bottom,E.W-2*pad,3,1,alpha(ui.cream,.2));
  rounded(g,pad,bottom,(E.W-2*pad)*Math.min(1,Math.max(0,t/duration)),3,1,ui.gold);
}

function stage(g,plan,t,drawActors,index,title,detail,duration){
  const state=sampleCamera(plan,t,{width:E.W,height:E.H});
  background(g);
  cameraLayer(g,state,.35,distantSet,{origin:{x:WORLD.x+WORLD.width/2,y:FLOOR}});
  cameraLayer(g,state,1,worldG=>{fixedSet(worldG);drawActors(worldG);});
  label(g,index,title,detail,t,duration);
}

registerShot('camera_pan',{draw(g,t){
  stage(g,pan,t,g=>person(g,450,t),'01','PAN','One set. Fixed landmarks.',3);
}});
registerShot('camera_follow',{draw(g,t){
  stage(g,follow,t,g=>person(g,lerp(450,1650,Math.min(1,t/4)),t,{moving:true}),'02','FOLLOW','Moving subject. Space ahead.',4);
}});
registerShot('camera_two',{draw(g,t){
  stage(g,two,t,g=>{person(g,1650,t);person(g,1910,t,{partner:true});},'03','TWO SUBJECTS','Framing adapts to the screen.',3);
}});
registerShot('camera_reveal',{draw(g,t){
  stage(g,reveal,t,g=>{person(g,1650,t);person(g,1910,t,{partner:true});},'04','REVEAL','The landmark was already there.',4);
}});
registerShot('camera_dolly',{draw(g,t){
  stage(g,dolly,t,g=>{person(g,1650,t);person(g,1910,t,{partner:true});},'05','DOLLY','Smooth focus on one detail.',4);
}});
