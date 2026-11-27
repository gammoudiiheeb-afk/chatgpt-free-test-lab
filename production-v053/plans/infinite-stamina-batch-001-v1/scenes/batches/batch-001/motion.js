// Infinite Stamina batch 001. Only the six unimplemented IDs are registered here.
// The approved s001 and s006 remain in style-samples.js. Shared sets retain the
// same cast, camera, positions and default palette; optional controls animate props.
import {E, registerShot, seg, circle, ring, linGrad, poly} from '/engine/core.js';
import {POSES,drawFigure} from '/engine/rig2d.js';
import {createCameraPlan} from '/engine/camera-v2.js';
import {drawHero,CAST} from '../../cast.js';
import {STREET,FACADE,ROOM,FINISH_X,view,plan,track,exterior,apartment,runner,plantedRun,box} from '../../sets/stamina.js';
const PI=Math.PI,TAU=PI*2,cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,u)=>a+(b-a)*u;
const smooth=u=>{u=cl(u);return u*u*(3-2*u)};
const xy=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u)];
const poseCopy=p=>Object.fromEntries(Object.entries(p).map(([k,v])=>[k,[...v]]));
const blend=(a,b,u)=>Object.fromEntries(Object.keys(a).map(k=>[k,xy(a[k],b[k],u)]));
function joint(a,b,L1,L2,side=1){
  const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.max(.001,Math.hypot(dx,dy));
  const ang=Math.atan2(dy,dx)+side*Math.acos(cl((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1));
  return [a[0]+L1*Math.cos(ang),a[1]+L1*Math.sin(ang)];
}
function legs(p){p.kF=joint(p.hip,p.fF,52,52,-1);p.kB=joint(p.hip,p.fB,52,52,-1);return p;}
function reach(p,hand,target,side=1){const elbow=hand==='hF'?'eF':'eB';p[hand]=target;p[elbow]=joint(p.sh,target,40,39,side);return p;}
function gradient(g,x,y,w,h,a,b){box(g,x,y,w,h,linGrad(g,x,y,x,y+h,[a,b]));}
function ellipse(g,x,y,rx,ry,c){g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fill();}
const captionSafe={top:.18,bottom:.12,left:.08,right:.12};
function follow(duration,x0,speed,height,y=510,bodyHeight=960,bodyWidth=420){
 return createCameraPlan({world:STREET,duration,mode:'follow',height,targets:[{id:'runner',keyframes:[{t:0,x:x0-bodyWidth/2,y,width:bodyWidth,height:bodyHeight},{t:duration,x:x0+duration*speed-bodyWidth/2,y,width:bodyWidth,height:bodyHeight}]}],safeArea:captionSafe,composition:{x:.46,y:.56,lookRoom:.05,facing:1},smoothing:0,lookAhead:.07});
}
// Marathon: the runner continues the exact world velocity from s001.
const marathonD=1.76,marathonX=180+690*2.05,marathonV=690;
const finishCam=follow(marathonD,marathonX,marathonV,2120);
registerShot('s002',{draw(g,t){
 const x=marathonX+marathonV*t,global=t+2.05;
 view(g,finishCam,t,g=>{
  track(g,global,x,{beforeHero:g=>{
    for(let i=0;i<2;i++){
      const s=2.7-i*.25,xx=marathonX-245-i*210+(365+i*28)*t;
      drawFigure(g,{x:xx,y:1374-i*64,s,pose:plantedRun(global+i*.21,s,365+i*28),outfit:{top:'jersey',color:i?'#67889a':'#8d8f64',number:String(i+6)},expr:'determined',ink:'#2e3440',inkFar:'#53515a'});
    }
    g.save();g.font='800 44px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f6ead3';g.fillText('FINISH',FINISH_X,795);g.restore();
   },afterHero:g=>{
    const a=FINISH_X-165,b=FINISH_X+165,y=1153,hit=(x+60>=FINISH_X);
    if(!hit){seg(g,[[a,y],[FINISH_X,y+9],[b,y]],13,'#edddd1');}
    else{
      const u=cl((x+60-FINISH_X)/250),tipA=FINISH_X-110*u,tipB=FINISH_X+125*u;
      seg(g,[[a,y],[a+95,y+80*u],[tipA,y+34+128*u]],13,'#edddd1');
      seg(g,[[b,y],[b-66,y+61*u],[tipB,y+26+104*u]],13,'#edddd1');
    }
   }});
 });
}});
// City: the bus travels in its own traffic lane at a lower constant speed.
function city(g,t,x){
 gradient(g,-1800,-240,8200,2400,'#92bdd7','#e2dfc8');
 for(let i=-10;i<45;i++){
  const bx=i*220,h=260+(Math.abs(i*91)%310);
  box(g,bx,1040-h,192,h,i%2?'#9eb8be':'#bcced0',4);
  box(g,bx-4,1038-h,200,13,'#809eaa',3);
  for(let r=0;r<Math.floor((h-60)/78);r++)for(let c=0;c<3;c++)box(g,bx+22+c*54,1063-h+r*78,29,45,'#d3e0dc',3);
  box(g,bx+23,950,146,88,i%2?'#728c9b':'#94a5a1',5);
 }
 box(g,-1800,1037,8200,65,'#778c90');
 box(g,-1800,1102,8200,290,'#5d6c74');
 for(let i=-10;i<40;i++)box(g,i*225,1318,118,9,'#d5d4b9',3);
 box(g,-1800,1384,8200,22,'#c8bfaa');box(g,-1800,1406,8200,754,'#b4aaa0');
 for(let i=-10;i<42;i++)seg(g,[[i*225,1406],[i*225-110,2160]],4,'#938e86');
 seg(g,[[-1800,1560],[6400,1560]],5,'#d1c8b8');
 const bx=450-350+230*t,by=1003,bw=790;
 ellipse(g,bx+bw/2,1334,bw*.53,22,'rgba(23,32,40,.26)');
 box(g,bx,by,bw,303,'#456d7c',32);box(g,bx+10,by+12,bw-20,178,'#c4d7d6',23);
 box(g,bx+12,by+191,bw-24,40,'#e5c995',3);
 for(let i=0;i<5;i++){box(g,bx+28+i*116,by+27,101,132,'#728c9b',7);box(g,bx+35+i*116,by+34,10,116,'#9db6bb',2);}
 box(g,bx+625,by+26,140,172,'#536e82',9);
 seg(g,[[bx+695,by+26],[bx+695,by+198]],7,'#aec4c7');
 box(g,bx+760,by+219,21,31,'#f3da9c',5);box(g,bx+5,by+223,19,33,'#ad6f60',5);
 for(const wx of [bx+160,bx+635]){
  circle(g,wx,1290,55,'#28353e');circle(g,wx,1290,31,'#98a6ac');ring(g,wx,1290,25,5,'#53656f');
  for(let k=0;k<5;k++){const a=t*230/55+k*TAU/5;seg(g,[[wx,1290],[wx+Math.cos(a)*21,1290+Math.sin(a)*21]],5,'#53656f');}
 }
 runner(g,x,1500,t+3.81,3.8,'smile');
}
const cityCam=follow(2.94,450,690,2020,580,925,420);
registerShot('s003',{draw(g,t){view(g,cityCam,t,g=>city(g,t,450+690*t));}});
// Same exact facade and camera pose as s006. Only illuminated surfaces change.
const blackCam=plan(FACADE,1.86,{x:540,y:960,height:1920});
registerShot('s004',{draw(g,t){view(g,blackCam,t,g=>{
 const lit=t<.74 || (t>=.80&&t<.87); exterior(g,false,t,{allLit:lit});
 });}});
// Causal connection on the existing treadmill: contact, release, two planted
// repositioning steps on the deck, then belt/generator motion and lamp power.
const scale=3.8,deck=1450,startX=655,port=[782,1412],leftFoot=615,rightFoot=695;
const low=legs({head:[10,-116],sh:[6,-82],hip:[0,-32],eF:[21,-48],hF:[23,-18],eB:[-18,-50],hB:[-10,-20],kF:[0,0],fF:[(leftFoot-startX)/scale,0],kB:[0,0],fB:[(rightFoot-startX)/scale,0]});
const standing=legs({...poseCopy(POSES.stand),fF:low.fF.slice(),fB:low.fB.slice()});
const setupCam=plan(ROOM,2.22,{x:758,y:1040,height:1810},{x:559,y:1000,height:1880});
function connect(g,t){
 let p,x=startX,plug=null;
 if(t<.49){
  p=poseCopy(low);const u=smooth(t/.38),target=xy([23,-18],[(port[0]-x)/scale,(port[1]-deck)/scale],u);
  reach(p,'hF',target,1);plug=[x+target[0]*scale,deck+target[1]*scale];
 }else if(t<.71){
  const end=reach(poseCopy(low),'hF',[(port[0]-x)/scale,(port[1]-deck)/scale],1);
  p=legs(blend(end,standing,smooth((t-.49)/.22)));
 }else if(t<1.23){
  const step=(t-.71)/.26,first=step<1,u=cl(first?step:step-1),e=smooth(u);
  const feet=first?[[leftFoot,0],[mix(rightFoot,480,e),-75*Math.sin(PI*u)]]:[[mix(leftFoot,420,e),-75*Math.sin(PI*u)],[480,0]];
  x=(feet[0][0]+feet[1][0])/2;
  p=poseCopy(POSES.stand);p.hip=[0,-92];p.sh=[0,-166];p.head=[3,-200];
  p.fF=[(feet[0][0]-x)/scale,feet[0][1]/scale];p.fB=[(feet[1][0]-x)/scale,feet[1][1]/scale];legs(p);
  p.eF=[18,-132];p.hF=[27,-102];p.eB=[-12,-135];p.hB=[-22,-107];
 }else{
  x=450;p=plantedRun(t-1.23,scale,690);
  if(t<1.38){const end=legs({...poseCopy(POSES.stand),fF:[-30/scale,0],fB:[30/scale,0]});p=legs(blend(end,p,smooth((t-1.23)/.15)));}
 }
 const powerTime=Math.max(0,t-1.23),lit=t>=1.34;
 apartment(g,t,{visitors:false,lit,showHero:false,powerTime,plug});
 drawHero(g,{x,y:deck,s:scale,t,pose:p,breathing:false,expression:t<1.34?'thinking':'smile',light:'home',look:t<.49?[.6,.55]:[.4,.05]});
}
registerShot('s005',{draw(g,t){view(g,setupCam,t,g=>connect(g,t));}});
// The original hinged entrance stays in place. The visitor taps the partly
// opened leaf, then draws the hand away as the opening widens.
const doorCam=plan(ROOM,1.04,{x:1745,y:1000,height:1650});
const personScale=2.85*.94;
registerShot('s007',{draw(g,t){view(g,doorCam,t,g=>{
 const doorOpen=.18+.45*smooth((t-.64)/.4),doorLeft=2060-315*Math.cos(doorOpen);
 apartment(g,t+13.47,{visitors:false,doorOpen});
 const x=1695,y=1510,p=poseCopy(POSES.stand);
 const tap= t<.56 ? Math.pow(Math.sin(2*PI*t/.56),2) : 1-smooth((t-.56)/.24);
 const contact=[(doorLeft+32-x)/personScale,(1050-y)/personScale];
 reach(p,'hF',xy([25,-143],contact,tap),1);
 CAST.draw(g,'neighbor-01',{x,y,s:2.85,t,facing:1,pose:p,expression:'smile',light:'home',breathing:false});
 });}});
// Charging: same visitor, held phone and cable remain attached to their
// respective wrists; plug is physically placed in a fixed power-strip socket.
const chargeCam=plan(ROOM,1.64,{x:828,y:970,height:2190},{x:857,y:945,height:2130});
registerShot('s008',{draw(g,t){view(g,chargeCam,t,g=>{
 apartment(g,t+14.51,{visitors:false});
 const x=1180,y=1510,s=personScale,socket=[1151,1140],p=poseCopy(POSES.stand);
 reach(p,'hB',[7,-161],-1);
 const connect=smooth((t-.08)/.66),target=[(x-socket[0])/s,(socket[1]-y)/s];
 const held=xy([33,-117],target,connect),released=xy(target,[13,-105],smooth((t-.85)/.30));
 reach(p,'hF',t<.85?held:released,1);
 const a=CAST.draw(g,'neighbor-01',{x,y,s:2.85,t,facing:-1,pose:p,expression:t>.74?'happy':'neutral',light:'home',breathing:false});
 const hand=a.leftHand,plug=t<.74?[a.rightHand.x,a.rightHand.y]:socket;
 seg(g,[[hand.x,hand.y+31],[hand.x,hand.y+70],[plug[0]-14,plug[1]+24],[plug[0],plug[1]]],6,'#443a3b');
 box(g,plug[0]-7,plug[1]-5,14,10,'#3b4952',2);
 box(g,hand.x-20,hand.y-35,40,69,'#263a4a',7);box(g,hand.x-15,hand.y-29,30,53,t>.74?'#93c6ab':'#6e8796',3);
 if(t>.74){box(g,hand.x-9,hand.y-7,18,13,'#315a51',2);box(g,hand.x+9,hand.y-3,3,5,'#315a51',1);box(g,hand.x-7,hand.y-5,Math.min(14,6+6*(t-.74)),9,'#d4edd0',1);}
 });}});
