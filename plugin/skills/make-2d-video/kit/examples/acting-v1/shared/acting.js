import { E, registerShot, linGrad, rr, seg, circle } from '/engine/core.js';
import { drawFigure } from '/engine/rig2d.js';
import { cameraLayer, createCameraPlan, sampleCamera } from '/engine/camera-v2.js';
import { groundedWalk, seatedBeat, propContact, handContact, paintContactBeat } from '/engine/acting-v1.js';
const WORLD={x:-1300,y:-1400,width:4200,height:3100};
const floor=680, end=575, scale=1.33;
const plan=createCameraPlan({world:WORLD,duration:12,mode:'pan',from:{x:340,y:493,height:600},to:{x:590,y:473,height:510},
 // The last composition includes the moving wrist and the whole door,
 // not just an outdated box where the character was seated.
 targets:[{id:'actor-and-active-contact',keyframes:[
  {t:0,x:265,y:333,width:124,height:364},
  {t:3,x:480,y:318,width:227,height:382},
  {t:9.25,x:480,y:318,width:227,height:382},
  {t:10.75,x:615,y:278,width:250,height:422},
  {t:12,x:615,y:278,width:250,height:422}]}],
 safeArea:{left:.07,right:.07,top:.06,bottom:.07}});
const box=(g,x,y,w,h,r,c)=>{rr(g,x,y,w,h,r);g.fillStyle=c;g.fill();};
const sc=(x,y)=>[end+x*scale,floor+y*scale];
const cup= sc(48,-118);
const cupUp=sc(16,-168);
const actor={x:end,y:floor,scale,facing:1};
const k=(x)=>{const y=Math.max(0,Math.min(1,x));return y*y*(3-2*y);};
function room(g,open){
 g.fillStyle=linGrad(g,0,0,760,680,['#173143','#214756','#12404a']);g.fillRect(-1400,-1600,4500,2300);
 for(let x=-600;x<1800;x+=240)box(g,x,160,12,520,4,'#275968');
 box(g,90,195,200,220,14,'#54798d');box(g,104,209,172,192,10,'#142735');
 g.save();g.beginPath();g.rect(104,209,172,192);g.clip();
 circle(g,227,253,27,'#f4dcb1');for(let j=0;j<9;j++)box(g,96+j*23,315-(j*29)%65,19,105,0,'#274258');
 seg(g,[[190,208],[190,406]],4,'#54798d');g.restore();
 g.fillStyle=linGrad(g,0,680,0,1100,['#2b3449','#151e2d']);g.fillRect(-1400,680,4500,1500);
 seg(g,[[-1400,680],[2900,680]],4,'#9e7361');
 for(let i=0;i<7;i++)seg(g,[[-1000,729+i*58],[2600,729+i*58]],2,'#3d4a60');
 const dx=720,top=292;
 box(g,dx-15,top-14,155,floor-top+15,6,'#416371');box(g,dx,top,128,floor-top,5,'#0d202c');
 const edge=dx+128*(1-open*.65);
 box(g,edge-128*(1-open*.65),top,128*(1-open*.65),floor-top,4,'#8d5548');
 circle(g,edge-21,sc(0,-129)[1],5,'#e9b078');
 box(g,480,489,17,178,7,'#4c4058');box(g,480,623,115,17,6,'#252338');
 box(g,480,584,115,12,5,'#826783');box(g,493,593,9,87,3,'#62516d');box(g,575,593,9,87,3,'#62516d');
 box(g,634,cup[1]+8,75,11,5,'#b07a54');box(g,684,cup[1]+18,10,floor-cup[1]-18,3,'#695044');
}
registerShot('contact_beat',{draw(g,t){
 const cam=sampleCamera(plan,t,{width:E.W,height:E.H});
 let x=end,p,prop=cup,open=0,held=false;
 if(t<3){const a=groundedWalk(t,{from:320,to:end,duration:3,scale});x=a.x;p=a.pose;}
 else if(t<4.1)p=seatedBeat(t-3,{duration:1.1});
 else if(t<8.5){const a=propContact(t,{...actor,pose:seatedBeat(1)},{rest:cup,lift:cupUp,reachAt:4.2,gripAt:4.8,liftAt:5.55,returnAt:6.25,releaseAt:7.15,settleAt:7.9});p=a.pose;prop=a.prop;held=a.held;}
 else p=seatedBeat(t-8.5,{duration:1.25,standUp:true});
 if(t>9.75){
   const a=groundedWalk(t-9.75,{from:end,to:684,duration:1.1,scale});x=a.x;p=a.pose;
   open=k((t-11.15)/.75);
   if(t>10.85){
     const base=sc(0,0);
     const rest=[x+p.hF[0]*scale,base[1]+p.hF[1]*scale],goal=[827-83.2*open,sc(0,-129)[1]];
     // The handle approaches the actor as the hinged leaf opens.
     const f=k((t-10.85)/.3), wrist=[rest[0]+(goal[0]-rest[0])*f,rest[1]+(goal[1]-rest[1])*f];
     p=handContact(p,{...actor,x},wrist,{upper:63,lower:59}).pose;
   }
 }
 g.fillStyle='#183040';g.fillRect(0,0,E.W,E.H);
 cameraLayer(g,cam,1,g=>{
   room(g,open);
   const paintActor=()=>drawFigure(g,{x,y:floor,s:scale,pose:p,ink:'#ecf0ee',inkFar:'#8fb2c7',expr:'smile',
     face:{eyes:'dot'},outfit:{top:'hoodie',color:'#3975aa',legs:'#b0c5cf'},rim:{color:'#ffd193',w:2}});
   const paintCup=()=>{
     box(g,prop[0]-4,prop[1]-13,16,21,3,'#e8bd86');g.strokeStyle='#e8bd86';g.lineWidth=3;
     g.beginPath();g.arc(prop[0]+12,prop[1]-4,5,-Math.PI/2,Math.PI/2);g.stroke();
   };
   paintContactBeat(held,paintActor,paintCup);
 });
}});
