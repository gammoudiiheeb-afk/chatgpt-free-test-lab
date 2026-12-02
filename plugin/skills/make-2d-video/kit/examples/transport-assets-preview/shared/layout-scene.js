// One source of truth for both the geometry preflight and the native renderer.
import {E,registerShot,linGrad,alpha,seg,circle,rng,clamp} from '../../../engine/core.js';
import {createCameraPlan,sampleCamera,cameraLayer} from '../../../engine/camera-v2.js';
import {createLayoutItem,compileLayout,layoutAsset,drawLayout} from '../../../engine/scene-layout.js';
import {drawHero,heroGeometry} from '../../../engine/if-invers-cast.js';
import {groundedWalk} from '../../../engine/acting-v1.js';
const world={x:-2400,y:-1200,width:6800,height:3480};
const pan=(duration,from,to)=>createCameraPlan({world,duration,mode:'pan',from,to,fit:true,safeArea:{left:.04,right:.04,top:.04,bottom:.04}});
const plans={
 city:pan(4,{x:870,y:555,height:1080},{x:1120,y:555,height:1080}),
 road:pan(3.5,{x:860,y:560,height:1100},{x:1080,y:560,height:1100}),
 terminal:pan(3.5,{x:890,y:550,height:1080},{x:1070,y:550,height:1080}),
 takeoff:pan(4.5,{x:810,y:540,height:1080},{x:1190,y:420,height:1180}),
 sky:pan(2.5,{x:900,y:500,height:1020},{x:1070,y:480,height:1100}),
};
const zone=(id,layer,allowedKinds,anchorY,extra={})=>({id,layer,allowedKinds,anchorY,...extra});
const streets=compileLayout({id:'city-street',visualGap:12,zones:[
 zone('architecture',10,['building'],[600,600],{occlusion:'background',minGap:36}),
 zone('walkway',20,['character','prop','furniture'],[648,678],{minGap:28}),
 zone('road-far',30,['vehicle'],[850,850],{minGap:85}),
 zone('road-near',40,['vehicle'],[1025,1025],{minGap:85}),
]});
const apron=compileLayout({id:'airport-apron',visualGap:12,zones:[
 zone('architecture',10,['building'],[600,600],{occlusion:'background',minGap:42}),
 zone('parking',20,['aircraft'],[780,780],{minGap:110}),
 zone('taxiway',30,['vehicle','aircraft'],[980,980],{minGap:120}),
]});
const runway=compileLayout({id:'airport-runway',visualGap:12,zones:[
 zone('architecture',10,['building'],[600,600],{occlusion:'background',minGap:42}),
 zone('runway',20,['aircraft'],[860,860],{minGap:110}),
 zone('airspace',30,['aircraft'],[-850,900],{support:'air'}),
]});
const airborne=compileLayout({id:'sky',visualGap:16,zones:[
 zone('air-far',20,['aircraft'],[150,330],{support:'air'}),
 zone('air-near',30,['aircraft'],[450,620],{support:'air'}),
]});
const soft=u=>{u=clamp(u);return u*u*(3-2*u);};
function rect(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
function cloud(g,x,y,s,opacity=.5){
 g.save();g.globalAlpha*=opacity;g.fillStyle='#dcc4b0';
 for(const [dx,dy,w,h] of [[0,0,105,17],[-43,-13,48,21],[24,-22,65,28]]){g.beginPath();g.ellipse(x+dx*s,y+dy*s,w*s,h*s,0,0,Math.PI*2);g.fill();}
 g.restore();
}
function sky(g,t,dark=false){
 const pal=dark?['#253853','#587181','#d2a48d']:['#25364c','#677f8c','#d4ab90'];
 rect(g,0,0,E.W,E.H,linGrad(g,0,0,0,E.H,pal));const sunx=E.W*.78,suny=E.H*.26;
 circle(g,sunx,suny,100,alpha('#ffe2ae',.12));circle(g,sunx,suny,70,'#f3cfa0');
 for(let i=0;i<7;i++)cloud(g,(i*349+42+t*7)%(E.W+250)-100,E.H*(.13+(i%3)*.08),.8+(i%3)*.32,.24);
}
function horizon(g,camera,y=600){
 cameraLayer(g,camera,.22,g=>{const r=rng(39);for(let i=-8;i<18;i++){const x=i*195,h=80+r()*170;rect(g,x,y-h,152,h,'#647687');rect(g,x+18,y-h-9,110,9,'#6f7e89');}});
 cameraLayer(g,camera,.46,g=>{const r=rng(61);for(let i=-7;i<16;i++){const h=120+r()*190,x=i*257;rect(g,x,y-h,211,h,'#465d71');for(let a=0;a<3;a++)for(let b=0;b<5;b++)if(r()>.67)rect(g,x+25+b*35,y-h+25+a*38,14,11,'#ae9f92');}});
}
function cityBuildings(){
 const colors=['#536879','#6a7280','#687b83','#4b6076'];
 return Array.from({length:14},(_,j)=>{const i=j-4,id=i%3===0?'office':'apartment';return layoutAsset('building-'+j,id,'architecture',{x:i*410,y:600,scale:.96+(Math.abs(i)%3)*.15,seed:i+25,color:colors[(i+8)%4],lit:.25,shadow:false});});
}
function streetSurface(g){
 rect(g,-2800,600,7600,108,linGrad(g,0,600,0,708,['#79878a','#657478']));
 for(let i=-16;i<24;i++)seg(g,[[i*230,600],[i*230+15,708]],2,'#68777b');
 rect(g,-2800,700,7600,10,'#d5c3a0');
 rect(g,-2800,710,7600,490,linGrad(g,0,710,0,1200,['#394858','#263440']));
 for(let i=-22;i<32;i++)rect(g,i*210,880,105,5,'#ded6c1');
 rect(g,-2800,1060,7600,8,'#a6aba1');
}
function airportBuildings(){
 return [
 layoutAsset('terminal','terminal','architecture',{x:650,y:600,scale:1.90,color:'#647483',lit:.25,seed:15,shadow:false}),
 layoutAsset('tower','control-tower','architecture',{x:1510,y:600,scale:1.15,color:'#5a6b79',lit:.35,shadow:false}),
 ];
}
function airportSurface(g){
 rect(g,-2800,600,7600,650,linGrad(g,0,600,0,1250,['#69747b','#3e4a57']));
 rect(g,-2800,801,7600,4,'#cbb389');rect(g,-2800,813,7600,3,'#9b865f');
 for(let i=-20;i<32;i++){rect(g,i*215,924,128,6,'#d8ccb5');rect(g,i*215,1065,85,5,'#e7d7aa');}
}
function roadItem(id,kind,zone,x,y,scale,travel,color,facing=1){
 return layoutAsset(id,kind,zone,{x,y,scale,travel,facing,color});
}
function parked(id,kind,zone,x,ground,scale,t,travel=0){
 return layoutAsset(id,kind,zone,{x,y:ground-70*scale,scale,time:t,travel,rpm:kind==='prop-plane'?980:0,gear:1});
}
function hero(t){
 const walk=groundedWalk(t,{from:580,to:750,duration:3.5,scale:.88,step:38,lift:17});
 const o={x:walk.x,y:662,s:.88,t,expression:'neutral',light:'station',pose:walk.pose,facing:walk.facing,breathing:false};
 const geo=heroGeometry(o);
 return createLayoutItem({id:'hero',kind:'character',zone:'walkway',anchor:[o.x,o.y],bounds:geo.bounds,contacts:geo.feet.map(p=>[p.x,p.y]),protected:true,paint:g=>drawHero(g,o)});
}
export const SHOT_DURATIONS=Object.freeze({city:4,road:3.5,terminal:3.5,takeoff:4.5,sky:2.5});
export function sampleLayoutShot(id,t,viewport={width:E.W,height:E.H}){
 if(!Object.hasOwn(plans,id)||!Number.isFinite(t)||t<0||t>SHOT_DURATIONS[id]+1e-6)throw new RangeError('Invalid layout shot/time');
 const camera=sampleCamera(plans[id],t,viewport);let layout,items,drawSurface,offset=0;
 if(id==='city'){
  layout=streets;items=[...cityBuildings(),
   roadItem('van','van','road-far',420+240*t,850,.94,240*t,'#528c9d'),
   roadItem('sedan','sedan','road-near',1600-290*t,1025,1.0,290*t,'#b97157',-1),
   roadItem('bus','city-bus','road-far',-260+240*t,850,.96,240*t,'#5a8391')];drawSurface=streetSurface;
 }else if(id==='road'){
  layout=streets;offset=4;items=[...cityBuildings(),
   roadItem('bus','city-bus','road-far',980+180*t,850,.96,180*t,'#4d8293'),
   roadItem('van','van','road-near',1680-270*t,1025,1.0,270*t,'#788d8c',-1),
   hero(t),
   roadItem('sedan','sedan','road-far',200+180*t,850,.95,180*t,'#d0a06b')];drawSurface=streetSurface;
 }else if(id==='terminal'){
  layout=apron;offset=7.5;items=[...airportBuildings(),
   parked('jet','business-jet','parking',410,780,.80,t),
   parked('airliner','airliner','parking',1280,780,.96,t),
   parked('prop-plane','prop-plane','taxiway',170+180*t,980,.82,t,180*t),
   roadItem('service-van','van','taxiway',1660-95*t,980,.52,95*t,'#a6b3b4',-1)];drawSurface=airportSurface;
 }else if(id==='takeoff'){
  layout=runway;offset=11;const u=clamp(t/4.5),travel=320*u+970*u*u,lift=soft((t-1.8)/2.7),s=1.63,x=280+travel,ground=860,y=ground-70*s-500*lift,gear=1-soft((t-2.5)/1.45),rotation=-.19*soft((t-1.8)/1.2),flying=t>1.8;
  items=[...airportBuildings(),layoutAsset('airliner','airliner',flying?'airspace':'runway',{x,y,scale:s,travel,time:t,gear,rotation,shadow:false},{support:flying?'air':'ground'})];
  drawSurface=g=>{airportSurface(g);g.save();g.globalAlpha=.7*(1-.8*lift);g.fillStyle='#273544';g.beginPath();g.ellipse(x,ground+1,235*s*(1-.30*lift),12+12*lift,0,0,2*Math.PI);g.fill();g.restore();};
 }else{
  layout=airborne;offset=15.5;items=[
   layoutAsset('distant-jet','business-jet','air-far',{x:370+95*t,y:205,scale:.45,gear:0,rotation:-.045,shadow:false,color:'#b9c5ce'},{support:'air'}),
   layoutAsset('airliner','airliner','air-near',{x:910+155*t,y:590-32*t,scale:1.65,gear:0,rotation:-.065,shadow:false},{support:'air'})];
 }
 return {layout,items,camera,drawSurface,offset};
}
export function registerTransportPreview(){
 for(const id of Object.keys(SHOT_DURATIONS))registerShot(id,{draw(g,t){
  const s=sampleLayoutShot(id,t);
  sky(g,t+s.offset,id==='sky');
  if(id==='sky')cameraLayer(g,s.camera,.30,g=>{for(let i=-4;i<9;i++)cloud(g,i*333+30*t,800+(i%3)*38,1.9,.32);});
  else horizon(g,s.camera,600);
  drawLayout(g,s.layout,s.items,s.camera,{drawSurface:s.drawSurface});
  if(id==='sky')cameraLayer(g,s.camera,1.22,g=>{for(let i=-4;i<9;i++)cloud(g,i*425-72*t,970+(i%2)*32,2.5,.48);});
 }});
}
