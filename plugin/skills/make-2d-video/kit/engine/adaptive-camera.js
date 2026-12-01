// Structured cinematic intent -> existing Camera V2. No location whitelist.
import {createCameraPlan,sampleCamera,CAMERA_LENSES,worldToScreen,cameraLayer} from './camera-v2.js';
const fail=m=>{throw new Error('Adaptive camera: '+m)};
const check=(v,m)=>{if(!v)fail(m)};
const finite=Number.isFinite, compiled=new WeakMap();
const modes=['locked','follow','two','insert','pan','dolly','reveal'],fields=['x','y','width','height'];
// Desired primary ROI fraction of frame height, not a fraction of arbitrary world extent.
export const ADAPTIVE_LENS_OCCUPANCY=Object.freeze({wide:.32,two:.48,medium:.55,close:.72,insert:.80});
const center=b=>({x:b.x+b.width/2,y:b.y+b.height/2});
const box=b=>{check(b&&fields.every(k=>finite(b[k]))&&b.width>0&&b.height>0,'invalid ROI box');return Object.fromEntries(fields.map(k=>[k,b[k]]));};
const union=bs=>{const x=Math.min(...bs.map(b=>b.x)),y=Math.min(...bs.map(b=>b.y));return {x,y,width:Math.max(...bs.map(b=>b.x+b.width))-x,height:Math.max(...bs.map(b=>b.y+b.height))-y};};
const last=t=>t.box??t.keyframes.at(-1),first=t=>t.box??t.keyframes[0];
const point=(aspect,c,h,a)=>({x:c.x+(.5-a.x)*h*aspect,y:c.y+(.5-a.y)*h,height:h});
function margins(format){
 check(format&&['9:16','16:9'].includes(format.aspect)&&typeof format.captions==='boolean','invalid approved format');
 const s={left:.06,right:.06,top:.06,bottom:.06};
 if(format.captions){
  const z=format.caption_safe_zone;
  check(Array.isArray(z)&&z.length===4&&z.every(v=>finite(v)&&v>=0&&v<=1)&&z[0]<z[2]&&z[1]<z[3],'invalid caption safe zone');
  if(format.aspect==='9:16')s.top=Math.max(s.top,z[3]);else s.bottom=Math.max(s.bottom,1-z[1]);
 }
 return s;
}
/** Bind reviewed semantic target IDs to actual authored world-space tracks.
 * No target substitution; deliberate inserts may exclude unrelated actors.
 */
export function compileAdaptiveCamera({shot,format,world,tracks}){
 check(shot&&typeof shot.id==='string'&&typeof shot.set==='string'&&finite(shot.start)&&finite(shot.end)&&shot.end>shot.start,'invalid approved shot');
 const c=shot.camera,a=c?.adaptive,duration=shot.end-shot.start;
 check(a&&modes.includes(a.mode)&&Object.hasOwn(CAMERA_LENSES,a.lens)&&['cut','match'].includes(a.join),'missing or invalid structured directive');
 check(typeof c.target==='string'&&Array.isArray(a.secondary_targets)&&a.secondary_targets.length<=16,'invalid target selection');
 const ids=[c.target,...a.secondary_targets];
 check(ids.every(x=>typeof x==='string'&&x.length)&&new Set(ids).size===ids.length,'duplicate/invalid target');
 check(a.mode!=='two'||ids.length>=2,'two requires at least two targets');
 check(a.mode!=='insert'||ids.length===1,'insert requires exactly one target');
 check(tracks&&typeof tracks==='object'&&!Array.isArray(tracks),'geometry tracks required');
 check(a.anchor&&finite(a.anchor.x)&&finite(a.anchor.y)&&a.anchor.x>0&&a.anchor.x<1&&[-1,0,1].includes(a.facing)&&finite(a.look_room)&&a.look_room>=0&&a.look_room<=.25,'invalid composition');
 const safe=margins(format),anchor={x:a.anchor.x-a.facing*a.look_room,y:a.anchor.y};
 check(anchor.x>safe.left&&anchor.x<1-safe.right&&anchor.y>safe.top&&anchor.y<1-safe.bottom,'composition anchor outside safe frame');
 const targets=ids.map(id=>{
  check(Object.hasOwn(tracks,id),'missing actual geometry for '+id);
  const t=tracks[id];check(t&&(t.box!==undefined)!==(t.keyframes!==undefined),'track must contain box or keyframes');
  if(t.box)return {id,box:box(t.box)};
  check(Array.isArray(t.keyframes)&&t.keyframes.length>0&&t.keyframes.length<=2500,'invalid track length');
  check(t.keyframes[0].t===0&&Math.abs(t.keyframes.at(-1).t-duration)<1e-7,'moving ROI must cover both shot endpoints');
  let prev=-1;
  return {id,keyframes:t.keyframes.map(k=>{check(finite(k.t)&&k.t>prev&&k.t>=0&&k.t<=duration,'invalid ROI timing');prev=k.t;return {t:k.t,...box(k)};})};
 });
 const w=box({...world,x:world?.x??0,y:world?.y??0}),aspect=format.aspect==='9:16'?9/16:16/9;
 // Keep the base lens stable throughout the shot. Camera V2 may widen the view
 // to fit the selected group, world limits and reserved margins. A named lens
 // is a framing intent, not permission to crop a declared full-body target.
 const primary=targets[0],primaryHeight=primary.box?.height??Math.max(...primary.keyframes.map(k=>k.height));
 const height=primaryHeight/ADAPTIVE_LENS_OCCUPANCY[a.lens],start=union(targets.map(first)),end=union(targets.map(last));
 const spec={world:w,duration,mode:a.mode,lens:a.lens,height,fit:true,safeArea:safe,composition:{x:a.anchor.x,y:a.anchor.y,facing:a.facing,lookRoom:a.look_room},targets,smoothing:.18,lookAhead:.10};
 if(a.mode==='locked')spec.targets=targets.map(t=>({id:t.id,box:t.box??union(t.keyframes)}));
 if(['pan','dolly','reveal'].includes(a.mode)){
  spec.from=point(aspect,center(start),height,anchor);
  spec.to=point(aspect,center(end),a.mode==='dolly'?height*.78:height,anchor);
 }
 const native=createCameraPlan(spec),result=Object.freeze({shotId:shot.id,set:shot.set,duration,mode:a.mode,join:a.join,aspect});
 compiled.set(result,{native,targets,world:w,ids});
 return result;
}
export function sampleAdaptiveCamera(p,t,viewport,actual){
 const c=compiled.get(p);check(c,'compile before sampling');
 check(viewport&&finite(viewport.width)&&finite(viewport.height)&&viewport.width>0&&viewport.height>0&&Math.abs(viewport.width/viewport.height-p.aspect)<.005,'viewport differs from approved aspect');
 let actualTargets;
 if(actual!==undefined){
  check(actual&&typeof actual==='object'&&!Array.isArray(actual),'invalid actual ROI collection');
  actualTargets=Object.fromEntries(c.ids.map(id=>{
   check(Object.hasOwn(actual,id),'actual ROI missing '+id);
   return [id,box(actual[id])];
  }));
 }
 const state=sampleCamera(c.native,t,viewport,{actualTargets}),unsafe=state.issues.find(i=>i.severity==='error'||i.code==='SAFE_AREA_OVERFLOW');
 check(!unsafe,p.shotId+' '+(unsafe?.code??'')+' '+(unsafe?.targetId??''));
 return state;
}
// Verify actual geometry at draw time, not merely the interpolated track.
export function verifyAdaptiveFrame(p,state,actual){
 const c=compiled.get(p);check(c,'unknown compiled plan');
 const v=state.viewport,s=state.safeArea,eps=Math.max(v.width,v.height)*1e-6;
 for(const id of c.ids){
  check(Object.hasOwn(actual,id),'actual ROI missing '+id);
  const b=box(actual[id]),pt=worldToScreen(state,b);
  check(pt.x>=s.left*v.width-eps&&pt.y>=s.top*v.height-eps&&pt.x+b.width*state.scale<=(1-s.right)*v.width+eps&&pt.y+b.height*state.scale<=(1-s.bottom)*v.height+eps,p.shotId+' ACTUAL_ROI_OUTSIDE_SAFE_AREA '+id);
 }
 return state;
}
export function adaptiveCameraView(g,p,t,viewport,actual,draw){
 const state=verifyAdaptiveFrame(p,sampleAdaptiveCamera(p,t,viewport,actual),actual);
 cameraLayer(g,state,1,draw);return state;
}
export function auditAdaptiveJoin(previous,next,viewport){
 const a=compiled.get(previous),b=compiled.get(next);check(a&&b,'join needs compiled plans');
 if(next.join==='cut')return {status:'CUT',shared:[]};
 check(previous.set===next.set&&fields.every(k=>a.world[k]===b.world[k]),'matched join changed world/set');
 const shared=a.ids.filter(id=>b.ids.includes(id));check(shared.length,'matched join lacks shared target');
 const x=sampleAdaptiveCamera(previous,previous.duration,viewport),y=sampleAdaptiveCamera(next,0,viewport);
 for(const id of shared){
  const u=last(a.targets.find(t=>t.id===id)),v=first(b.targets.find(t=>t.id===id));
  const tolerance=Math.max(1,Math.max(u.width,u.height)*.02);
  check(fields.every(k=>Math.abs(u[k]-v[k])<=tolerance),'matched join geometry drift '+id);
  const p=worldToScreen(x,center(u)),q=worldToScreen(y,center(v));
  check(Math.abs(p.x-q.x)<=viewport.width*.08&&Math.abs(p.y-q.y)<=viewport.height*.08&&Math.abs(x.scale/y.scale-1)<=.15,'matched join screen composition jump '+id);
 }
 return {status:'PASS',shared};
}
