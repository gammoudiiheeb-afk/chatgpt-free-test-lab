// Infinite Stamina: batch 002. All new sources are batch-local.
import {registerShot,seg,circle,ring,poly} from '/engine/core.js';
import {POSES,drawFigure} from '/engine/rig2d.js';
import {drawHero,CAST} from '../../cast.js';
import {ROOM,FACADE,view,plan,apartment,exterior,plantedRun,box} from '../../sets/stamina.js';
const PI=Math.PI,TAU=2*PI,cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,u)=>a+(b-a)*u;
const smooth=u=>{u=cl(u);return u*u*(3-2*u)};
const mix2=(a,b,u)=>[lerp(a[0],b[0],u),lerp(a[1],b[1],u)];
const copy=p=>Object.fromEntries(Object.entries(p).map(([k,v])=>[k,[...v]]));
const scale1=2.85*CAST.supporting['neighbor-01'].scale,scale2=2.75*CAST.supporting['neighbor-02'].scale;
const FLOOR=1510, HERO_X=450, DECK=1450, HERO_S=3.8;
function joint(a,b,l1,l2,side=1){
 const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.max(.001,Math.hypot(dx,dy));
 const theta=Math.atan2(dy,dx)+side*Math.acos(cl((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1));
 return [a[0]+l1*Math.cos(theta),a[1]+l1*Math.sin(theta)];
}
function arm(p,k,target,side=1){
 const a=p.sh,dx=target[0]-a[0],dy=target[1]-a[1],d=Math.max(.001,Math.hypot(dx,dy)),m=Math.min(1,78.5/d);
 p[k]=[a[0]+dx*m,a[1]+dy*m];p[k==='hF'?'eF':'eB']=joint(a,p[k],40,39,side);return p;
}
function worldArm(p,k,target,x,y,s,facing,side=1){return arm(p,k,[(target[0]-x)/(s*facing),(target[1]-y)/s],side);}
function pos(p,k,x,y,s,f){return [x+p[k][0]*s*f,y+p[k][1]*s];}
function ellipse(g,x,y,rx,ry,c){g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fill();}
function wire(g,pts,w=6){seg(g,pts,w+3,'#8e7061');seg(g,pts,w,'#423a3c');}
function footstep(t,x0,x1,d,s,facing){
 // Four individual supported steps. The non-moving foot is exactly fixed
 // in world space. The actor's hip stays over the center of support.
 const phase=cl(t/d)*4,step=Math.min(3,Math.floor(phase)),u=cl(phase-step),p=copy(POSES.stand);
 const initial=[x0-25,x0+25],feet=initial.map(x=>[x,0]);
 for(let j=0;j<=step;j++){
  const k=j%2,target=lerp(x0,x1,(j+1)/4)+(k===0?-25:25),a=feet[k][0],progress=j===step?smooth(u):1;
  feet[k]=[lerp(a,target,progress),j===step?-65*Math.sin(PI*u):0];
 }
 const x=(feet[0][0]+feet[1][0])/2;
 p.fF=[(feet[0][0]-x)/(s*facing),feet[0][1]/s];
 p.fB=[(feet[1][0]-x)/(s*facing),feet[1][1]/s];
 const span=Math.max(Math.abs(p.fF[0]),Math.abs(p.fB[0]));
 const hy=-Math.min(100,Math.sqrt(Math.max(50*50,102*102-span*span))-3);
 const delta=hy-p.hip[1];p.hip=[0,hy];
 for(const k of ['head','sh','eF','hF','eB','hB'])p[k][1]+=delta;
 p.kF=joint(p.hip,p.fF,52,52,-1);p.kB=joint(p.hip,p.fB,52,52,-1);
 return {x,p};
}
function phone(g,x,y,charged=true){
 box(g,x-20,y-35,40,69,'#263a4a',7);box(g,x-15,y-29,30,53,charged?'#93c6ab':'#6e8796',3);
 if(charged){box(g,x-9,y-7,18,13,'#315a51',2);box(g,x+9,y-3,3,5,'#315a51',1);box(g,x-7,y-5,13,9,'#d4edd0',1);}
}
function firstVisitor(g,t,{x=1180,pose=null,expression='smile',charging=true}={}){
 const p=pose?copy(pose):copy(POSES.stand);
 if(!pose)arm(p,'hB',[7,-161],-1);
 const a=CAST.draw(g,'neighbor-01',{x,y:FLOOR,s:2.85,t,facing:-1,pose:p,expression,light:'home',breathing:false});
 const h=a.leftHand;
 if(charging)wire(g,[[h.x,h.y+31],[h.x,h.y+68],[1151,1140]],5);
 phone(g,h.x,h.y,charging);
 return a;
}
function fryer(g,cx,bottom,on=false){
 const x=cx-69.5,y=bottom-108;
 ellipse(g,cx,bottom+1,72,6,'rgba(22,29,35,.21)');
 box(g,x,y,139,108,'#2d424f',18);box(g,x+14,y+14,111,44,'#647a80',9);
 box(g,x+39,y+62,65,15,'#95a9a8',6);box(g,x+45,y+78,54,7,'#203944',3);
 circle(g,x+111,y+36,5,on?'#b5e5a7':'#3b5257');
}
function fryerCable(g,cx,bottom,socket=[1256,1141]){
 wire(g,[[cx-69,bottom-30],[cx-88,bottom-30],[cx-88,bottom-7],[socket[0],socket[1]]],5);
 box(g,socket[0]-6,socket[1]-5,12,10,'#3b4952',2);
}
function slippers(g){
 // Personal slippers remain on the floor, not on the moving treadmill.
 for(const x of [296,350]){
  ellipse(g,x,1543,27,11,'#61564f');box(g,x-24,1530,48,15,'#53788c',8);
  box(g,x-22,1528,18,13,'#90a3a5',6);
 }
}
function clock(g,hour,minute){
 const x=1612,y=675,r=57;
 circle(g,x,y,r+6,'#5b6668');circle(g,x,y,r,'#e1d8c4');circle(g,x,y,3,'#3d4951');
 for(let i=0;i<12;i++){const a=i*TAU/12;seg(g,[[x+Math.sin(a)*45,y-Math.cos(a)*45],[x+Math.sin(a)*51,y-Math.cos(a)*51]],3,'#56636a');}
 const a=hour*TAU/12+minute*TAU/720,b=minute*TAU/60;
 seg(g,[[x,y],[x+Math.sin(a)*27,y-Math.cos(a)*27]],6,'#39464d');
 seg(g,[[x,y],[x+Math.sin(b)*39,y-Math.cos(b)*39]],4,'#39464d');
 circle(g,x,y,4,'#39464d');
}
function pizza(g,x,y,angle=0,s=1){
 // A single triangular slice. Local y=0 is its center of mass.
 g.save();g.translate(x,y);g.rotate(angle);g.scale(s,s);
 poly(g,[[-45,-26],[45,-26],[0,48]],'#a56440');
 poly(g,[[-37,-20],[37,-20],[0,38]],'#e8c471');
 poly(g,[[-29,-18],[30,-18],[0,29]],'#d99d59');
 seg(g,[[-44,-29],[0,-36],[44,-29]],13,'#c78d55');
 for(const [a,b] of [[-17,-10],[16,-8],[0,14]])circle(g,a,b,7,'#ad5849');
 for(const [a,b] of [[-10,4],[11,10],[0,-16]])seg(g,[[a-3,b-2],[a+2,b+3]],3,'#778d61');
 g.restore();
}
function plate(g,x,y,rx=55){ellipse(g,x,y+3,rx,12,'#86796c');ellipse(g,x,y,rx,10,'#e9e0d0');ellipse(g,x,y,rx-8,6,'#c8c9bd');}
function fridgeWire(g){
 // Additional appliance power lead follows wall and counter, not an overlay arrow.
 wire(g,[[1256,1141],[1280,1170],[1496,1170],[1522,1190],[1522,1485],[1537,1485]],7);
 box(g,1250,1136,13,10,'#38474d',2);box(g,1530,1478,13,14,'#43565b',2);
}
function hero(g,t,{expression='smile',gesture=0,offer=0,look=[.5,.12]}={}){
 const p=plantedRun(t,HERO_S,690);
 // Reach the stomach or gesture while continuing the same planted run.
 if(gesture>0)arm(p,'hF',mix2(p.hF,[9,p.hip[1]-22],gesture),1);
 if(offer>0)arm(p,'hB',mix2(p.hB,[55,p.sh[1]+25],offer),1);
 return drawHero(g,{x:HERO_X,y:DECK,s:HERO_S,t,pose:p,breathing:false,expression,light:'home',look});
}
function room(g,t,opt={}){
 apartment(g,t,{visitors:false,showHero:false,doorOpen:opt.doorOpen??0,lit:true});
 clock(g,opt.midnight?0:8,opt.midnight?0:40);
 if(opt.midnight)fridgeWire(g);
 if(opt.slippers)slippers(g);
 if(opt.hero!==false)hero(g,t,opt);
}
const airCam=plan(ROOM,1.82,{x:1630,y:985,height:1770},{x:1435,y:987,height:1910});
registerShot('s009',{draw(g,t){view(g,airCam,t,g=>{
 const T=t+16.15;
 room(g,T,{doorOpen:.75*(1-smooth((t-.75)/.45))});
 firstVisitor(g,T);
 const walk=footstep(t,1850,1460,1.02,scale2,-1),x=walk.x,p=walk.p;
 let cx=x-88,bottom=1100+22*Math.sin(PI*cl(t/1.02))+52*smooth((t-.77)/.25);
 if(t>=1.02){cx=1375.5;bottom=1150;}
 const hold=t<1.02;
 if(hold){
  worldArm(p,'hF',[cx-51,bottom-41],x,FLOOR,scale2,-1,1);
  worldArm(p,'hB',[cx+48,bottom-37],x,FLOOR,scale2,-1,-1);
 }else{
  const u=smooth((t-1.04)/.48),back=smooth((t-1.62)/.20);
  p.sh=[8,p.sh[1]];p.head=[12,p.head[1]];
  const target=mix2([cx-64,bottom-30],[1256,1141],u);
  worldArm(p,'hF',mix2(target,[x-32,1205],back),x,FLOOR,scale2,-1,1);
  worldArm(p,'hB',mix2([cx+48,bottom-37],[x+16,1210],smooth((t-1.04)/.30)),x,FLOOR,scale2,-1,-1);
 }
 const a=CAST.draw(g,'neighbor-02',{x,y:FLOOR,s:2.75,facing:-1,pose:p,t:T,expression:t>1.62?'happy':'neutral',light:'home',breathing:false});
 fryer(g,cx,bottom,t>=1.58);
 if(t>=1.02){const q=t<1.58?[a.rightHand.x,a.rightHand.y]:[1256,1141];fryerCable(g,cx,bottom,q);}
 });}});
const group=plan(ROOM,4.22,{x:940,y:960,height:2400},{x:885,y:955,height:2290});
registerShot('s010',{draw(g,t){view(g,group,t,g=>{
 const T=t+17.97;
 room(g,T,{slippers:true,expression:'smile'});
 // Two customers and a waiting background extra, introduced after the
 // forty-minute time jump. Props remain anchored to the same counter.
 const extra=copy(POSES.relaxed);
 drawFigure(g,{x:1690,y:FLOOR-5,s:2.4,facing:-1,pose:extra,outfit:{head:'cap',top:'jersey',color:'#7a8796',headColor:'#536a7d',number:'3'},expr:'neutral',ink:'#2e3440',inkFar:'#53515a'});
 firstVisitor(g,T,{expression:'happy'});
 const p=copy(POSES.stand);const cx=1375.5;
 worldArm(p,'hF',[cx+30,1092],1460,FLOOR,scale2,-1,1);
 CAST.draw(g,'neighbor-02',{x:1460,y:FLOOR,s:2.75,facing:-1,pose:p,t:T,expression:'happy',light:'home',breathing:false});
 fryer(g,cx,1150,true);fryerCable(g,cx,1150);
 });}});
const close=plan(ROOM,1.22,{x:470,y:950,height:1450},{x:475,y:855,height:1150});
registerShot('s011',{draw(g,t){view(g,close,t,g=>{
 const T=t+22.19;
 room(g,T,{slippers:true,expression:t<.20?'smile':'worried',gesture:.28*smooth(t/.55),look:[.5,.16]});
 firstVisitor(g,T);fryer(g,1375.5,1150,true);fryerCable(g,1375.5,1150);
 });}});
const hungry=plan(ROOM,3.18,{x:470,y:965,height:1550},{x:660,y:990,height:1950});
registerShot('s012',{draw(g,t){view(g,hungry,t,g=>{
 const T=t+23.41,grip=.96*smooth(t/.65)*(1-.17*smooth((t-2.5)/.6));
 room(g,T,{slippers:true,expression:'worried',gesture:grip,look:[.75,.25]});
 firstVisitor(g,T);fryer(g,1375.5,1150,true);fryerCable(g,1375.5,1150);
 });}});
const swap=plan(ROOM,2.88,{x:850,y:975,height:2210},{x:905,y:970,height:2100});
registerShot('s013',{draw(g,t){view(g,swap,t,g=>{
 const T=t+26.59,plateX=1040,plateY=1147,x=1180,placed=t>=2.13;
 room(g,T,{slippers:true,expression:t<.6?'worried':'smile',gesture:.5*(1-smooth(t/.8)),offer:.9*smooth((t-.52)/.5)*(1-smooth((t-1.55)/.55)),look:[.8,.12]});
 fryer(g,1375.5,1150,true);fryerCable(g,1375.5,1150);
 plate(g,plateX,plateY);
 const p=copy(POSES.stand);arm(p,'hB',[7,-161],-1);
 const offer=1-smooth((t-1.38)/.75);
 const target=placed?mix2([plateX,plateY-23],[x-35,1225],smooth((t-2.13)/.35)):mix2([plateX,plateY-23],[x-145,1037],offer);
 worldArm(p,'hF',target,x,FLOOR,scale1,-1,1);
 const a=firstVisitor(g,T,{x,pose:p,expression:'happy'});
 if(placed)pizza(g,plateX,plateY-5,PI/2,.90);
 else pizza(g,a.rightHand.x-3,a.rightHand.y-3,lerp(PI/2,-.12,offer),.90);
 });}});
function midnightRoom(g,T,opt={}){
 room(g,T,{midnight:true,slippers:true,expression:'worried',gesture:opt.gesture??.36,look:[.8,.20],hero:opt.hero??true});
}
// Upper freezer is unchanged. The lower cavity occupies its original
// footprint; the projecting door rotates around the original right hinge.
function fridgeInterior(g,angle){
 const hinge=1681,left=1546,top=1104,bottom=1497,w=hinge-left,depth=Math.sin(angle);
 box(g,left,top,w,bottom-top,'#526970',7);
 box(g,left+8,top+9,w-16,bottom-top-18,'#d7ddd6',5);
 box(g,left+12,top+13,w-24,bottom-top-26,'#b9d5d3',3);
 for(const y of [1200,1300,1415]){box(g,left+12,y,w-24,9,'#819ca0',2);box(g,left+14,y-3,w-28,4,'#e2e5d8');}
 // A real slice on a plate, held by the middle shelf.
 plate(g,1612,1296,46);pizza(g,1612,1283,PI/2,.75);
 box(g,1559,1321,23,55,'#a3b7bb',5);box(g,1562,1314,17,9,'#6e8b91',2);
 box(g,1643,1426,21,61,'#aebd9d',5);box(g,1640,1420,26,8,'#8a9b78',2);
 const edge=hinge-w*Math.cos(angle),topEdge=top+14*depth,bottomEdge=bottom+12*depth;
 poly(g,[[hinge,top],[edge,topEdge],[edge,bottomEdge],[hinge,bottom]],'#a2b4b3');
 seg(g,[[hinge,top],[edge,topEdge],[edge,bottomEdge],[hinge,bottom]],5,'#758c92','butt');
 const hx=edge+15*Math.cos(angle),hy=1152+13*depth;
 box(g,hx-4,hy-30,8,63,'#5f747c',3);
 return [hx,hy];
}
function fridgeVisitor(g,t,angle,drawDoor){
 const x=1754,y=FLOOR,s=scale1,p=copy(POSES.stand);
 p.sh=[8,-169];p.head=[12,-203];
 const edge=1681-135*Math.cos(angle),hx=edge+15*Math.cos(angle),hy=1152+13*Math.sin(angle);
 worldArm(p,'hF',[hx,hy],x,y,s,-1,1);
 CAST.draw(g,'neighbor-01',{x,y,s:2.85,t,facing:-1,pose:p,expression:'neutral',light:'home',breathing:false});
 if(drawDoor)fridgeInterior(g,angle);
 // Draw the hand again only at the contact point: it is above the door,
 // not behind the projecting leaf; no additional limb.
 const hand=pos(p,'hF',x,y,s,-1);
 circle(g,hand[0],hand[1],12,'#24212c');
}
const powerCam=plan(ROOM,2.55,{x:790,y:1010,height:1870},{x:1440,y:1050,height:1690});
registerShot('s014',{draw(g,t){view(g,powerCam,t,g=>{
 const T=t+29.47;midnightRoom(g,T,{gesture:.40});
 // A visitor is already present near the fixed fridge, ready to open it.
 const p=copy(POSES.relaxed);
 CAST.draw(g,'neighbor-01',{x:1754,y:FLOOR,s:2.85,facing:-1,pose:p,t:T,expression:'neutral',light:'home',breathing:false});
 });}});
const fridgeHold=plan(ROOM,1.05,{x:1608,y:1110,height:1320});
const fridgeReturn=plan(ROOM,1.30,{x:1608,y:1110,height:1320},{x:800,y:1000,height:2140});
registerShot('s015',{draw(g,t){
 const moving=t>=1.05,cam=moving?fridgeReturn:fridgeHold,ct=moving?t-1.05:t;
 view(g,cam,ct,g=>{
  const T=t+32.02;midnightRoom(g,T,{gesture:.85});
  const angle=1.40*smooth(t/.38)*(1-smooth((t-1.18)/.68));
  // At zero angle use the already drawn original door; the cavity
  // never protrudes outside the fridge's original footprint.
  fridgeVisitor(g,T,angle,angle>.008);
 });
}});
const balconyCam=plan(FACADE,2.11,{x:540,y:960,height:1920},{x:540,y:910,height:1320});
registerShot('s016',{draw(g,t){view(g,balconyCam,t,g=>{
 exterior(g,true,t+34.37);
 // Right balcony at the middle occupied floor, with the same slab/rail
 // coordinates as the established facade. Feet stay on the slab.
 const s=.59*CAST.supporting['neighbor-01'].scale,y=1062;
 const walk=footstep(Math.min(t,.78),755,667,.78,s,-1),x=walk.x,p=walk.p;
 const lean=smooth((t-.66)/.65);
 p.sh[0]+=11*lean;p.head[0]+=20*lean;p.head[1]+=6*lean;
 worldArm(p,'hF',[x-19,1021],x,y,s,-1,1);
 CAST.draw(g,'neighbor-01',{x,y,s:.59,t,facing:-1,pose:p,expression:'smile',look:[.8,.05],light:'station',breathing:false,shadow:false});
 // Restore the actual foreground railing so the observer is behind it.
 const bx=654,by=855;
 box(g,bx-33,by+207,276,17,'#a5a6a1',4);
 for(let k=0;k<6;k++)box(g,bx-24+k*50,by+169,7,43,'#c1b9a7',3);
 box(g,bx-34,by+161,278,10,'#9c9a94',4);
 });}});
