// Native 2D transport-asset integration showcase. No generated images or 3D rendering.
import {E,registerShot,linGrad,alpha,poly,seg,circle,rng,clamp,lerp,rr} from '/engine/core.js';
import {createCameraPlan,sampleCamera,cameraLayer} from '/engine/camera-v2.js';
import {drawAsset,createAsset,assetAnchor} from '/engine/transport-assets.js';
import {drawHero} from '/engine/if-invers-cast.js';
const W=1920,H=1080;
const world={x:-1400,y:-1200,width:4720,height:3480};
const cam=(duration,from,to)=>createCameraPlan({world,duration,mode:'pan',from,to,fit:true,safeArea:{left:.04,right:.04,top:.04,bottom:.04}});
const plans={
 city:cam(4,{x:870,y:555,height:1080},{x:1120,y:555,height:1030}),
 road:cam(3.5,{x:855,y:570,height:810},{x:1090,y:575,height:790}),
 terminal:cam(3.5,{x:880,y:550,height:1080},{x:1080,y:540,height:1010}),
 takeoff:cam(4.5,{x:800,y:555,height:1080},{x:1190,y:410,height:1180}),
 sky:cam(2.5,{x:900,y:500,height:1020},{x:1070,y:480,height:1100}),
};
const soft=u=>{u=clamp(u);return u*u*(3-2*u)};
function rect(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
function cloud(g,x,y,s,opacity=.5){
 g.save();g.globalAlpha*=opacity;
 g.fillStyle='#dcc4b0';g.beginPath();g.ellipse(x,y,105*s,17*s,0,0,Math.PI*2);g.fill();
 g.beginPath();g.ellipse(x-43*s,y-13*s,48*s,21*s,0,0,Math.PI*2);g.fill();
 g.beginPath();g.ellipse(x+24*s,y-22*s,65*s,28*s,0,0,Math.PI*2);g.fill();g.restore();
}
function sky(g,t,dark=false){
 const pal=dark?['#253853','#587181','#d2a48d']:['#25364c','#677f8c','#d4ab90'];
 rect(g,0,0,E.W,E.H,linGrad(g,0,0,0,E.H,pal));
 const sunx=E.W*.78,suny=E.H*.26;g.fillStyle=alpha('#ffe2ae',.12);g.beginPath();g.arc(sunx,suny,100,0,Math.PI*2);g.fill();
 circle(g,sunx,suny,70,'#f3cfa0');
 for(let i=0;i<7;i++)cloud(g,(i*349+42+t*7)%(E.W+250)-100,E.H*(.13+(i%3)*.08),.8+(i%3)*.32,.24);
}
function horizon(g,camera,y=730){
 cameraLayer(g,camera,.22,g=>{
  const r=rng(39);for(let i=-6;i<16;i++){const x=i*195,h=80+r()*170;
   rect(g,x,y-h,152,h,'#647687');rect(g,x+18,y-h-9,110,9,'#6f7e89');}
 });
 cameraLayer(g,camera,.46,g=>{
  const r=rng(61);for(let i=-5;i<13;i++){const h=120+r()*190,x=i*257;rect(g,x,y-h,211,h,'#465d71');
  for(let a=0;a<3;a++)for(let b=0;b<5;b++)if(r()>.67)rect(g,x+25+b*35,y-h+25+a*38,14,11,'#ae9f92');}
 });
}
function urban(g,y){
 const colors=['#536879','#6a7280','#687b83','#4b6076'];
 for(let i=-4;i<10;i++){
  const id=i%3===0?'office':'apartment',x=i*335,scale=.95+(Math.abs(i)%3)*.16;
  drawAsset(g,id,{x,y,scale,seed:i+25,color:colors[(i+8)%4],lit:.25,shadow:false});
 }
}
function road(g,y){
 rect(g,-1800,y-22,5600,25,'#7a8489');rect(g,-1800,y+3,5600,10,'#e7b98b');
 rect(g,-1800,y+13,5600,390,linGrad(g,0,y,0,y+400,['#394858','#263440']));
 for(let i=-18;i<28;i++)rect(g,i*204,y+180,100,6,'#ddd4bb');
 rect(g,-1800,y+324,5600,13,'#90a2a4');
}
function vehicle(g,id,x,base,scale,travel,color,facing=1){
 return drawAsset(g,id,{x,y:base,scale,travel,facing,color});
}
function airport(g,t){
 drawAsset(g,'terminal',{x:710,y:700,scale:2.1,color:'#647483',lit:.25,seed:15,shadow:false});
 drawAsset(g,'control-tower',{x:1475,y:700,scale:1.3,color:'#5a6b79',lit:.35,shadow:false});
 rect(g,-1800,700,5600,430,linGrad(g,0,700,0,1130,['#69747b','#3e4a57']));
 for(let i=-14;i<22;i++){rect(g,i*215,934,128,7,'#d8ccb5');rect(g,i*215,1081,85,5,'#e7d7aa');}
 rect(g,-1800,892,5600,5,'#d2ad6e');rect(g,-1800,900,5600,3,'#a48965');
}
function groundedPlane(g,id,x,ground,scale,t,travel=0){
 return drawAsset(g,id,{x,y:ground-70*scale,scale,time:t,travel,rpm:id==='prop-plane'?1100:0,gear:1});
}
registerShot('city',{draw(g,t){
 const c=sampleCamera(plans.city,t,{width:E.W,height:E.H});sky(g,t);horizon(g,c,725);
 cameraLayer(g,c,1,g=>{
  urban(g,718);road(g,718);
  vehicle(g,'van',100+285*t,870,1.04,285*t,'#528c9d');
  vehicle(g,'sedan',1550-320*t,993,1.12,320*t,'#b97157',-1);
  vehicle(g,'city-bus',-510+245*t,870,1.18,245*t,'#5a8391');
 });
}});
registerShot('road',{draw(g,t){
 const c=sampleCamera(plans.road,t,{width:E.W,height:E.H});sky(g,t+4);horizon(g,c,725);
 cameraLayer(g,c,1,g=>{
  urban(g,715);road(g,715);
  vehicle(g,'city-bus',240+315*t,862,1.42,315*t,'#4d8293');
  vehicle(g,'van',1700-355*t,1001,1.16,355*t,'#788d8c',-1);
  drawHero(g,{x:560,y:707,s:.80,t,expression:'neutral',light:'station',pose:'stand'});
  vehicle(g,'sedan',-175+332*t,861,1.14,332*t,'#d0a06b');
 });
}});
registerShot('terminal',{draw(g,t){
 const c=sampleCamera(plans.terminal,t,{width:E.W,height:E.H});sky(g,t+7.5);horizon(g,c,700);
 cameraLayer(g,c,1,g=>{
  airport(g,t);
  groundedPlane(g,'business-jet',480,822,.92,t);
  groundedPlane(g,'airliner',1230,865,1.48,t);
  groundedPlane(g,'prop-plane',120+154*t,1010,.96,t,154*t);
  vehicle(g,'van',1450-155*t,1050,.65,155*t,'#a6b3b4',-1);
 });
}});
registerShot('takeoff',{draw(g,t){
 const c=sampleCamera(plans.takeoff,t,{width:E.W,height:E.H});sky(g,t+11);horizon(g,c,700);
 cameraLayer(g,c,1,g=>{
  airport(g,t);
  const u=clamp(t/4.5),travel=320*u+970*u*u,lift=soft((t-1.8)/2.7);
  const s=1.63,x=280+travel,ground=870,y=ground-70*s-500*lift,gear=1-soft((t-2.5)/1.45),rotation=-.19*soft((t-1.65)/1.2);
  // Ground shadow remains on the runway rather than following the airborne body.
  g.save();g.globalAlpha=.7*(1-.8*lift);g.fillStyle='#273544';g.beginPath();g.ellipse(x,ground+1,235*s*(1-.30*lift),12+12*lift,0,0,2*Math.PI);g.fill();g.restore();
  drawAsset(g,'airliner',{x,y,scale:s,travel,time:t,gear,rotation,shadow:false});
 });
}});
registerShot('sky',{draw(g,t){
 const c=sampleCamera(plans.sky,t,{width:E.W,height:E.H});sky(g,t+15.5,true);
 cameraLayer(g,c,.30,g=>{for(let i=-4;i<9;i++)cloud(g,i*333+30*t,800+(i%3)*38,1.9,.32);});
 cameraLayer(g,c,1,g=>{
  drawAsset(g,'business-jet',{x:370+95*t,y:330,scale:.56,gear:0,rotation:-.045,shadow:false,color:'#b9c5ce'});
  drawAsset(g,'airliner',{x:910+155*t,y:530-36*t,scale:1.95,gear:0,rotation:-.065,shadow:false});
 });
 cameraLayer(g,c,1.22,g=>{for(let i=-4;i<9;i++)cloud(g,i*425-72*t,970+(i%2)*32,2.5,.48);});
}});
