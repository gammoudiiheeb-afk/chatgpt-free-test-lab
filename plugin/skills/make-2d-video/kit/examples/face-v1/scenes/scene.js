// Same character and dusk palette as the reference PAN shot. No HUD.
import {E,S,mood,shade,alpha,registerShot,circle,seg,rr} from '/engine/core.js';
import {drawFigure,POSES,breathe} from '/engine/rig2d.js';
import {compileFaceTrack,sampleFace} from '/engine/facial-acting.js';
import {createCameraPlan,sampleCamera,cameraLayer} from '/engine/camera-v2.js';

const D=8, X=450, FLOOR=820, SCALE=1.35;
const WORLD={x:-700,y:-850,width:4200,height:2100};
const face=compileFaceTrack([
 {at:0},{at:1.8},{at:2.22,gazeX:.85,gazeY:-.32,liftR:.55,weightR:.95,smile:.04,eye:1.12},
 {at:2.73,gazeX:.63,eye:.88,liftR:.80,smile:-.22},
 {at:3.26,gazeX:.89,gazeY:-.57,eye:1.46,liftL:.65,liftR:1,weightL:.85,open:.84,smile:0},
 {at:3.94,eye:1.24,open:.65},
 {at:4.55,gazeX:.58,gazeY:-.22,eye:1.09,open:.26,liftR:.45,liftL:.24,weightL:.5,weightR:.62},
 {at:5.28,gazeX:.14,gazeY:.21,eye:.74,smile:.48,open:0,weightL:.12,weightR:.18},
 {at:5.95,gazeX:.2,gazeY:0,eye:.94,smile:.92,weightL:0,weightR:0},
 {at:7.7,eye:1,smile:.72}
],{blinks:[{at:1.32,duration:.19},{at:4.82,duration:.23},{at:6.89,duration:.17}]});
const start={x:405,y:493,width:113,height:340};
const close={x:407,y:491,width:109,height:101};
const plan=createCameraPlan({world:WORLD,duration:D,mode:'dolly',
 from:{x:472,y:658,height:475},to:{x:463,y:561,height:234},
 safeArea:{left:.06,right:.06,top:.05,bottom:.055},
 targets:[{id:'character',keyframes:[{t:0,...start},{t:1.4,...start},{t:4.65,...close},{t:D,...close}]}]});
const smooth=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
function paintSet(g){
 const m=mood('dusk'), grad=g.createLinearGradient(0,270,0,730);
 grad.addColorStop(0,'#27203b');grad.addColorStop(1,'#604768');
 g.fillStyle=grad;g.fillRect(WORLD.x,WORLD.y,WORLD.width,WORLD.height);
 for(let i=-6;i<15;i++){
  const x=i*232;
  rr(g,x,180,195,233+(i%2)*20,13);g.fillStyle=alpha(m.wall,.38);g.fill();
  seg(g,[[x+20,210],[x+20,391]],2,alpha(m.rim,.12));
 }
 g.fillStyle=shade(m.wall,-.16);g.fillRect(WORLD.x,520,WORLD.width,300);
 seg(g,[[WORLD.x,520],[WORLD.x+WORLD.width,520]],4,alpha(m.key,.36));
 g.fillStyle=m.floor;g.fillRect(WORLD.x,FLOOR,WORLD.width,WORLD.y+WORLD.height-FLOOR);
 seg(g,[[WORLD.x,FLOOR],[WORLD.x+WORLD.width,FLOOR]],5,alpha(m.rim,.40));
 for(let x=WORLD.x;x<WORLD.x+WORLD.width;x+=240)seg(g,[[x,FLOOR],[x-140,WORLD.y+WORLD.height]],2,alpha(m.key,.10));
}
registerShot('first_glance',{draw(g,t){
 const cam=sampleCamera(plan,t,{width:E.W,height:E.H});
 cameraLayer(g,cam,1,g=>{
  paintSet(g);
  const m=mood('dusk'),u=S().ui,p=breathe(POSES.relaxed,t,.52);
  const alert=smooth((t-2.68)/.46)*(1-smooth((t-3.70)/1.32));
  const release=smooth((t-4.4)/.85)*(1-smooth((t-5.32)/.72));
  p.head=[p.head[0]+3.5*alert-1.5*release,p.head[1]-4*alert+3*release];
  p.sh=[p.sh[0]+.8*alert,p.sh[1]-1.8*alert+1.3*release];
  // Offscreen reaction is read from the eyes; no added symbols or captions.
  const state=sampleFace(face,t,{headPixels:52*SCALE*cam.scale*.667});
  drawFigure(g,{x:X,y:FLOOR,s:SCALE,facing:1,pose:p,faceActing:state,
   outfit:{top:'hoodie',color:u.accent,head:'cap'},rim:{color:m.rim,dir:[-.8,-.5],w:2.5}});
 });
}});
