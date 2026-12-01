// Original project-owned landscape art direction; no protected engine modifications.
import {E, registerShot, circle, ring, seg, poly, rr, text, alpha, lerp} from '/engine/core.js';
import {drawHero} from '../cast.js';
import {drawFigure, walkPose, POSES} from '/engine/rig2d.js';
import {createCameraPlan, sampleCamera, cameraLayer} from '/engine/camera-v2.js';
const W={x:-1400,y:-900,width:6000,height:2600},floor=750;
const C={ink:'#161c27',deep:'#253c52',teal:'#4f8e9f',cyan:'#71e6ef',cream:'#f9edcf',gold:'#ffc65c',rust:'#c66b50',wall:'#9eb1b4',road:'#405466'};
const rect=(g,x,y,w,h,c,r=0)=>{g.fillStyle=c;if(r){rr(g,x,y,w,h,r);g.fill();}else g.fillRect(x,y,w,h);};
const ellipse=(g,x,y,a,b,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2);g.fill();};
const box=(x,y=floor,s=2)=>({x:x-90*s,y:y-250*s,width:180*s,height:260*s});
const label=(g,s,x,y,size=55,color=C.cream)=>text(g,s,x,y,{size,color,font:'Nunito, sans-serif',weight:900});
const gradient=(g,a,b)=>{const q=g.createLinearGradient(0,0,0,E.H);q.addColorStop(0,a);q.addColorStop(1,b);rect(g,0,0,E.W,E.H,q);};
function buildings(g,mode){
  const dusk=mode==='highway'||mode==='corner';
  for(let n=-8;n<18;n++){const x=n*280,h=170+((n*n*53)%340);
    rect(g,x,390-h,220,h+220,dusk?'#546b7b':'#8caeb9',8);
    for(let j=0;j<5;j++)for(let k=0;k<3;k++)rect(g,x+25+k*65,410-h+j*68,36,30,alpha('#f9e3b6',.45),3);
  }
}
function street(g,mode){
  rect(g,W.x,395,W.width,355,'#b0b9b5');
  rect(g,W.x,745,W.width,22,'#e1c5a0');
  rect(g,W.x,767,W.width,1100,C.road);
  for(let i=-8;i<24;i++){const x=i*300;seg(g,[[x,750],[x-190,900]],3,'#8c9da2');rect(g,x,955,150,12,'#e2d5a3',3);}
  if(mode==='highway'){rect(g,W.x,682,W.width,24,'#bcc2be');for(let n=-8;n<20;n++)rect(g,n*260,682,12,68,'#91a8af');}
  else {
    for(let n=-5;n<12;n++){const x=n*520;
      rect(g,x,180,438,430,'#6d8791',12);rect(g,x+12,196,412,395,'#aac0be',8);
      rect(g,x+25,215,250,275,'#334c63',5);rect(g,x+43,235,210,210,'#6d9ba9',4);
      rect(g,x+305,225,90,370,'#394f61',5);rect(g,x+372,390,10,38,C.gold,3);
      rect(g,x,176,438,27,'#456675',5);
      if(n%2===0){rect(g,x+461,510,8,240,'#364957');circle(g,x+465,495,41,'#538b84');circle(g,x+442,476,32,'#6c9c8a');circle(g,x+489,483,33,'#548878');}
    }
  }
}
function trail(g,x,y,s,t,n=7){for(let i=0;i<n;i++){const v=(i*83+t*210)%680;seg(g,[[x-90-v,y-70-i*43],[x-180-v-(i%3)*30,y-70-i*43]],5,alpha(C.cyan,.30*(1-i/n)));}}
function runner(g,x,t,{rate=1.8,prop=null,expression='determined',s=2.05,y=floor,walking=false}={}){
  let p=walkPose(t*rate*Math.PI*2,{run:!walking});
  if(prop){p={...p,hF:[55,-130],eF:[17,-143]};}
  const a=drawHero(g,{x,y,s,t,pose:p,expression,breathing:false});
  if(prop==='coffee'){rect(g,a.rightHand.x-12,a.rightHand.y-35,32,43,'#f7e8ca',6);rect(g,a.rightHand.x-15,a.rightHand.y-40,38,9,C.deep,3);rect(g,a.rightHand.x-10,a.rightHand.y-20,28,14,C.rust,3);}
  if(prop==='sandwich'){poly(g,[[a.rightHand.x-13,a.rightHand.y+5],[a.rightHand.x+45,a.rightHand.y+5],[a.rightHand.x+20,a.rightHand.y-29]],'#d5a361');seg(g,[[a.rightHand.x-6,a.rightHand.y],[a.rightHand.x+35,a.rightHand.y]],5,'#6fa06b');}
  if(prop==='pizza'){rect(g,a.rightHand.x-20,a.rightHand.y-25,160,39,'#c79460',4);rect(g,a.rightHand.x-20,a.rightHand.y-26,160,8,'#ead1a5',3);circle(g,a.rightHand.x+63,a.rightHand.y-8,8,C.rust);}
  return a;
}
function bus(g,x,y=floor){rect(g,x,y-255,510,204,'#e4b45a',24);rect(g,x+14,y-237,482,105,'#344e66',12);for(let i=0;i<5;i++)rect(g,x+25+i*94,y-224,78,80,'#87b6be',6);rect(g,x+15,y-120,480,12,'#fff0cd');rect(g,x+420,y-225,70,174,'#365464',6);for(const d of [95,414]){circle(g,x+d,y-43,43,C.ink);circle(g,x+d,y-43,20,'#a1aeb2');}rect(g,x+475,y-103,35,15,'#fff4b4',4);}
function bicycle(g,x,t){
  const r=57,y=floor-r,ax=x-95,bx=x+95;
  for(const a of [ax,bx]){ring(g,a,y,r,8,C.ink);ring(g,a,y,r-8,2,'#aeb9c0');for(let j=0;j<8;j++){const q=j*Math.PI/4+t*10;seg(g,[[a,y],[a+Math.cos(q)*(r-10),y+Math.sin(q)*(r-10)]],2,'#aeb9c0');}}
  seg(g,[[ax,y],[x-32,y-100],[bx,y],[x,y-11],[ax,y]],9,'#187e83');
  seg(g,[[x-32,y-100],[x,y-11],[x+60,y-102],[bx,y]],7,'#187e83');
  seg(g,[[x+58,y-102],[x+83,y-124]],8,C.ink);seg(g,[[x-52,y-103],[x-14,y-103]],9,C.ink);
  const ph=t*9,hip=[x-28,y-133],sh=[x+22,y-222],head=[x+49,y-259];
  const pedal=[x+21*Math.cos(ph),y-11+21*Math.sin(ph)];
  const pedal2=[x-21*Math.cos(ph),y-11-21*Math.sin(ph)];
  seg(g,[hip,[x-54,y-63],pedal2],18,'#294553');seg(g,[hip,[x+32,y-78],pedal],19,'#1a303e');seg(g,[hip,sh],34,'#21888f');seg(g,[sh,[x+45,y-166],[x+83,y-124]],15,'#365360');
  circle(g,...head,27,'#c39777');g.fillStyle='#207d82';g.beginPath();g.arc(head[0],head[1]-7,33,Math.PI,Math.PI*2);g.fill();seg(g,[[head[0]-25,head[1]-13],[head[0]+24,head[1]-13]],5,'#62b9b6');circle(g,head[0]+12,head[1]+2,3,C.ink);
}
function car(g,x,y=floor,col='#ca765a'){rect(g,x,y-125,350,97,col,23);poly(g,[[x+62,y-125],[x+113,y-190],[x+235,y-190],[x+290,y-125]],col);poly(g,[[x+82,y-130],[x+122,y-178],[x+177,y-178],[x+177,y-130]],'#8eb8c3');poly(g,[[x+190,y-130],[x+190,y-178],[x+228,y-178],[x+272,y-130]],'#8eb8c3');for(const d of [75,278]){circle(g,x+d,y-35,35,C.ink);circle(g,x+d,y-35,16,'#a8b8bc');}}
function clock(g,x,y,r,h,mph){circle(g,x,y,r+19,alpha(C.cyan,.18));circle(g,x,y,r,C.deep);ring(g,x,y,r-3,7,C.cyan);for(let k=0;k<12;k++){const a=k*Math.PI/6;seg(g,[[x+Math.sin(a)*r*.78,y-Math.cos(a)*r*.78],[x+Math.sin(a)*r*.9,y-Math.cos(a)*r*.9]],4,C.cream);}seg(g,[[x,y],[x+Math.sin(h*Math.PI/6)*r*.55,y-Math.cos(h*Math.PI/6)*r*.55]],9,C.gold);seg(g,[[x,y],[x,y-r*.76]],5,C.cream);circle(g,x,y,9,C.gold);label(g,'HOUR '+h,x+360,y-100,66,C.cyan);label(g,mph+' MPH',x+360,y+15,108,C.gold);}
function interior(g,kind){rect(g,W.x,-500,W.width,1250,'#b8aa96');rect(g,W.x,750,W.width,800,'#846c60');rect(g,W.x,721,W.width,29,'#dac1a4');
  for(let x=-1000;x<3900;x+=500){rect(g,x,50,320,360,'#756c64',6);rect(g,x+16,67,288,326,'#90b2b9',5);seg(g,[[x+160,67],[x+160,393]],8,'#d4c4ac');seg(g,[[x+16,230],[x+304,230]],8,'#d4c4ac');}
  if(kind==='door'){rect(g,1010,126,350,624,'#594c47',10);rect(g,1030,145,310,605,'#ad7e58',6);rect(g,1062,192,246,230,'#c6976d',8);rect(g,1062,455,246,238,'#946445',8);circle(g,1080,455,13,C.gold);}
  if(kind==='bedroom'){rect(g,390,490,580,235,'#435c70',18);rect(g,365,390,48,360,'#644c3e',9);rect(g,415,476,160,61,'#eee1cb',12);rect(g,560,480,410,188,'#7896a1',14);rect(g,1000,545,135,190,'#775d48',8);rect(g,1012,507,110,41,'#2a424e',5);label(g,'8:47',1067,527,27,'#f0b971');}
  if(kind==='pizza'){rect(g,930,488,800,260,'#8f564a',12);rect(g,900,460,850,41,'#e3be94',8);rect(g,990,190,360,200,C.deep,10);label(g,'PIZZA',1170,260,67,C.gold);label(g,'ORDER 01',1170,335,35,C.cream);}
}
function cardboard(g,x,y,s=1){rect(g,x,y-110*s,140*s,110*s,'#b57c4f',4);poly(g,[[x,y-110*s],[x+27*s,y-132*s],[x+167*s,y-132*s],[x+140*s,y-110*s]],'#d6a775');poly(g,[[x+140*s,y-110*s],[x+167*s,y-132*s],[x+167*s,y-22*s],[x+140*s,y]],'#92603f');rect(g,x+60*s,y-110*s,24*s,110*s,'#e2c197');}
function motion(g,kind,t,info){
  const d=info.dur,u=Math.min(1,t/d),cx=920, moving=['run','bus','cycle','pizza-run','highway','walk','crash'].includes(kind);
  const x0=moving?580:690,x1=moving?1160:720,x=lerp(x0,x1,u);
  const isClock=kind.startsWith('clock'),isDiagram=kind==='diagram',isJet=kind==='jet',isThreat=kind==='threat';
  const indoors=['door','bedroom','pizza'].includes(kind);
  const target=isClock||isDiagram?{x:370,y:180,width:1060,height:500}:box(x0,floor,2);
  const target2=isClock||isDiagram?target:box(x1,floor,2);
  const plan=createCameraPlan({world:W,duration:d,mode:moving?'follow':'dolly',height:moving?1020:1100,
    ...(moving?{targets:[{id:'hero',keyframes:[{t:0,...target},{t:d,...target2}]}],composition:{x:.43,y:.53,lookRoom:.05,facing:1},smoothing:.12,lookAhead:.10}:{from:{x:cx-45,y:465,height:1100},to:{x:cx+25,y:465,height:1000},targets:[],fit:true}),
    safeArea:{left:.06,right:.06,top:.06,bottom:.15}});
  const state=sampleCamera(plan,t,{width:E.W,height:E.H});
  gradient(g,indoors?'#d0c0a4':kind==='highway'?'#688b9e':'#75a9be',indoors?'#b38f76':'#e4c9a3');
  if(!indoors&&!isClock&&!isDiagram)cameraLayer(g,state,.32,g=>buildings(g,kind));
  cameraLayer(g,state,1,g=>{
    if(isClock){const h=+kind.slice(5);rect(g,W.x,W.y,W.width,W.height,'#22394f');for(let k=0;k<5;k++)ring(g,630,430,220+k*55,2,alpha(C.cyan,.13));clock(g,600,430,190,h,5*2**h);return;}
    if(isDiagram){rect(g,W.x,W.y,W.width,W.height,'#243d53');label(g,'80 MPH',650,220,100,C.gold);label(g,'REACTION TIME',1040,255,42,C.cyan);seg(g,[[410,600],[1450,600]],12,'#8eacb8');seg(g,[[410,600],[410+1040*Math.min(1,u*2),600]],16,C.gold);for(let i=0;i<=10;i++){const k=410+i*104;seg(g,[[k,570],[k,630]],4,C.cream);}label(g,'0.5 s',700,510,70,C.cream);label(g,'17.9 m',1220,510,75,C.gold);runner(g,450+u*800,t,{s:1.1,rate:2.3});return;}
    if(indoors)interior(g,kind);else street(g,kind==='highway'?'highway':'city');
    if(isJet){g.save();g.translate(1040+u*250,240);poly(g,[[-330,0],[-75,-20],[35,-103],[75,-96],[30,-20],[210,-9],[292,12],[212,25],[42,31],[100,93],[60,99],[-40,31],[-290,28]],C.deep);seg(g,[[-330,10],[180,9]],5,'#b2d6db');g.restore();runner(g,x,t,{rate:2.3});return;}
    if(isThreat){for(const [i,s] of ['GOVERNMENT','VILLAIN','LIGHT'].entries()){const xx=470+i*400;circle(g,xx,265,110,C.deep);label(g,s,xx,420,34,C.cream);if(i===0){rect(g,xx-40,235,80,75,'#b5a08f',4);poly(g,[[xx-65,229],[xx,185],[xx+65,229]],C.gold);}else if(i===1){poly(g,[[xx-55,205],[xx,220],[xx+55,205],[xx+35,292],[xx-35,292]],'#ba7466');}else{poly(g,[[xx-90,285],[xx+95,195],[xx+40,260],[xx+98,255],[xx-90,303]],C.gold);}}drawHero(g,{x:920,y:floor,s:1.4,t,expression:'thinking'});return;}
    if(kind==='door'){const p={...POSES.stand,eF:[41,-146],hF:[95,-145]};drawHero(g,{x:880,y:floor,s:2,t,pose:p,expression:'surprised'});return;}
    if(kind==='bedroom'){drawHero(g,{x:1040,y:floor,s:1.85,t,expression:'shocked',pose:{...POSES.stand,hF:[43,-130],eF:[20,-146]}});return;}
    if(kind==='pizza'){runner(g,805,t,{prop:'pizza',rate:.2,expression:'happy'});return;}
    if(kind==='bus'){bus(g,x+310);trail(g,x,floor,2,t);runner(g,x,t,{prop:'coffee',rate:1.9});return;}
    if(kind==='cycle'){bicycle(g,x+335,t);trail(g,x,floor,2,t);runner(g,x,t,{prop:'sandwich',rate:2.4,expression:'confused'});return;}
    if(kind==='pizza-run'){trail(g,x,floor,2,t);runner(g,x,t,{prop:'pizza',rate:2.7});return;}
    if(kind==='crash'){for(let i=0;i<6;i++){const xx=1040+(i%3)*150+u*(i%3-1)*55, yy=floor-Math.floor(i/3)*105;g.save();g.translate(xx,yy);g.rotate(u*.16*(i%2?1:-1));cardboard(g,0,0,.95);g.restore();}runner(g,x-70,t,{prop:'pizza',rate:2.8,expression:'shocked'});return;}
    if(kind==='highway'){car(g,x+350,floor+110,'#d28759');car(g,x-650,floor+110,'#608995');trail(g,x,floor,2,t,10);runner(g,x,t,{rate:3.4,expression:'worried'});return;}
    if(kind==='walk'){runner(g,x,t,{rate:1.05,walking:true,expression:'smile'});return;}
    trail(g,x,floor,2,t);runner(g,x,t,{rate:2,prop:kind==='run'?'coffee':null});
  },{origin:{x:920,y:floor}});
}
export function sample(id,kind){registerShot(id,{draw(g,t,info){motion(g,kind,t,info);}});}
