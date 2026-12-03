// Native 40-second integrated diagnostic; approved interaction and attachment
// adapters are reused, with four new selected-composition shots.
import {E,registerShot,linGrad,rr,seg,circle,alpha} from '../../../engine/core.js';
import {getSelectedShot} from '../../../engine/asset-selection.js';
import {selectedLayoutAsset} from '../../../engine/selected-assets.js';
import {compileSelectedComposition,sampleSelectedComposition,drawSelectedComposition} from '../../../engine/selected-composition.js';
import {compileLayout,createLayoutItem} from '../../../engine/scene-layout.js';
import {drawHero,heroGeometry} from '../../../engine/if-invers-cast.js';
import {groundedWalk} from '../../../engine/acting-v1.js';
import {registerExpansionPreview} from '../../expansion-preview/shared/expansion-scene.js';
import {registerInteractionPreview} from '../../interaction-preview/shared/interaction-scene.js';
const world={x:-1800,y:-1800,width:5600,height:4600},d=4;
const zone=(id,layer,kinds,y,extra={})=>({id,layer,allowedKinds:kinds,anchorY:[y,y],...extra});
const pos=(zone,y,xs)=>xs.map(x=>({zone,y,x}));
const common={world,duration:d,fps:24,safeArea:{left:.075,right:.075,top:.13,bottom:.10},anchor:{x:.46,y:.53},budget:1800,cameraTravel:.10,maxHeight:2800};
const dims=(target,min,max)=>({target,min,max});
const cache=new WeakMap();
function asset(shot,id,role,z,y,xs,scales,opts={}){
 const req=shot.requests.find(r=>r.id===id);if(!req)throw new Error('Missing visual slot '+id);
 const a=req.selected;
 return {id,role,positions:pos(z,y,xs),scales,preferredScale:scales.at(-1),size:opts.size??dims(.28,.075,.79),
 build({x,y,scale,t,zone}){
  const travel=(opts.speed??0)*t,baseY=opts.air?y+a.height*scale/2:y;
  return selectedLayoutAsset(shot,id,zone,{x:x+travel,y:baseY,scale,travel:Math.abs(travel),time:t,rpm:opts.rpm??0,shadow:!opts.air,...(opts.color?{color:opts.color}:{})},{support:opts.air?'air':'ground',protected:opts.protected??(role!=='context')});
 }};
}
function hero(z,y,xs,scales,walk){
 return {id:'hero',role:'subject',positions:pos(z,y,xs),scales,preferredScale:scales.at(-1),size:dims(.30,.115,.70),
 build({x,y,scale,t,zone}){const m=groundedWalk(t,{from:x,to:x+walk,duration:d,scale,step:38,lift:15}),o={x:m.x,y,s:scale,t,pose:m.pose,facing:m.facing,breathing:false,expression:'neutral',light:'station'},b=heroGeometry(o);
 return createLayoutItem({id:'hero',kind:'character',zone,anchor:[o.x,y],bounds:b.bounds,contacts:b.feet.map(p=>[p.x,p.y]),protected:true,paint:g=>drawHero(g,o)});}};
}
function roadside(shot){
 const layout=compileLayout({id:shot.id+'-layout',visualGap:12,zones:[
  zone('building',10,['building'],600,{occlusion:'background'}),zone('walkway',20,['character'],660),zone('road',30,['vehicle'],965)
 ]});
 return {...common,id:shot.id,layout,objects:[
  asset(shot,'site','context','building',600,[880,1000],[1.0,1.30],{size:dims(.34,.12,.80),protected:false}),
  hero('walkway',660,[670,830],[1.0,1.17],90),
  asset(shot,'van','support','road',965,[730,960],[.90,1.13],{speed:35,color:'#5e8b99',size:dims(.40,.15,.78)})
 ]};
}
function ward(shot){
 const layout=compileLayout({id:shot.id+'-layout',visualGap:12,zones:[zone('floor',20,['furniture','prop','character'],805,{minGap:28})]});
 return {...common,id:shot.id,layout,objects:[
  asset(shot,'bed','support','floor',805,[570,640],[.87,1.0],{size:dims(.39,.13,.77)}),
  asset(shot,'monitor','context','floor',805,[1030,1150],[.80,.94],{size:dims(.22,.07,.65),protected:true}),
  hero('floor',805,[215,310],[1.0,1.18],45)
 ]};
}
function helipad(shot){
 const layout=compileLayout({id:shot.id+'-layout',visualGap:12,zones:[zone('air',10,['aircraft'],220,{support:'air'}),zone('site',20,['building'],780),zone('road',30,['vehicle'],1110)]});
 return {...common,id:shot.id,layout,objects:[
  asset(shot,'helicopter','subject','air',220,[790,960],[1.0,1.26],{speed:40,air:true,rpm:680,size:dims(.46,.15,.82)}),
  asset(shot,'site','context','site',780,[900,1030],[.93,1.14],{size:dims(.31,.10,.77),protected:true}),
  asset(shot,'ambulance','support','road',1110,[800,1040],[.84,.99],{speed:-23,size:dims(.28,.09,.75)})
 ]};
}
const builders={dispatch:roadside,arrival:roadside,'ward-inspection':ward,helipad};
export const STRESS_COMBINED_SHOTS=Object.freeze(Object.keys(builders));
export function stressPlan(selection,id,viewport){
 if(!Object.hasOwn(builders,id))throw new Error('Not a combined stress shot');
 if(!cache.has(selection))cache.set(selection,new Map());
 const map=cache.get(selection),key=id+':'+viewport.width+':'+viewport.height;
 if(!map.has(key))map.set(key,compileSelectedComposition(selection,id,builders[id](getSelectedShot(selection,id)),viewport));
 return map.get(key);
}
export function stressSample(selection,id,t,v){return sampleSelectedComposition(stressPlan(selection,id,v),t);}
function rect(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
function road(g,helicopter){
 const horizon=helicopter?780:600,roadY=helicopter?925:795;
 rect(g,-2400,-2400,6800,horizon+2400,linGrad(g,0,-1200,0,horizon,['#35576b','#89a1a6','#dfc7a0']));
 circle(g,1600,80,77,'#ecd2a0');
 for(let j=-12;j<22;j++){const x=j*210,h=105+(j*j%7)*29;rect(g,x,horizon-h,166,h,'#657f8b');for(let i=0;i<3;i++)rect(g,x+18+i*43,horizon-h+20,22,35,'#83989d');}
 rect(g,-2400,horizon,6800,roadY-horizon,'#859491');rect(g,-2400,roadY-10,6800,10,'#d3c2a2');
 rect(g,-2400,roadY,6800,2600,linGrad(g,0,roadY,0,1600,['#465e6a','#293d4b']));
 for(let j=-16;j<30;j++)rect(g,j*210,roadY+190,100,6,'#d4cbb2');
}
function room(g){
 rect(g,-2400,-2400,6800,3050,linGrad(g,0,-800,0,650,['#526e79','#bcc6c2']));
 rect(g,-2400,650,6800,2800,linGrad(g,0,650,0,1700,['#8b9692','#536a74']));rect(g,-2400,642,6800,8,'#58737d');
 for(let i=-10;i<24;i++)seg(g,[[i*180,650],[i*270,2000]],2,alpha('#3b5260',.16));
 for(let i=-6;i<12;i++){const x=i*440+50;rr(g,x,190,345,228,7);g.fillStyle='#4f6975';g.fill();rect(g,x+9,199,327,210,linGrad(g,0,199,0,409,['#7f9ea8','#d7c6a5']));rect(g,x+168,199,8,210,'#587481');}
}
export function drawStressCombined(g,selection,id,t,v){
 return drawSelectedComposition(g,stressPlan(selection,id,v),t,{drawSurface:g=>id==='ward-inspection'?room(g):road(g,id==='helipad')});
}
export function registerStressPreview(){
 registerExpansionPreview();registerInteractionPreview();
 for(const id of STRESS_COMBINED_SHOTS)registerShot(id,{draw(g,t){drawStressCombined(g,E.assetSelection,id,t,{width:E.W,height:E.H});}});
}
