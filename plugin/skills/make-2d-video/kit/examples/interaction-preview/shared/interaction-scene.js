import {E,registerShot,linGrad,seg,circle,rr,shade,alpha} from '../../../engine/core.js';
import {POSES} from '../../../engine/rig2d.js';
import {groundedWalk} from '../../../engine/acting-v1.js';
import {heroGeometry} from '../../../engine/if-invers-cast.js';
import {createAsset,drawAsset} from '../../../engine/transport-assets.js';
import {assetBounds} from '../../../engine/scene-layout.js';
import {createSlidingPortal,portalAt,paintPortalBack,paintPortalFront,gripActor,seatActor,blendPose,smoothBeat,compileInteraction,sampleInteraction,drawInteraction} from '../../../engine/asset-interaction.js';
const world={x:-1800,y:-2000,width:5500,height:5800},fps=24;
const u=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)));
const q=(t,a,b)=>smoothBeat(u(t,a,b)),mix=(a,b,s)=>a+(b-a)*s;
function rect(g,x,y,w,h,c){if(w<=0||h<=0)return;g.fillStyle=c;g.fillRect(x,y,w,h);}
function rounded(g,x,y,w,h,r,c){rr(g,x,y,w,h,r);g.fillStyle=c;g.fill();}
function union(...bs){const x=Math.min(...bs.map(b=>b.x)),y=Math.min(...bs.map(b=>b.y));return {x,y,width:Math.max(...bs.map(b=>b.x+b.width))-x,height:Math.max(...bs.map(b=>b.y+b.height))-y};}
const actor=(x,y,s,t,pose=POSES.stand,facing=1)=>({x,y,s,t,pose,facing,breathing:false,shadow:false,expression:'neutral',light:'station'});
function walk(t,a,b,start,end,y,s){const w=groundedWalk(Math.max(0,Math.min(end-start,t-start)),{from:a,to:b,duration:end-start,scale:s,step:38,lift:14});return actor(w.x,y,s,t,w.pose,w.facing);}
function contact(t,a,control,start,press,release,end){const amount=t<press?u(t,start,press):t<=release?1:1-u(t,release,end);return amount>0?gripActor(a,control,amount):a;}
function phase(t,stages){return stages.find(([end])=>t<end)?.[1]??stages.at(-1)[1];}
function shadow(g,x,y,rx,ry){g.fillStyle='rgba(12,23,30,.23)';g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill();}
const floor1=780,s1=.95;
const door=createSlidingPortal({opening:{x:800,y:505,width:200,height:275},control:[820,640],handle:true,direction:-1,body:'#668c9c',edge:'#344957',inside:'#203641'});
function buildingEntry(t){
 const open=t<2.1?0:t<3?q(t,2.1,3):t<4.9?1:1-q(t,4.9,5.8),p=portalAt(door,open);
 const ph=phase(t,[[1.2,'approach'],[1.6,'reach'],[1.9,'press'],[2.1,'release'],[3,'opening'],[4.6,'enter'],[4.9,'inside'],[5.8,'closing'],[6,'inside']]);
 let a=t<1.2?walk(t,465,760,0,1.2,floor1,s1):actor(760,floor1,s1,t);
 if(t>=1.2&&t<2.1)a=contact(t,a,p.control,1.2,1.6,1.9,2.1);
 if(t>=3&&t<4.6)a=walk(t,760,900,3,4.6,floor1,s1);
 if(t>=4.6)a=actor(900,floor1,s1,t);
 const interior=t>=4.6,crossing=t>=3&&t<4.6,mask=t>=3?[{x:-1800,y:-1000,width:2600,height:3000},p.clear]:null;
 const bounds=union({x:430,y:490,width:610,height:302},heroGeometry(a).bounds);
 return {phase:ph,actor:a,support:interior?'inside':'ground',floor:floor1,open,portalId:'entry-door',portalGeometry:p,crossing,grip:t>=1.6&&t<=1.9?p.control:null,masks:mask,bounds,paint(g,paintActor){
  paintPortalBack(g,door,p);rect(g,805,520,190,248,'#253c49');
  for(let i=0;i<3;i++)rect(g,824+i*54,540,34,100,'#344e5a');
  rect(g,800,766,200,14,'#71838a');
  if(t<3){paintPortalFront(g,door,p);shadow(g,a.x,floor1,28,5);paintActor();}
  else{paintActor();paintPortalFront(g,door,p);}
 }};
}
const floor2=820,s2=1.15,seatX=880,seatY=floor2-72*s2,seatRoot=seatX+35*s2;
function chairSeat(t){
 const ph=phase(t,[[.45,'stand'],[1.55,'lower'],[2.55,'seated'],[3.65,'rise'],[4,'stand']]);
 const a=t<.45?actor(seatRoot,floor2,s2,t):t<1.55?seatActor({x:seatRoot,y:floor2,scale:s2,progress:u(t,.45,1.55),t}):t<2.55?seatActor({x:seatRoot,y:floor2,scale:s2,progress:1,t}):seatActor({x:seatRoot,y:floor2,scale:s2,progress:u(t,2.55,3.65),standUp:true,t});
 const settled=t>=1.55&&t<2.55;
 const bounds=union({x:seatX-96,y:floor2-210,width:165,height:220},heroGeometry(a).bounds);
 return {phase:ph,actor:a,support:settled?'seat':t>=.45&&t<3.65?'transition':'ground',floor:floor2,seat:[seatX,seatY],preventBelowSeat:true,bounds,paint(g,paintActor){
  shadow(g,seatX-10,floor2,105,11);rounded(g,seatX-84,floor2-207,28,202,9,'#755b50');
  rounded(g,seatX-73,floor2-198,23,117,6,'#ad896a');rect(g,seatX-67,seatY+11,14,floor2-seatY-11,'#604e47');rect(g,seatX+45,seatY+11,14,floor2-seatY-11,'#604e47');
  rounded(g,seatX-74,seatY,140,17,5,'#bf9e7c');paintActor();
 }};
}
const vanFloor=820,outerFloor=838,vs=2.15,hs=.90,baseX=1000;
function vanRide(t){
 const travel=330*q(t,5.7,8),vx=baseX+travel;
 const aVan=createAsset('van',{x:vx,y:vanFloor,scale:vs,color:'#5e8b99',travel,shadow:true});
 const portal=createSlidingPortal({opening:{x:vx-186*vs,y:vanFloor-122*vs,width:190*vs,height:88*vs},control:[vx-20*vs,vanFloor-67*vs],handle:true,direction:-1,body:'#5e8b99',edge:'#355964',inside:'#253c49',glass:true});
 const open=t<2.4?0:t<3.2?q(t,2.4,3.2):t<4.9?1:1-q(t,4.9,5.7),p=portalAt(portal,open),seat=[vx-100*vs,vanFloor-62*vs],rootY=seat[1]+72*hs;
 const ph=phase(t,[[1.5,'approach'],[1.9,'reach'],[2.2,'press'],[2.4,'release'],[3.2,'opening'],[4.4,'boarding'],[4.9,'seated'],[5.7,'closing'],[8,'drive']]);
 let a=t<1.5?walk(t,460,910,0,1.5,outerFloor,hs):actor(910,outerFloor,hs,t);
 if(t>=1.5&&t<2.4)a=contact(t,a,p.control,1.5,1.9,2.2,2.4);
 const boarding=t>=3.2&&t<4.4,seated=t>=4.4,progress=q(t,3.2,4.4);
 if(boarding){const bend=t<3.75?blendPose(POSES.stand,POSES.crouch,u(t,3.2,3.75)):blendPose(POSES.crouch,POSES.sit,u(t,3.75,4.4));a=actor(mix(910,seat[0],progress),mix(outerFloor,rootY,progress),hs,t,bend);}
 else if(seated)a=actor(seat[0],rootY,hs,t,POSES.sit);
 const mask=boarding?[{...p.opening,height:p.opening.height+(outerFloor+12-(p.opening.y+p.opening.height))*(1-progress)}]:seated?[p.opening]:null;
 const bounds=union(assetBounds(aVan),heroGeometry(a).bounds,{x:vx-470,y:vanFloor-300,width:940,height:outerFloor-vanFloor+306});
 return {phase:ph,actor:a,support:seated?'seat':boarding?'transition':'ground',floor:outerFloor,seat:seated?seat:null,open,portalId:'van-sliding-door',portalGeometry:p,crossing:boarding,moving:t>5.7,travel,grip:t>=1.9&&t<=2.2?p.control:null,cabin:seated,masks:mask,bounds,paint(g,paintActor){
  drawAsset(g,aVan);paintPortalBack(g,portal,p);
  g.save();g.beginPath();g.rect(p.opening.x,p.opening.y,p.opening.width,p.opening.height);g.clip();
  rounded(g,seat[0]-45,seat[1]-76,20,84,5,'#53636c');rounded(g,seat[0]-36,seat[1],94,13,4,'#87969b');rect(g,seat[0]-28,seat[1]+13,8,30,'#4a5b64');g.restore();
  if(boarding||seated){paintActor();paintPortalFront(g,portal,p);}
  else{paintPortalFront(g,portal,p);shadow(g,a.x,outerFloor,28,5);paintActor();}
 }};
}
const specs={entry:{id:'entry',world,duration:6,fps,floor:floor1,minHeight:500,evaluate:buildingEntry},seat:{id:'seat',world,duration:4,fps,floor:floor2,minHeight:420,evaluate:chairSeat},boarding:{id:'boarding',world,duration:8,fps,floor:outerFloor,minHeight:730,evaluate:vanRide}};
export const INTERACTION_SHOTS=Object.freeze(Object.fromEntries(Object.entries(specs).map(([id,s])=>[id,s.duration])));
const cache=new Map();
export function interactionPlan(id,v){const key=id+':'+v.width+':'+v.height;if(!specs[id])throw Error('Unknown interaction shot');if(!cache.has(key))cache.set(key,compileInteraction(specs[id],v));return cache.get(key);}
export function interactionSample(id,t,v){return sampleInteraction(interactionPlan(id,v),t);}
function entrySurface(g){
 rect(g,-2200,-2200,6500,2980,linGrad(g,0,200,0,780,['#3e5969','#73858a']));
 for(let i=-9;i<13;i++){const x=i*320+100;rounded(g,x,230,240,172,4,'#364e60');rect(g,x+10,240,220,152,'#81969a');rect(g,x+110,240,8,152,'#465d69');rect(g,x+10,310,220,7,'#465d69');}
 rect(g,-2200,470,6500,10,'#89989a');rect(g,-2200,766,6500,14,'#4f6570');rect(g,-2200,780,6500,3200,'#778486');
 for(let i=-14;i<25;i++)seg(g,[[i*180,780],[i*240,1800]],2,'#637477');rect(g,-2200,945,6500,9,'#d0b79a');
}
function seatSurface(g){
 rect(g,-2200,-2200,6500,2960,linGrad(g,0,200,0,760,['#3a505b','#7d9190']));
 rounded(g,700,270,400,247,6,'#536977');rect(g,714,284,372,219,linGrad(g,714,284,714,503,['#a4b4ba','#e0c7a4']));rect(g,895,284,8,219,'#617c84');
 rect(g,-2200,748,6500,12,'#a38f7b');rect(g,-2200,760,6500,3200,'#6b706d');
 for(let i=-14;i<25;i++)seg(g,[[i*200,760],[i*270,2300]],2,'#5c6564');
 rounded(g,660,805,460,39,9,'#897b6d');
}
function vanSurface(g){
 rect(g,-2200,-2200,6500,2800,'#5e7584');
 for(let i=-13;i<24;i++){const x=i*230;rect(g,x,255,180,250,'#536b79');for(let j=0;j<4;j++)rect(g,x+13+j*41,280,29,120,'#8a9b9e');}
 rect(g,-2200,590,6500,85,'#7e8c8c');rect(g,-2200,668,6500,10,'#d7c3a1');rect(g,-2200,678,6500,3300,linGrad(g,0,678,0,1800,['#425765','#283945']));
 for(let i=-14;i<29;i++)rect(g,i*230,940,105,6,'#c6c3ae');
}
export function registerInteractionPreview(){for(const id of Object.keys(specs))registerShot(id,{draw(g,t){rect(g,0,0,E.W,E.H,'#5e7584');const plan=interactionPlan(id,{width:E.W,height:E.H});drawInteraction(g,plan,t,{drawSurface:id==='entry'?entrySurface:id==='seat'?seatSurface:vanSurface});}});}
