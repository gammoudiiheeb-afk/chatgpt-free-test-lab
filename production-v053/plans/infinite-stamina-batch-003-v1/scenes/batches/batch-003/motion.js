// Infinite Stamina s017: isolated comparison insert, NOT a new apartment prop.
// Native camera and deterministic 2D art; wheel and paw contacts share one angular speed.
import {registerShot,seg,circle,ring,poly,linGrad} from '/engine/core.js';
import {plan,view,box} from '../../sets/stamina.js';
const PI=Math.PI,TAU=2*PI, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const WORLD={x:-300,y:-180,width:1680,height:2280};
const C={x:540,y:1030},R=324,omega=1.62,rate=2.85,stance=.55;
const camera=plan(WORLD,2.16,{x:540,y:970,height:1920},{x:540,y:1000,height:1780});
const angle=t=>t*omega;
function ell(g,x,y,rx,ry,c,rot=0){g.beginPath();g.ellipse(x,y,rx,ry,rot,0,TAU);g.fillStyle=c;g.fill();}
function polar(a,r=R){return [C.x+r*Math.cos(a),C.y+r*Math.sin(a)];}
function arc(g,r,a,b,w,c){g.beginPath();g.arc(C.x,C.y,r,a,b);g.lineWidth=w;g.lineCap='round';g.strokeStyle=c;g.stroke();}
function foot(t,offset,fore){
 const q=((t*rate+offset)%1+1)%1;
 const travel=omega*stance/rate,base=PI/2+(fore?-.23:.23),a0=base-travel/2;
 // During stance, the pad moves with a single point on the rotating track.
 if(q<stance)return polar(a0+omega*q/rate);
 const u=(q-stance)/(1-stance),e=u*u*(3-2*u);
 return polar(a0+travel*(1-e),R-35*Math.sin(PI*u));
}
function limb(g,anchor,paw,far=false){
 const bend=[(anchor[0]+paw[0])/2+(far?-13:13),(anchor[1]+paw[1])/2-11];
 seg(g,[anchor,bend,paw],far?21:25,far?'#956746':'#c28b5d');
 ell(g,paw[0]+5,paw[1]-5,18,10,far?'#a87b5d':'#e5b58c',-.22);
}
function hamster(g,t){
 const bob=5*Math.cos(t*rate*TAU*2),x=C.x-9,y=C.y+180+bob;
 const hind=[x-82,y+27],front=[x+75,y+27];
 const hFar=foot(t,.5,false),fFar=foot(t,0,true);
 const hNear=foot(t,0,false),fNear=foot(t,.5,true);
 // Wheel-contact legs are drawn behind and in front of the body in real layers.
 limb(g,hind,hFar,true);limb(g,front,fFar,true);
 circle(g,x-133,y+2,27,'#b87e52');ell(g,x-131,y+3,20,17,'#e6c397');
 ell(g,x-38,y+1,124,81,'#865d48',-.09);
 ell(g,x-35,y-4,119,76,'#c88e60',-.09);
 ell(g,x-46,y+20,98,56,'#dfae7d',-.08);
 ell(g,x-4,y+40,71,33,'#e9c79f',-.1);
 // Ears, round head, pale cheeks and dark little nose.
 circle(g,x+47,y-80,35,'#a46c52');circle(g,x+47,y-80,21,'#daa38c');
 circle(g,x+104,y-86,36,'#9d654b');circle(g,x+104,y-86,23,'#e2aa92');
 ell(g,x+75,y-23,78,72,'#bd8259',.12);
 ell(g,x+88,y-12,66,63,'#d9a376',.12);
 ell(g,x+118,y+11,49,35,'#eed4ab',.10);
 ell(g,x+98,y+16,36,32,'#f1dcb8');
 const blink=Math.abs(t-1.57)<.065;
 if(blink)seg(g,[[x+105,y-33],[x+125,y-33]],6,'#2d2e35');
 else {ell(g,x+114,y-34,12,15,'#282b32');circle(g,x+117,y-39,4,'#fff4e0');}
 circle(g,x+160,y-1,10,'#46373c');seg(g,[[x+158,y+7],[x+153,y+17],[x+145,y+21]],3,'#624c48');
 for(let i=0;i<2;i++)seg(g,[[x+145,y+13+i*5],[x+178,y+9+i*15]],2.5,'#795e54');
 // A miniature blue scarf links the visual metaphor to the approved hero.
 seg(g,[[x+28,y-5],[x+18,y+27],[x+47,y+36]],20,'#315e89');
 seg(g,[[x+24,y+26],[x-9,y+43],[x-49,y+31+9*Math.sin(t*rate*TAU)]],17,'#527da0');
 limb(g,hind,hNear);limb(g,front,fNear);
}
registerShot('s017',{draw(g,t){
 view(g,camera,t,g=>{
  // Distinct, uncluttered insert set. No wheel was present in the apartment.
  box(g,-300,-180,1680,2280,linGrad(g,0,-180,0,2100,['#b7b5a1','#d7c4a4','#997b66']));
  box(g,-300,1505,1680,595,linGrad(g,0,1505,0,2100,['#716358','#494849']));
  seg(g,[[-300,1505],[1380,1505]],9,'#c6b6a1');
  for(let i=-3;i<9;i++)seg(g,[[i*180,1505],[i*180-90,2100]],4,'#8b7c6b');
  const halo=g.createRadialGradient(C.x,C.y,40,C.x,C.y,590);halo.addColorStop(0,'rgba(255,225,163,.26)');halo.addColorStop(1,'rgba(255,225,163,0)');g.fillStyle=halo;g.fillRect(-100,390,1280,1240);
  ell(g,540,1510,405,35,'rgba(31,37,43,.28)');
  // Static stand and rear axle support.
  box(g,277,1468,526,35,'#3b515b',14);box(g,295,1457,490,15,'#789096',6);
  seg(g,[[348,1459],[534,1043],[731,1459]],25,'#3d5460');
  seg(g,[[348,1459],[534,1043],[731,1459]],10,'#82999b');
  // Rear wheel face, spokes, circular track and rotating traction marks.
  circle(g,C.x,C.y,R+27,'#5b7278');circle(g,C.x,C.y,R-10,'#c8c0a8');
  circle(g,C.x,C.y,R-31,'#b0b7aa');
  for(let i=0;i<8;i++){const a=angle(t)+i*TAU/8;seg(g,[polar(a,33),polar(a,R-28)],12,'#879995');}
  ring(g,C.x,C.y,R-10,16,'#526d75');ring(g,C.x,C.y,R+12,23,'#294956');
  for(let i=0;i<40;i++){const a=angle(t)+i*TAU/40;seg(g,[polar(a,R-12),polar(a,R+7)],8,'#9aaca7');}
  circle(g,C.x,C.y,27,'#3e5963');circle(g,C.x,C.y,13,'#9bafad');
  hamster(g,t);
  // Front rim is drawn last, so paws remain contained inside the wheel.
  ring(g,C.x,C.y,R+20,10,'#698c91');
  arc(g,R+20,PI*.12,PI*.84,16,'#486d79');
  arc(g,R+20,PI*1.13,PI*1.63,7,'#acbeb2');
 });
}});
