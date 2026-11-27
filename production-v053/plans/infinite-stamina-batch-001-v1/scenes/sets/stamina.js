// Native project art and reusable world sets. No managed engine modifications.
import {E, rr, seg, circle, poly, linGrad, ring, alpha, mood} from '/engine/core.js';
import {POSES,walkPose} from '/engine/rig2d.js';
import {createCameraPlan,sampleCamera,cameraLayer} from '/engine/camera-v2.js';
import {drawClippedWindow} from '/engine/location-library.js';
import {drawHero,CAST} from '../cast.js';
const TAU=2*Math.PI, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const STREET={x:-1800,y:-240,width:8200,height:2400};
export const ROOM={x:-420,y:-240,width:2600,height:2400};
export const FACADE={x:-300,y:-180,width:1680,height:2280};
export function box(g,x,y,w,h,c,r=0){g.fillStyle=c;if(r){rr(g,x,y,w,h,r);g.fill();}else g.fillRect(x,y,w,h);}
function grad(g,x,y,w,h,a,b){box(g,x,y,w,h,linGrad(g,x,y,x,y+h,[a,b]));}
function ell(g,x,y,rx,ry,c){g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fillStyle=c;g.fill();}
function line(g,points,w,c){seg(g,points,w,c);}
function cable(g,points,c='#352c33',w=12){line(g,points,w+5,'#8c6752');line(g,points,w,c);}
function bolts(g,x,y,w,h){for(const a of [x+14,x+w-14])for(const b of [y+14,y+h-14])circle(g,a,b,3,'#a7b4bc');}
export function plan(world,duration,from,to=null,targets=[]){
  return createCameraPlan({world,duration,mode:to?'dolly':'locked',from,...(to?{to}:{}),targets,fit:false,safeArea:{top:.16,bottom:.10,left:.06,right:.12}});
}
export function view(g,p,t,draw){box(g,0,0,E.W,E.H,'#172637');const c=sampleCamera(p,t,{width:E.W,height:E.H});cameraLayer(g,c,1,draw);}
const RATE=1.85, STANCE=.51, SPD=690;
function knee(hip,foot){const dx=foot[0]-hip[0],dy=foot[1]-hip[1],d=Math.hypot(dx,dy);const a=Math.atan2(dy,dx)-Math.acos(clamp(d/104,-1,1));return [hip[0]+52*Math.cos(a),hip[1]+52*Math.sin(a)];}
export function plantedRun(t,s=3.8,speed=SPD){
  // Stance foot travels exactly against actor/belt translation. Swing is eased
  // and lifted; two legs use the same fixed 52+52 local rig length.
  const d=speed*STANCE/(RATE*s), phase=t*RATE;
  const p=walkPose(phase*TAU,{run:true});
  const bob=2.8*Math.cos(phase*TAU*2),hip=[0,-90+bob];
  function foot(off){let q=((phase+off)%1+1)%1;if(q<STANCE)return [d/2-d*q/STANCE,0];const u=(q-STANCE)/(1-STANCE),e=u*u*(3-2*u);return [-d/2+d*e,-33*Math.sin(Math.PI*u)];}
  const fF=foot(0),fB=foot(.5);const delta=hip[1]-p.hip[1];
  for(const k of ['head','sh','eF','hF','eB','hB'])p[k]=[p[k][0],p[k][1]+delta];
  return {...p,hip,fF,fB,kF:knee(hip,fF),kB:knee(hip,fB)};
}
export function runner(g,x,y,t,s=3.8,expression='determined',light='station',speed=SPD){
  return drawHero(g,{x,y,s,t,pose:plantedRun(t,s,speed),breathing:false,expression,light});
}
function skyline(g,x0,y0,w,night=false){
  for(let i=0;i<Math.ceil(w/145)+2;i++){const x=x0+i*145,h=100+(i*83%255);
    box(g,x,y0-h,119,h,night?'#23344b':(i%2?'#9ab8bf':'#b3cbd0'),5);
    for(let j=0;j<3;j++)for(let k=0;k<Math.floor(h/64);k++)box(g,x+15+j*34,y0-h+23+k*64,17,24,night?'#344358':'#cfdee0',2);
  }
}
export const FINISH_X=2500;
export function track(g,t,actorX,{beforeHero=null,afterHero=null}={}){
  grad(g,-1800,-240,8200,2400,'#8fb9d6','#e1ddc0');
  skyline(g,-1800,980,8200);
  box(g,-1800,975,8200,210,'#90a2a1');
  box(g,-1800,1020,8200,60,'#778c9e');
  for(let i=-12;i<57;i++){const x=i*145;box(g,x,1078,131,92,'#a7b6b9',6);for(let n=0;n<4;n++)circle(g,x+19+n*30,1092+(n%2)*14,10,['#6c7b87','#bd9c78','#597f98','#b8b8a5'][n]);}
  box(g,-1800,1185,8200,65,'#597381');box(g,-1800,1250,8200,910,'#bd6d51');
  for(const y of [1290,1470,1650,1830,2010])line(g,[[-1800,y],[6400,y]],9,'#efd5ae');
  for(let i=-9;i<40;i++){let x=i*190;box(g,x,1900,95,16,'#e4ba98',5);}
  // Stadium rail and two grounded finish posts, always in same world position.
  line(g,[[-1800,1210],[6400,1210]],14,'#465b68');
  for(let x=-1600;x<6500;x+=240)box(g,x,1190,10,65,'#536975');
  const finish=FINISH_X;
  for(const x of [finish-180,finish+180]){box(g,x-18,755,36,560,'#ebdfb8',8);box(g,x-36,1305,72,23,'#855d52',6);}
  box(g,finish-220,740,440,89,'#204f68',14);
  for(let i=0;i<10;i++)box(g,finish-206+i*42,756,39,12,i%2?'#e9cfa2':'#b98353');
  line(g,[[finish,1260],[finish,1690]],18,'#f7ecd5');
  if(beforeHero)beforeHero(g);
  runner(g,actorX,1460,t,4.0);
  if(afterHero)afterHero(g);
}
const HERO_X=450, DECK_Y=1450, FLOOR=1510;
export function exterior(g,lit=true,t=0,{allLit=false}={}){
  grad(g,-300,-180,1680,2280,'#0c1b32','#354960');
  circle(g,875,260,83,'#d5d6c0');circle(g,902,240,76,'#15273e');
  skyline(g,-350,1510,1800,true);
  ell(g,540,1712,630,71,'#101f2f');
  box(g,65,442,950,1235,'#34495d',14);box(g,80,456,910,1203,'#566575',8);
  box(g,65,442,950,55,'#77818b',5);
  box(g,91,505,85,1135,'#465767');
  box(g,913,505,67,1135,'#41546a');
  for(let i=0;i<3;i++){
    const y=555+i*300;
    box(g,164,y-24,745,10,'#84909a');
    for(let j=0;j<2;j++){
      const x=224+430*j,active=lit&&i===1&&j===0;
      box(g,x-15,y-14,240,218,'#26384b',8);
      if(active){g.save();g.beginPath();g.rect(x,y,210,190);g.clip();
        grad(g,x,y,210,190,'#f4d49a','#b4784d');
        box(g,x+5,y+151,200,22,'#644f49');box(g,x+27,y+152,145,11,'#3b3c44',3);
        runner(g,x+108,y+150,t,.52,'smile','home',95);g.restore();
      }else if(allLit){
        g.save();g.beginPath();g.rect(x,y,210,190);g.clip();
        grad(g,x,y,210,190,(i+j)%2?'#e8c68d':'#c9c8aa','#b38d6b');
        box(g,x+5,y+150,200,40,'#827367');g.restore();
      }else grad(g,x,y,210,190,'#18293f','#273a4c');
      line(g,[[x+105,y],[x+105,y+190]],8,'#556572');
      line(g,[[x,y+95],[x+210,y+95]],7,'#556572');
      box(g,x-10,y+190,230,16,'#a0a4a2',4);
      // Identical, supported balconies for both apartments.
      box(g,x-28,y+223,266,19,'#202f42',4);box(g,x-33,y+207,276,17,'#a5a6a1',4);
      for(let k=0;k<6;k++)box(g,x-24+k*50,y+169,7,43,'#c1b9a7',3);
      box(g,x-34,y+161,278,10,'#9c9a94',4);
    }
    box(g,80,y+248,910,16,'#3c5063');
  }
  box(g,426,1478,222,177,'#253548',8);box(g,449,1494,82,158,'#456170',4);box(g,539,1494,82,158,'#456170',4);
  circle(g,520,1583,5,'#c8bb92');circle(g,551,1583,5,'#c8bb92');
  box(g,388,1653,298,31,'#8b8e8c',5);
  box(g,-300,1680,1680,420,'#1a2d3d');line(g,[[-300,1704],[1380,1704]],6,'#42576a');
  if(lit||allLit){ell(g,330,1691,200,15,'rgba(233,169,87,.08)');}
  if(allLit)ell(g,540,1691,390,25,'rgba(233,169,87,.10)');
}
export function apartment(g,t,{visitors=true,lit=true,expression='smile',reaction=false,showHero=true,powerTime=t,plug=null,doorOpen=0}={}){
  // Stable wall, floor, window, door, counter, generator, lamp and appliance positions.
  grad(g,-420,-240,2600,1750,lit?'#c0ad94':'#576275',lit?'#a38a72':'#424d61');
  box(g,-420,1270,2600,240,lit?'#887568':'#38475b');
  grad(g,-420,FLOOR,2600,650,lit?'#655247':'#303e4d',lit?'#413c3b':'#243444');
  line(g,[[-420,FLOOR],[2180,FLOOR]],11,lit?'#d3bda3':'#627485');
  for(let i=-5;i<16;i++)line(g,[[i*180,FLOOR],[i*180-150,2160]],4,lit?'#867060':'#435466');
  for(const y of [1610,1780,2000])line(g,[[-420,y],[2180,y]],4,lit?'#8d7664':'#425468');
  // Fixed clipped opening onto the city, never projected outside glass.
  drawClippedWindow(g,185,430,430,395,mood('night'),{city:true,seed:37});
  box(g,161,833,482,20,'#594e4c',5);
  // Right entrance and rear counter, anchored at floor.
  box(g,1720,542,365,968,'#554c49',10);
  if(doorOpen>0)box(g,1745,566,315,937,'#263448',7);
  const doorScale=Math.max(.24,Math.cos(doorOpen)),doorLeft=2060-315*doorScale;
  box(g,doorLeft,566,315*doorScale,937,'#7c695d',7);
  box(g,doorLeft+25*doorScale,602,263*doorScale,295,'#887567',7);
  box(g,doorLeft+25*doorScale,927,263*doorScale,520,'#6f5e55',7);
  circle(g,doorLeft+45*doorScale,1087,15,'#dab184');circle(g,doorLeft+45*doorScale,1087,6,'#6f6154');
  box(g,995,1175,512,335,'#4f6c72',9);box(g,975,1152,550,36,'#d9c1a0',7);
  for(let x=1012;x<1480;x+=165){box(g,x,1203,145,271,'#5f8183',5);box(g,x+54,1220,39,8,'#c2d0c8',4);}
  box(g,1535,800,158,710,'#98adae',13);box(g,1546,812,135,278,'#b3c0bc',7);box(g,1546,1104,135,393,'#a2b4b3',7);
  box(g,1561,1050,8,35,'#5f747c',3);box(g,1561,1120,8,63,'#5f747c',3);circle(g,1662,844,5,lit?'#b9f2a0':'#3e575b');
  // Floor lamp: clear practical source plus restrained warm pool.
  if(lit){const rad=g.createRadialGradient(791,870,5,791,870,480);rad.addColorStop(0,'rgba(255,204,119,.29)');rad.addColorStop(1,'rgba(255,204,119,0)');g.fillStyle=rad;g.fillRect(260,370,1060,1140);}
  ell(g,790,1512,88,13,'rgba(30,26,27,.30)');box(g,725,1491,132,18,'#4d5458',7);
  box(g,783,870,13,631,'#546066',5);
  poly(g,[[722,746],[862,746],[899,879],[687,879]],lit?'#ffe1a1':'#9a948b');
  line(g,[[687,880],[899,880]],9,'#a58b6b');
  // Treadmill, moving belt and generator, one continuous visible cable circuit.
  ell(g,450,1513,317,24,'rgba(25,25,32,.27)');
  box(g,152,1461,600,48,'#424d55',15);box(g,167,1446,570,23,'#26313c',8);
  g.save();g.beginPath();g.rect(178,1446,548,16);g.clip();
  for(let i=-1;i<15;i++){const x=178+i*49-((powerTime*SPD)%49);box(g,x,1450,16,4,'#71808a',2);}g.restore();
  box(g,178,1498,58,16,'#28313a',4);box(g,660,1498,58,16,'#28313a',4);
  line(g,[[707,1461],[713,1089],[644,1065]],23,'#485965');
  box(g,624,1033,114,45,'#2c414e',9);box(g,647,1041,68,20,'#94bbb1',4);
  const genX=782,genY=1339;ell(g,genX+81,1510,93,11,'rgba(25,25,32,.25)');
  if(plug){cable(g,[[722,1483],[755,1483],[755,plug[1]],[plug[0],plug[1]]]);box(g,plug[0]-8,plug[1]-6,17,12,'#243944',3);}
  else cable(g,[[722,1483],[755,1483],[755,1412],[genX,1412]]);
  box(g,genX,genY,162,161,'#334a58',12);box(g,genX+8,genY+8,146,145,'#4c6570',9);bolts(g,genX+8,genY+8,146,145);
  circle(g,genX+66,genY+72,44,'#243944');ring(g,genX+66,genY+72,35,7,'#9eaca8');
  for(let k=0;k<3;k++){const a=powerTime*4+k*TAU/3;line(g,[[genX+66,genY+72],[genX+66+Math.cos(a)*27,genY+72+Math.sin(a)*27]],8,'#719a9c');}
  circle(g,genX+126,genY+30,6,lit?'#b5ec9f':'#596b68');
  cable(g,[[944,1415],[962,1415],[962,1501],[790,1501],[790,1479]]);
  cable(g,[[944,1452],[968,1452],[968,1190],[1032,1190],[1032,1157]]);
  box(g,1032,1127,236,25,'#d8d3c6',6);for(let i=0;i<4;i++)box(g,1053+51*i,1135,20,10,'#485960',2);
  const pose=plantedRun(t,3.8,SPD);
  if(reaction){const f=(Math.sin(t*3)+1)/2;pose.hF=[pose.hF[0]*(1-f)+10*f,pose.hF[1]*(1-f)-99*f];}
  if(showHero)drawHero(g,{x:HERO_X,y:DECK_Y,s:3.8,t,pose,breathing:false,light:'home',expression,look:[.5,.12]});
  if(visitors){
    const a=CAST.draw(g,'neighbor-01',{x:1094,y:1510,s:2.85,t,facing:-1,pose:POSES.phone,expression:'smile',light:'home'});
    const hand=a.rightHand;
    g.save();g.translate(hand.x,hand.y);g.rotate(-.14);box(g,-19,-35,38,65,'#263a4a',6);box(g,-14,-29,28,50,'#79abb7',3);g.restore();
    cable(g,[[hand.x,hand.y+28],[hand.x,hand.y+80],[1151,1144]],'#443a3b',5);
    CAST.draw(g,'neighbor-02',{x:1350,y:1510,s:2.75,t,facing:-1,pose:POSES.relaxed,expression:'happy',light:'home'});
    box(g,1306,1042,139,108,'#2d424f',18);box(g,1320,1056,111,44,'#647a80',9);box(g,1345,1104,65,15,'#95a9a8',6);
    cable(g,[[1306,1118],[1280,1118],[1280,1141],[1256,1141]],'#514143',5);
  }
}
