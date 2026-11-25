// Intent & Framing V3. Offline, frame-indexed planner built on Camera V2.
// The caller supplies semantic beats and world-space ROIs, never location names.
import { createCameraPlan, sampleCamera, worldToScreen } from './camera-v2.js';

export const INTENT_MODES=Object.freeze({travel:'follow',discover:'reveal',contact:'locked-insert',reaction:'reaction-cut'});
export const DEFAULT_LIMITS=Object.freeze({panSpeed:1.25,panAcceleration:3.0,zoomSpeed:.65,zoomAcceleration:1.8});
const SAFE=Object.freeze({left:.08,right:.08,top:.08,bottom:.10});
const EPS=1e-6;
const fail=s=>{throw new RangeError('Cinematic Direction V3: '+s);};
const finite=Number.isFinite;
const center=b=>({x:b.x+b.width/2,y:b.y+b.height/2});
const validBox=b=>b&&[b.x,b.y,b.width,b.height].every(finite)&&b.width>0&&b.height>0;
const union=boxes=>{if(!boxes.length)fail('empty framing envelope');const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));return {x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y};};
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const unique=xs=>[...new Set(xs)];

/** Events have integer start/end frames (end exclusive):
 * travel {subject, facing?, hidden?}; discover {subject, focus, revealBy};
 * contact {details:[...]}; reaction {focus}; all may add required:[...].
 * sampleTargets(frame) supplies real geometry, including the boundary frame.
 * No event may silently change an object or actor; unsatisfiable plans fail.
 */
export function compileCinematicDirection({world,viewport,fps=24,events,sampleTargets,safeArea=SAFE,limits=DEFAULT_LIMITS,deadZone=.12}) {
 if(!validBox(world)||!viewport||![viewport.width,viewport.height,fps].every(x=>finite(x)&&x>0)||!Number.isInteger(fps)||typeof sampleTargets!=='function'||!Array.isArray(events)||!events.length)fail('invalid world, viewport, fps or timeline');
 if(!finite(deadZone)||deadZone<=0||deadZone>.25)fail('dead zone must be in (0,.25]');
 const safe={...SAFE,...safeArea},lim={...DEFAULT_LIMITS,...limits},aspect=viewport.width/viewport.height;
 if(Object.keys(SAFE).some(k=>!finite(safe[k])||safe[k]<0)||safe.left+safe.right>=1||safe.top+safe.bottom>=1||Object.keys(DEFAULT_LIMITS).some(k=>!finite(lim[k])||lim[k]<=0))fail('invalid safety margins or motion limits');
 const maxHeight=Math.min(world.height,world.width/aspect),safeW=1-safe.left-safe.right,safeH=1-safe.top-safe.bottom;
 const total=events.at(-1)?.end;
 if(!Number.isInteger(total)||total<=0||total>fps*180)fail('timeline must be at most 180 seconds; segment longer projects');
 const geometry=Array.from({length:total+1},(_,f)=>{
  const raw=sampleTargets(f);if(!raw||typeof raw!=='object'||Array.isArray(raw))fail('missing geometry at frame '+f);
  return freeze(Object.fromEntries(Object.entries(raw).map(([id,b])=>{if(!validBox(b))fail('invalid ROI '+id+' at '+f);return [id,{x:b.x,y:b.y,width:b.width,height:b.height}];})));
 });
 const roi=(f,id)=>{const b=geometry[f]?.[id];if(!b)fail('missing ROI '+id+' at frame '+f);return b;};
 const required=(e,f)=>unique([...(e.kind==='travel'?[e.subject]:e.kind==='discover'?[e.subject,...(f>=e.revealBy?[e.focus]:[])]:e.kind==='contact'?e.details:[e.focus]),...(e.required??[])]);
 const envelope=(ids,f)=>union(ids.map(id=>roi(f,id)));
 const fit=b=>Math.max(b.height/safeH,b.width/(aspect*safeW))*1.08;
 const poseFor=(b,h)=>{const c=center(b);return {x:c.x+(safe.right-safe.left)*h*aspect/2,y:c.y+(safe.bottom-safe.top)*h/2,height:h};};
 const native=(e,spec)=>createCameraPlan({world,duration:(e.end-e.start)/fps,fit:false,safeArea:safe,...spec});
 const stateFor=(raw,e,f)=>{
  const need=required(e,f),hidden=e.hidden??[],issues=raw.issues.filter(i=>i.targetId!=='__aim');
  const targets=Object.entries(geometry[f]).map(([id,b])=>{
   const p=worldToScreen(raw,b),screen={x:p.x,y:p.y,width:b.width*raw.scale,height:b.height*raw.scale};
   const right=screen.x+screen.width,bottom=screen.y+screen.height;
   const inSafe=screen.x>=safe.left*viewport.width-EPS&&screen.y>=safe.top*viewport.height-EPS&&right<=(1-safe.right)*viewport.width+EPS&&bottom<=(1-safe.bottom)*viewport.height+EPS;
   const outside=right<=EPS||bottom<=EPS||screen.x>=viewport.width-EPS||screen.y>=viewport.height-EPS;
   if(need.includes(id)&&!inSafe)issues.push({code:'V3_REQUIRED_ROI',severity:'error',targetId:id,message:'Required region crosses safe area'});
   if(hidden.includes(id)&&!outside)issues.push({code:'V3_EARLY_REVEAL',severity:'error',targetId:id,message:'Concealed region entered viewport too early'});
   return {id,box:b,screen,required:need.includes(id),hidden:hidden.includes(id),inSafe,outside};
  });
  // Same sampled Camera V2 pose; evidence is projected from the actual ROIs,
  // not the synthetic follow aim. cameraLayer records this applied transform.
  return freeze({...raw,targets,issues,intent:INTENT_MODES[e.kind],cut:f===e.start&&['contact','reaction'].includes(e.kind)});
 };
 const frames=[],segments=[];let cursor=0,previous=null;
 for(const e of events){
  if(!e||!Object.hasOwn(INTENT_MODES,e.kind)||!Number.isInteger(e.start)||!Number.isInteger(e.end)||e.start!==cursor||e.end<=e.start||e.end>total)fail('events must be contiguous integer frame ranges');
  if(e.minHeight!==undefined&&(!finite(e.minHeight)||e.minHeight<=0))fail('invalid minimum lens height');
  for(const k of ['required','hidden'])if(e[k]!==undefined&&(!Array.isArray(e[k])||e[k].some(id=>typeof id!=='string'||!id)))fail('invalid '+k+' target IDs');
  if(e.kind==='discover'&&(!previous||!Number.isInteger(e.revealBy)||e.revealBy<=e.start||e.revealBy>=e.end))fail('reveal needs a previous pose and an interior deadline');
  if(e.kind==='contact'&&(!Array.isArray(e.details)||e.details.length<1))fail('contact needs detail targets');
  const indices=Array.from({length:e.end-e.start+1},(_,i)=>e.start+i),end=e.end;
  for(const f of indices)for(const id of unique([...required(e,f),...(e.hidden??[])]))roi(f,id);
  let plan,holdFrames=0;
  if(e.kind==='travel'){
   const groups=indices.map(f=>envelope(required(e,f),f));
   const h=Math.max(e.minHeight??0,...groups.map(fit));if(h>maxHeight)fail('follow cannot fit world');
   const a=poseFor(groups[0],h),radiusX=h*aspect*deadZone,radiusY=h*deadZone;
   const facing=e.facing??0;if(![-1,0,1].includes(facing))fail('invalid facing');
   a.x+=facing*radiusX*.35;
   const anchor=f=>center(roi(f,e.anchor??e.subject)),origin=anchor(e.start);
   // C2 soft dead-zone: zero response for small moves, smoothly increasing
   // response through a finite ramp, then unit gain. Evaluated only by frame.
   const response=(d,r)=>{const u=Math.abs(d)-r,ramp=r*.6;if(u<=0)return 0;if(u>=ramp)return Math.sign(d)*(u-ramp/2);const q=u/ramp;return Math.sign(d)*ramp*(q*q*q-.5*q*q*q*q);};
   const offsets=indices.map(f=>{const p=anchor(f);return {x:response(p.x-origin.x,radiusX),y:response(p.y-origin.y,radiusY)};});
   const first=offsets.findIndex(p=>p.x!==0||p.y!==0);holdFrames=first<0?indices.length-1:first;
   const keyframes=indices.map((f,i)=>({t:(f-e.start)/fps,x:a.x+offsets[i].x-.5,y:a.y+offsets[i].y-.5,width:1,height:1}));
   plan=native(e,{mode:'follow',height:h,targets:[{id:'__aim',keyframes}],smoothing:0,lookAhead:0});
  }else if(e.kind==='discover'){
   const group=union(indices.filter(f=>f>=e.revealBy).map(f=>envelope(required(e,f),f)));
   const h=Math.max(previous.height,e.minHeight??0,fit(group));if(h>maxHeight)fail('reveal cannot fit world');
   plan=native(e,{mode:'reveal',from:{x:previous.cx,y:previous.cy,height:previous.height},to:poseFor(group,h)});
  }else{
   const group=union(indices.map(f=>envelope(required(e,f),f)));
   const h=Math.max(e.minHeight??0,fit(group));if(h>maxHeight)fail('locked composition cannot fit world');
   plan=native(e,{mode:'locked',from:poseFor(group,h)});
  }
  for(let f=e.start;f<end;f++){
   const raw=sampleCamera(plan,(f-e.start)/fps,viewport),state=stateFor(raw,e,f);
   if(state.issues.some(x=>x.severity==='error'))fail('frame '+f+' '+state.issues.filter(x=>x.severity==='error').map(x=>x.code+':'+x.targetId).join(','));
   frames.push(state);
  }
  previous=sampleCamera(plan,(end-e.start)/fps,viewport);
  segments.push({kind:e.kind,mode:INTENT_MODES[e.kind],start:e.start,end,holdFrames,cut:['contact','reaction'].includes(e.kind)});
  cursor=end;
 }
 // Validate actual sampled poses, not desired positions. A hard cut resets
 // motion derivatives; continuous travel/reveal boundaries never reset them.
 let velocity=null;const maxima={panSpeed:0,panAcceleration:0,zoomSpeed:0,zoomAcceleration:0};
 for(let f=1;f<frames.length;f++){
  const a=frames[f-1],b=frames[f];if(b.cut){velocity=null;continue;}
  const h=(a.height+b.height)/2,v={x:(b.cx-a.cx)*fps/h,y:(b.cy-a.cy)*fps/h,z:Math.log(b.height/a.height)*fps};
  maxima.panSpeed=Math.max(maxima.panSpeed,Math.hypot(v.x,v.y));maxima.zoomSpeed=Math.max(maxima.zoomSpeed,Math.abs(v.z));
  if(velocity){maxima.panAcceleration=Math.max(maxima.panAcceleration,Math.hypot(v.x-velocity.x,v.y-velocity.y)*fps);maxima.zoomAcceleration=Math.max(maxima.zoomAcceleration,Math.abs(v.z-velocity.z)*fps);}
  velocity=v;
 }
 for(const k of Object.keys(maxima))if(maxima[k]>lim[k]+EPS)fail(k+' '+maxima[k].toFixed(4)+' exceeds '+lim[k]);
 const sample=frame=>{if(!Number.isInteger(frame)||frame<0||frame>=total)fail('frame out of range');return frames[frame];};
 return freeze({schema:'aitrends.direction.v3',fps,total,segments,limits:lim,maxima,deadZone,sample});
}
