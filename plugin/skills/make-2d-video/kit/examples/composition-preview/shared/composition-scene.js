// Semantic staging candidates, not hand-picked output coordinates. Same source for both aspects.
import {E,registerShot,linGrad,seg,circle,rr,alpha,poly} from '../../../engine/core.js';
import {compileLayout,layoutAsset,createLayoutItem} from '../../../engine/scene-layout.js';
import {solveComposition,drawComposition,sampleComposition} from '../../../engine/adaptive-composition.js';
import {drawHero,heroGeometry} from '../../../engine/if-invers-cast.js';
import {groundedWalk} from '../../../engine/acting-v1.js';
const zone=(id,layer,kinds,y,extra={})=>({id,layer,allowedKinds:kinds,anchorY:[y,y],...extra});
const world={x:-1400,y:-1200,width:4400,height:3000};
const layoutStreet=compileLayout({id:'street-composition',visualGap:12,zones:[
 zone('facade',10,['building'],610,{occlusion:'background'}),
 zone('walkway',20,['character'],660),zone('traffic',30,['vehicle'],920)
]});
const layoutRoom=compileLayout({id:'interior-composition',visualGap:12,zones:[
 zone('floor',20,['character','furniture','prop'],780,{minGap:28})
]});
const layoutAirport=compileLayout({id:'apron-composition',visualGap:12,zones:[
 zone('architecture',10,['building'],600,{occlusion:'background'}),
 zone('apron',20,['aircraft'],920,{minGap:100}),zone('service',30,['vehicle'],1140)
]});
function rect(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
function rounded(g,x,y,w,h,r,c){rr(g,x,y,w,h,r);g.fillStyle=c;g.fill();}
const choices=(zone,y,xs)=>xs.map(x=>({zone,y,x}));
function actor(id,zone,y,xs,scales,{walk=100}={}){
 return {id,role:'subject',positions:choices(zone,y,xs),scales,preferredScale:1.15,size:{target:.33,min:.16,max:.66},
 build({x,y,scale,t,zone}){const motion=groundedWalk(t,{from:x,to:x+walk,duration:4,scale,step:38,lift:15});
 const o={x:motion.x,y,s:scale,t,pose:motion.pose,facing:motion.facing,breathing:false,expression:'neutral',light:'station'},geo=heroGeometry(o);
 return createLayoutItem({id,kind:'character',zone,anchor:[o.x,y],bounds:geo.bounds,contacts:geo.feet.map(p=>[p.x,p.y]),protected:true,paint:g=>drawHero(g,o)});}};
}
function asset(id,role,kind,zone,y,xs,scales,opts={}){
 return {id,role,positions:choices(zone,y,xs),scales,preferredScale:opts.preferredScale??1,size:opts.size,
 build({x,y,scale,t,zone}){const travel=(opts.speed??0)*t;
 return layoutAsset(id,kind,zone,{x:x+travel,y:y-(opts.aircraft?70*scale:0),scale,travel:Math.abs(travel),facing:opts.facing??1,color:opts.color,time:t,gear:1,shadow:true},{protected:role==='subject'});}};
}
function desk(){
 return {id:'desk',role:'support',positions:choices('floor',780,[780,930,1120]),scales:[.83,1.05],preferredScale:1,size:{target:.25,min:.11,max:.62},
 build({x,y,scale,zone}){
 const w=300*scale,h=175*scale,b={x:x-w/2,y:y-h,width:w,height:h};
 return createLayoutItem({id:'desk',kind:'furniture',zone,anchor:[x,y],bounds:b,paint(g){
 const {x,y,width:w,height:h}=b;
 rounded(g,x+18*scale,y+17*scale,w-36*scale,13*scale,4,'#af8b68');
 rect(g,x+34*scale,y+28*scale,16*scale,h-28*scale,'#574a45');
 rect(g,x+w-50*scale,y+28*scale,16*scale,h-28*scale,'#574a45');
 rounded(g,x,y,w,24*scale,5,'#d1ac83');rect(g,x+5*scale,y+19*scale,w-10*scale,6*scale,'#7a6153');
 rounded(g,x+w*.38,y-0*scale,w*.29,10*scale,3,'#536a73');
 }});}};
}
function cabinet(){
 return {id:'cabinet',role:'context',positions:choices('floor',780,[130,250,1450]),scales:[.77,1],preferredScale:.85,size:{target:.23,min:.09,max:.64},
 build({x,y,scale,zone}){const w=160*scale,h=250*scale,b={x:x-w/2,y:y-h,width:w,height:h};
 return createLayoutItem({id:'cabinet',kind:'furniture',zone,anchor:[x,y],bounds:b,paint(g){rounded(g,b.x,b.y,w,h,6,'#5c7480');for(let i=0;i<3;i++){rounded(g,b.x+10*scale,b.y+(12+77*i)*scale,w-20*scale,68*scale,3,'#81919a');rect(g,x-16*scale,b.y+(44+77*i)*scale,32*scale,5*scale,'#e7c297');}}});}};
}
const common={world,duration:4,fps:24,safeArea:{left:.075,right:.075,top:.15,bottom:.09},anchor:{x:.43,y:.55},budget:1800,cameraTravel:.28};
const street={...common,id:'street',layout:layoutStreet,objects:[
 actor('hero','walkway',660,[430,650,820],[.95,1.16],{walk:90}),
 asset('sedan','support','sedan','traffic',920,[150,420,710,980],[.84,1.05],{speed:42,color:'#bd845e',size:{target:.30,min:.12,max:.64}}),
 ],fixed:()=>Array.from({length:10},(_,j)=>layoutAsset('building-'+j,j%3===0?'office':'apartment','facade',{x:-1100+j*430,y:610,scale:1.12,seed:19+j,shadow:false,lit:.22}))};
const room={...common,id:'room',layout:layoutRoom,objects:[
 actor('hero','floor',780,[420,620,1020],[.94,1.17],{walk:75}),desk(),cabinet()
 ]};
const airport={...common,id:'airport',layout:layoutAirport,objects:[
 asset('airliner','subject','airliner','apron',920,[430,650,890],[1.25,1.60],{aircraft:true,speed:48,size:{target:.42,min:.20,max:.76}}),
 asset('van','support','van','service',1140,[310,680,1020],[.58,.73],{speed:-24,facing:-1,color:'#72949b',size:{target:.19,min:.075,max:.52}}),
 ],fixed:()=>[layoutAsset('terminal','terminal','architecture',{x:550,y:600,scale:1.82,shadow:false,lit:.24}),layoutAsset('tower','control-tower','architecture',{x:1470,y:600,scale:1.12,shadow:false})]};
const specs={street,room,airport},cache=new Map();
export const COMPOSITION_SHOTS=Object.freeze(Object.keys(specs));
export function getComposition(id,viewport){const key=id+':'+viewport.width+':'+viewport.height;if(!Object.hasOwn(specs,id))throw Error('Unknown composition scene');if(!cache.has(key))cache.set(key,solveComposition(specs[id],viewport));return cache.get(key);}
export function compositionSample(id,t,viewport){const p=getComposition(id,viewport);return sampleComposition(p,t);}
function sky(g,t){rect(g,0,0,E.W,E.H,linGrad(g,0,0,0,E.H,['#233850','#6f8a98','#dfb394']));circle(g,E.W*.80,E.H*.18,63,'#e9c997');for(let i=0;i<5;i++){g.fillStyle=alpha('#d9c1ad',.29);g.beginPath();g.ellipse((i*383+t*6)%(E.W+200)-80,E.H*(.13+(i%3)*.08),98,17,0,0,Math.PI*2);g.fill();}}
function streetSurface(g){
 rect(g,-1800,610,5400,135,'#879193');for(let i=-10;i<25;i++)seg(g,[[i*210,610],[i*210+20,744]],2,'#68777b');
 rect(g,-1800,741,5400,10,'#dcc8a3');rect(g,-1800,751,5400,630,linGrad(g,0,751,0,1381,['#435361','#263541']));
 for(let i=-12;i<24;i++)rect(g,i*210,1030,100,5,'#dad1b8');rect(g,-1800,1220,5400,7,'#8c9a99');
}
function roomSurface(g){
 rect(g,-1800,-1400,5400,2050,linGrad(g,0,-250,0,650,['#233b4d','#637d86']));
 rect(g,-1800,650,5400,700,linGrad(g,0,650,0,1350,['#6f7169','#3d4f57']));
 rect(g,-1800,635,5400,15,'#a79785');
 for(let i=-8;i<18;i++){seg(g,[[i*250,650],[i*340-120,1350]],2,'#4b5b5e');}
 for(let i=-4;i<8;i++){const x=i*610+60;rounded(g,x,140,420,310,5,'#9fa99e');rect(g,x+14,154,392,282,linGrad(g,0,154,0,436,['#7696a3','#dabca0']));rect(g,x+206,154,8,282,'#82918e');rect(g,x+14,290,392,8,'#82918e');}
}
function airportSurface(g){
 rect(g,-1800,600,5400,850,linGrad(g,0,600,0,1450,['#78878a','#3d505d']));rect(g,-1800,990,5400,7,'#d5b779');
 for(let i=-12;i<24;i++)rect(g,i*220,1280,100,5,'#e3d6bd');
}
export function registerCompositionPreview(){
 for(const id of COMPOSITION_SHOTS)registerShot(id,{draw(g,t){
  const p=getComposition(id,{width:E.W,height:E.H});
  if(id==='room')rect(g,0,0,E.W,E.H,'#364c59');else sky(g,t);
  drawComposition(g,p,t,{drawSurface:id==='street'?streetSurface:id==='room'?roomSurface:airportSurface});
 }});
}
