// One generic transport/architecture stage for each reviewed semantic brief.
// No asset IDs in the renderer: all native asset choices come from the plan.
import {E,registerShot,linGrad,seg,circle,alpha} from '../../../engine/core.js';
import {getSelectedShot} from '../../../engine/asset-selection.js';
import {selectedLayoutAsset,drawSelectedLayout} from '../../../engine/selected-assets.js';
import {compileLayout,validateLayout} from '../../../engine/scene-layout.js';
import {createCameraPlan,sampleCamera} from '../../../engine/camera-v2.js';
const cache=new Map();
const rect=(g,x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
function stage(shot,v){
 const key=shot.id+':'+v.width+':'+v.height;
 if(cache.has(shot)&&cache.get(shot).key===key)return cache.get(shot);
 const w=v.width,h=v.height,d=4,air=shot.requests.some(r=>r.category==='aircraft'&&r.requires.includes('motion:propellerPhase'));
 // Separate projected rows; protect every actual selected silhouette.
 const rows=shot.requests.map((r,i)=>{
  const a=r.selected,building=a.category==='building',aircraft=a.category==='aircraft',flying=air&&aircraft;
  const y=building?h*(air?.84:.45):flying?h*.29:h*.83;
  const scale=Math.min(w*(building?.49:.62)/(a.width+24),h*(building?.32:aircraft?.24:.20)/(a.height+30));
  const center=w/2+(building?-.08:.06)*w;
  const zone='slot-'+r.id;
  return {slot:r.id,a,zone,y,scale,center,building,aircraft,flying};
 });
 const zones=rows.map((r,i)=>({id:r.zone,layer:r.building?10:20+i,allowedKinds:[r.a.category],anchorY:[r.y-1e-6,r.y+1e-6],support:r.flying?'air':'ground',minGap:40}));
 const layout=compileLayout({id:shot.id+'-selection',zones,visualGap:10});
 const camera=createCameraPlan({world:{x:-w,y:-h,width:3*w,height:3*h},duration:d,mode:'locked',height:h,from:{x:w/2,y:h/2,height:h},fit:false});
 const result={key,rows,layout,camera,w,h,air};cache.set(shot,result);return result;
}
export function selectedSceneFrame(shot,t,v){
 const p=stage(shot,v),{w,h,rows,layout,air}=p;
 const items=rows.map(r=>{
  const travel=r.building?0:(t/4-.5)*w*.15;
  const y=r.aircraft&&!r.flying?r.y-70*r.scale:r.y;
  return selectedLayoutAsset(shot,r.slot,r.zone,{x:r.center+travel,y,scale:r.scale,travel:travel+w*.075,time:t,gear:r.flying?0:1,rpm:r.flying?950:0,shadow:!r.flying},{support:r.flying?'air':'ground',protected:true});
 });
 return {p,items,camera:sampleCamera(p.camera,t,v),layout};
}
export function preflightSelectedScene(shot,t,v){const r=selectedSceneFrame(shot,t,v);return validateLayout(r.layout,r.items,r.camera);}
function surface(g,p,t){
 const {w,h,air}=p;rect(g,0,0,w,h,linGrad(g,0,0,0,h,['#324d64','#88a0a5','#e1b88f']));
 circle(g,w*.82,h*.11,Math.min(w,h)*.055,'#f2cd99');
 for(let i=0;i<5;i++){g.fillStyle=alpha('#e9d7c2',.24);g.beginPath();g.ellipse((w*(i*.24+.03)+t*7)%(w*1.12),h*(.12+i%2*.10),w*.10,h*.013,0,0,Math.PI*2);g.fill();}
 const horizon=h*(air?.84:.45);
 rect(g,0,horizon,w,h-horizon,linGrad(g,0,horizon,0,h,['#71838a','#394f5d']));
 rect(g,0,horizon,w,Math.max(4,h*.008),'#b4afa0');
 if(!air){rect(g,0,h*.90,w,h*.009,'#c8bfaa');for(let i=0;i<12;i++)rect(g,i*w/12,h*.72,w*.045,h*.004,'#c8c6b8');}
 else{for(let i=0;i<8;i++)rect(g,i*w/8,h*.91,w*.055,h*.004,'#b5b0a1');}
}
export function registerSelectionPreview(){
 for(const shot of E.shots)registerShot(shot.id,{draw(g,t){
  const selected=getSelectedShot(E.assetSelection,shot.id),r=selectedSceneFrame(selected,t,{width:E.W,height:E.H});
  drawSelectedLayout(g,selected,r.layout,r.items,r.camera,{drawSurface:g=>surface(g,r.p,t)});
 }});
}
