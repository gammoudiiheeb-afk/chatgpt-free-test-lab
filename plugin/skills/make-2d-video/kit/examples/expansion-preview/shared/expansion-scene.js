// Reviewed briefs provide placement intent; the actual asset is resolved by M005.
import {E,registerShot,linGrad,rr,circle,seg,alpha} from '../../../engine/core.js';
import {getSelectedShot} from '../../../engine/asset-selection.js';
import {selectedLayoutAsset,drawSelectedLayout} from '../../../engine/selected-assets.js';
import {compileLayout,validateLayout} from '../../../engine/scene-layout.js';
import {createCameraPlan,sampleCamera} from '../../../engine/camera-v2.js';
const cache=new Map();
function stage(shot,brief,v){
 const key=shot.id+':'+v.width+':'+v.height;
 if(cache.has(shot)&&cache.get(shot).key===key)return cache.get(shot);
 const w=v.width,h=v.height,rows=shot.requests.map((r,i)=>{
  const o=brief.params?.placements?.[r.id],a=r.selected;
  if(!o||![o.x,o.y,o.maxWidth,o.maxHeight].every(Number.isFinite)||o.maxWidth<=0||o.maxHeight<=0)throw Error('Missing reviewed placement for '+r.id);
  const scale=Math.min(w*o.maxWidth/a.width,h*o.maxHeight/a.height),support=o.attach?'attached':o.air?'air':'ground';
  return {slot:r.id,zone:'slot-'+r.id,a,o,scale,x:o.x*w,y:o.y*h,support,layer:i+10};
 });
 const placements=new Map(rows.map(r=>[r.slot,r]));
 const zones=rows.map(r=>{
  let y=r.y;
  if(r.o.attach){const parent=placements.get(r.o.attach);if(!parent||parent.layer>=r.layer)throw Error('Attachment parent must be declared first');y=parent.y-169*parent.scale;}
  return {id:r.zone,layer:r.layer,allowedKinds:[r.a.category],anchorY:[y-1e-5,y+1e-5],support:r.support,minGap:24};
 });
 const layout=compileLayout({id:shot.id+'-expanded',zones,visualGap:10,safeMargin:16});
 const camera=createCameraPlan({world:{x:-w,y:-h,width:3*w,height:3*h},duration:3,mode:'locked',height:h,from:{x:w/2,y:h/2,height:h},fit:false});
 const result={key,w,h,rows,layout,camera,environment:brief.params.environment};cache.set(shot,result);return result;
}
export function expansionFrame(shot,brief,t,v){
 if(!Number.isFinite(t)||t<0||t>3+1e-7)throw Error('Invalid expansion time');
 const p=stage(shot,brief,v),items=[],bySlot=new Map();
 for(const r of p.rows){
  const travel=(r.o.travel??0)*p.w*t/3,offset=travel-(r.o.travel??0)*p.w/2;
  let x=r.x+offset,y=r.support==='air'?r.y+r.a.height*r.scale/2:r.y;
  let attach;
  if(r.o.attach){const parent=bySlot.get(r.o.attach),point=parent?.supportAnchors.top;if(!point)throw Error('Missing actual desktop anchor');[x,y]=point;attach={parent:r.o.attach,anchor:'top',reason:'Laptop physically rests on desk surface'};}
  const item=selectedLayoutAsset(shot,r.slot,r.zone,{x,y,scale:r.scale,travel,time:t,rpm:r.o.rpm??0,lit:true,shadow:r.support==='ground'},{support:r.support,attach,supportAnchors:r.o.provideTop?['top']:[],protected:true});
  items.push(item);bySlot.set(r.slot,item);
 }
 return {p,items,layout:p.layout,camera:sampleCamera(p.camera,t,v)};
}
export function preflightExpansion(shot,brief,t,v){const r=expansionFrame(shot,brief,t,v);return validateLayout(r.layout,r.items,r.camera);}
function rect(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
function rounded(g,x,y,w,h,r,c){rr(g,x,y,w,h,r);g.fillStyle=c;g.fill();}
function sky(g,w,h,t){
 rect(g,0,0,w,h,linGrad(g,0,0,0,h,['#355368','#85a0a8','#dac29e']));
 circle(g,w*.83,h*.12,Math.min(w,h)*.06,'#f3d5a9');
 for(let i=0;i<4;i++){g.fillStyle=alpha('#e4e3d8',.26);g.beginPath();g.ellipse(((i*.29+.09)*w+t*8)%(w*1.18),h*(.12+i%2*.11),w*.10,h*.013,0,0,Math.PI*2);g.fill();}
}
function outdoors(g,p,t){
 const {w,h,environment}=p,air=environment==='rescue',rail=environment==='rail';
 sky(g,w,h,t);
 const horizon=h*(air?.51:.47);
 for(let i=0;i<10;i++){const bh=h*(.075+(i*7%4)*.025);rect(g,i*w/9-h*.01,horizon-bh,w*.09,bh,'#647c87');}
 rect(g,0,horizon,w,h-horizon,linGrad(g,0,horizon,0,h,['#7b8c8c','#3c5361']));
 rect(g,0,horizon,w,h*.008,'#b8b5a3');
 if(air){rect(g,0,h*.89,w,h*.009,'#b5b3a1');for(let i=0;i<8;i++)rect(g,i*w/8,h*.92,w*.062,h*.004,'#a7aeaa');}
 else if(rail){
  rect(g,0,h*.56,w,h*.106,'#969a92');rect(g,0,h*.66,w,h*.008,'#e1c08d');rect(g,0,h*.675,w,h*.265,'#3e515d');
  for(let i=0;i<22;i++)rect(g,i*w/21,h*.867,w*.025,h*.055,'#6d777a');
  rect(g,0,h*.88,w,h*.006,'#9ea9ac');rect(g,0,h*.922,w,h*.005,'#89999d');
 }else{
  rect(g,0,h*.56,w,h*.42,linGrad(g,0,h*.56,0,h,['#536c79','#344c5a']));
  rect(g,0,h*.56,w,h*.009,'#d4c3a2');
  for(let i=0;i<12;i++)rect(g,i*w/12,h*.73,w*.047,h*.004,'#c7c8b9');
  rect(g,0,h*.94,w,h*.008,'#b0af9e');
 }
}
function indoors(g,p){
 const {w,h,environment}=p,ward=environment==='ward';
 rect(g,0,0,w,h,linGrad(g,0,0,0,h,[ward?'#9aaeb2':'#8d9696',ward?'#c0c9c2':'#c5b8a5',ward?'#65777c':'#716d69']));
 const split=h*.49;
 rect(g,0,split,w,h-split,linGrad(g,0,split,0,h,[ward?'#7f9292':'#8c8175',ward?'#596e76':'#615b58']));
 rect(g,0,split,w,h*.009,ward?'#566f77':'#635e58');
 for(let i=-4;i<=8;i++)seg(g,[[w*.5+(i-2)*w*.11,split],[w*.5+(i-2)*w*.24,h]],2,alpha('#263e48',.13));
 for(let y=.62;y<1;y+=.13)rect(g,0,h*y,w,2,alpha('#263e48',.12));
 const wx=w*.10,wy=h*.075,ww=w*.43,wh=h*.16;
 rounded(g,wx,wy,ww,wh,7,'#526a73');rect(g,wx+7,wy+7,ww-14,wh-14,linGrad(g,wx,wy,wx,wy+wh,['#8cabb3','#ddccb1']));
 rect(g,wx+ww*.48,wy+6,7,wh-12,'#526a73');rect(g,wx+6,wy+wh*.48,ww-12,7,'#526a73');
 if(ward){rect(g,w*.62,h*.11,w*.26,h*.035,'#e1e2d8');rect(g,w*.62,h*.16,w*.19,h*.009,'#8da2a1');}
}
export function registerExpansionPreview(){
 for(const brief of E.shots)registerShot(brief.id,{draw(g,t){
  const shot=getSelectedShot(E.assetSelection,brief.id),r=expansionFrame(shot,brief,t,{width:E.W,height:E.H});
  drawSelectedLayout(g,shot,r.layout,r.items,r.camera,{drawSurface:g=>['ward','office'].includes(r.p.environment)?indoors(g,r.p):outdoors(g,r.p,t)});
 }});
}
