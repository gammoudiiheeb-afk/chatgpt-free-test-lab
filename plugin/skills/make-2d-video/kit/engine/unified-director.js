// Translate approved, authored story beats into deterministic Canvas production.
// No model calls, script guesswork, generated approvals, or alternate renderer.
import { E, getShot, registerShot } from './core.js';
import { drawFigure } from './rig2d.js';
import { createCameraPlan, sampleCamera, cameraLayer } from './camera-v2.js';
import { compileAdaptiveCamera, sampleAdaptiveCamera, verifyAdaptiveFrame, auditAdaptiveJoin } from './adaptive-camera.js';
import { groundedWalk, seatedBeat, handContact, propContact } from './acting-v1.js';
import { compileSet, drawSet, setAnchor } from './procedural-set.js';

const finite = Number.isFinite;
const id = s => typeof s === 'string' && /^[a-z][a-z0-9_-]{0,63}$/.test(s);
const kinds = ['hold','walk','sit','stand','handle-prop','open-door'];
const fail = msg => { throw new RangeError('Unified Director: '+msg); };
const ease = v => (v=Math.max(0,Math.min(1,v)),v*v*(3-2*v));
const box = (a,b) => {
 const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
 return {x,y,width:Math.max(a.x+a.width,b.x+b.width)-x,height:Math.max(a.y+a.height,b.y+b.height)-y};
};
const compiled = new WeakSet();


export function compileDirector(raw,{productionPlan}={}) {
 if(productionPlan!==undefined&&(!productionPlan||productionPlan.schema!==1||!Array.isArray(productionPlan.shots)||productionPlan.status!=='INTENT_VALIDATED_NOT_RENDER_READY'))fail('invalid normalized production plan');
 const planned=productionPlan?new Map(productionPlan.shots.map(s=>[s.id,s])):null;
 const adaptiveShots=[];
 if(!raw||raw.schema!==1||!raw.sets||Array.isArray(raw.sets)||!Array.isArray(raw.shots)||!raw.shots.length||raw.shots.length>100)fail('expected schema 1 with sets and 1–100 shots');
 const sets=new Map(Object.entries(raw.sets).map(([key,spec])=>{
  if(!id(key))fail('invalid set ID');
  return [key,compileSet(spec)];
 }));
 const ids=new Set(), diagnostics=[];
 let end=0;
 const shots=raw.shots.map((shot)=>{
  if(!id(shot?.id)||ids.has(shot.id)||!sets.has(shot.set))fail('invalid/duplicate shot or unknown set');
  ids.add(shot.id);
  const {start,end:stop}=shot,duration=stop-start;
  if(![start,stop].every(finite)||Math.abs(start-end)>1e-7||duration<.25||duration>90)fail(shot.id+': expected contiguous 0.25–90 second shot');
  end=stop;
  const set=sets.get(shot.set), objects=new Map(set.objects.map(o=>[o.id,o]));
  const actor={...shot.actor,y:set.floor};
  const color=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
  if(![actor.x,actor.scale,actor.depth].every(finite)||actor.scale<.4||actor.scale>2.5||![-1,1].includes(actor.facing)
    ||![actor.ink,actor.top,actor.legs].every(color))fail(shot.id+': invalid actor geometry/colors');
  let x=actor.x,facing=actor.facing,seated=null, cursor=0, state={};
  const inside=v=>finite(v)&&v>=set.world.x&&v<=set.world.x+set.world.w;
  if(!inside(x)||!Array.isArray(shot.beats)||!shot.beats.length||shot.beats.length>100)fail(shot.id+': beats or actor position invalid');
  const standing=()=>seatedBeat(0);
  const propKey=['reachAt','gripAt','liftAt','returnAt','releaseAt','settleAt'];
  const segments=shot.beats.map((b,i)=>{
   const at=cursor, last=b?.end, length=last-at,type=b?.type;
   if(!finite(last)||length<.15||last>duration+1e-7||!kinds.includes(type))fail(shot.id+': invalid beat '+i);
   const from=x,face=facing,oldSeat=seated,prior={...state},obj=b.target===undefined?null:objects.get(b.target);
   if((['sit','handle-prop','open-door'].includes(type))&&!obj)fail(shot.id+': unknown required target '+b.target);
   if(type==='walk'){
    if(seated||!inside(b.to)||Math.abs(b.to-x)<1)fail(shot.id+': walk needs standing actor and a destination');
    const direction=b.to<x?-1:1;
    if(direction!==facing)fail(shot.id+': reversal requires an explicit cut and facing');
    x=b.to;
   }
   if(type==='sit'){
    if(seated||obj.kind!=='seat')fail(shot.id+': sit needs a seat and a standing actor');
    const anchor=setAnchor(set,obj.id,'support'),height=(set.floor-anchor[1])/actor.scale;
    if(Math.abs(x-facing*35*actor.scale-anchor[0])>Math.max(8,obj.w*.33))fail(shot.id+': actor not aligned to seat');
    seated={height,id:obj.id}; seatedBeat(length,{seatHeight:height,duration:length});
   }
   if(type==='stand'){
    if(!seated)fail(shot.id+': stand without prior sit');
    seated=null;
   }
   let rest,lift;
   if(type==='handle-prop'){
    if(obj.kind!=='vessel'||obj.layer!==10||!Array.isArray(b.lift)||b.lift.length!==2||!b.lift.every(finite))fail(shot.id+': handle-prop needs a vessel on layer 10 and lift coordinates');
    rest=setAnchor(set,obj.id,'grip');lift=[...b.lift];
    if(obj.depth>=actor.depth)fail(shot.id+': resting vessel must be behind the actor');
   }
   if(type==='open-door'){
    if(oldSeat||obj.kind!=='door'||Object.hasOwn(state,obj.id))fail(shot.id+': open-door needs a standing actor and closed door');
    state={...state,[obj.id]:1};
   }
   const to=x,seatNow=seated;
   const sample=t=>{
    const local=Math.max(0,Math.min(length,t-at));
    let px=from,pose=oldSeat?seatedBeat(1,{seatHeight:oldSeat.height}):standing(), moved={}, stage=prior;
    if(type==='walk'){const w=groundedWalk(local,{from,to,duration:length,scale:actor.scale});px=w.x;pose=w.pose;}
    if(type==='sit')pose=seatedBeat(local,{seatHeight:seatNow.height,duration:length});
    if(type==='stand')pose=seatedBeat(local,{seatHeight:oldSeat.height,duration:length,standUp:true});
    if(type==='handle-prop'){
     const timing=Object.fromEntries(propKey.map((k,j)=>[k,[0,.2,.42,.57,.8,1][j]*length]));
     const contact=propContact(local,{...actor,x:px,pose},{rest,lift,...timing});pose=contact.pose;
     if(contact.held)moved={[obj.id]:{x:contact.prop[0]-(rest[0]-obj.x),y:contact.prop[1]-(rest[1]-obj.y),depth:actor.depth+1}};
    }
    if(type==='open-door'){
     stage={...prior,[obj.id]:ease((local/length-.32)/.54)};
     const grip=setAnchor(set,obj.id,'handle',stage), home=[px+pose.hF[0]*face*actor.scale,actor.y+pose.hF[1]*actor.scale];
     const blend=ease(local/(length*.32))*ease((1-local/length)/.14);
     if(blend>0)pose=handContact(pose,{...actor,x:px},home.map((v,k)=>v+(grip[k]-v)*blend),{upper:66,lower:62}).pose;
    }
    return {x:px,pose,state:{...stage},moved,action:type};
   };
   // Validate the authored contact path up front, at key poses and interior times.
   if(type==='handle-prop'||type==='open-door')for(let j=0;j<=48;j++)sample(at+length*j/48);
   diagnostics.push(Object.freeze({shot:shot.id,action:type,target:obj?.id??null,start:start+at,end:start+last}));
   cursor=last;
   return {start:at,end:last,sample,focus:obj??null};
  });
  if(Math.abs(cursor-duration)>1e-7)fail(shot.id+': beats must cover the shot exactly');
  const segmentAt=t=>segments.find(s=>t<s.end)??segments.at(-1);
  const frame=t=>segmentAt(t).sample(t);
  const bounds=t=>{
   const f=frame(t),s=segmentAt(t),z=actor.scale;
   const actorBox={x:f.x-58*z,y:actor.y-248*z,width:116*z,height:255*z};
   const target=s.focus;
   return target?box(actorBox,{x:target.x,y:target.y,width:target.w,height:target.h}):actorBox;
  };
  const times=[...new Set([0,duration,...segments.flatMap(s=>{
   const n=Math.ceil((s.end-s.start)*8);return Array.from({length:n},(_,i)=>s.start+(s.end-s.start)*i/n);
  })])].filter(t=>t>=0&&t<=duration).sort((a,b)=>a-b);
  const {x:wx,y:wy,w,h}=set.world, height=shot.camera?.height??535;
  const target={id:'action',keyframes:times.map(t=>({t,...bounds(t)}))};
  // Only explicit modes. A locked camera fits the full action envelope.
  const cameraMode=shot.camera?.mode??'follow';
  if(!['follow','locked'].includes(cameraMode))fail(shot.id+': use follow or locked');
  const cameraPlan=createCameraPlan({world:{x:wx,y:wy,width:w,height:h},duration,mode:cameraMode,height,
   targets:[cameraMode==='locked'?{id:'action',box:times.map(bounds).reduce(box)}:target],
   smoothing:.24,lookAhead:.10,safeArea:{left:.06,right:.06,top:.05,bottom:.06}});
  let adaptivePlan=null,roi=null;
  if(planned){
   const intent=planned.get(shot.id);
   if(!intent||intent.set!==shot.set||intent.start!==start||intent.end!==stop||intent.route?.kind!=='native-director'||intent.cast?.length!==1)fail(shot.id+': reviewed plan/implementation mismatch');
   if(!intent.camera?.adaptive)fail(shot.id+': reviewed adaptive camera missing');
   const actorId=intent.cast[0],ids=[intent.camera.target,...intent.camera.adaptive.secondary_targets];
   if(objects.has(actorId))fail(shot.id+': actor/prop ID collision');
   roi=t=>{
    const f=frame(t),z=actor.scale,pts=Object.values(f.pose).filter(v=>Array.isArray(v)&&v.length===2&&v.every(finite));
    const xs=pts.map(v=>f.x+v[0]*facing*z),ys=pts.map(v=>actor.y+v[1]*z),m=42*z;
    const result={[actorId]:{x:Math.min(...xs)-m,y:Math.min(...ys)-m,width:Math.max(...xs)-Math.min(...xs)+2*m,height:Math.max(...ys)-Math.min(...ys)+2*m}};
    for(const id of ids){
     if(id===actorId)continue;
     if(id==='environment'){if(!shot.camera?.environmentBox)fail(shot.id+': explicit environment ROI required');result[id]=shot.camera.environmentBox;continue;}
     const o=objects.get(id);if(!o)fail(shot.id+': no actual prop geometry '+id);
     const m=f.moved[id];result[id]={x:m?.x??o.x,y:m?.y??o.y,width:o.w,height:o.h};
    }
    return result;
   };
   const knots=times;
   const tracks=Object.fromEntries(ids.map(id=>[id,{keyframes:[]}]));
   for(const t of knots){const actual=roi(t);for(const id of ids){
    const b=actual[id],mx=Math.max(2,b.width*.025),my=Math.max(2,b.height*.025);
    // Slight conservative track padding leaves room for between-knot pose variation.
    tracks[id].keyframes.push({t,x:b.x-mx,y:b.y-my,width:b.width+2*mx,height:b.height+2*my});
   }}
   adaptivePlan=compileAdaptiveCamera({shot:intent,format:productionPlan.format,world:{x:wx,y:wy,width:w,height:h},tracks});
   const viewport={width:productionPlan.format.width,height:productionPlan.format.height};
   for(const t of knots){
    const actual=roi(t);
    verifyAdaptiveFrame(adaptivePlan,sampleAdaptiveCamera(adaptivePlan,t,viewport,actual),actual);
   }
   if(intent.camera.adaptive.join==='match'){
    if(!adaptiveShots.length)fail(shot.id+': matched join needs preceding native shot');
    auditAdaptiveJoin(adaptiveShots.at(-1),adaptivePlan,viewport);
   }
   adaptiveShots.push(adaptivePlan);
  }
  const storyboard=Object.freeze({id:shot.id,start,end:stop,line:typeof shot.line==='string'?shot.line:'',
   in:Object.freeze({type:'cut'}),camera:Object.freeze({version:2})});
  return Object.freeze({storyboard,frame,draw(g,t,viewport){
   const f=frame(t),actual=adaptivePlan?roi(t):null;
   const cam=adaptivePlan?verifyAdaptiveFrame(adaptivePlan,sampleAdaptiveCamera(adaptivePlan,t,viewport,actual),actual):sampleCamera(cameraPlan,t,viewport);
   g.fillStyle=set.light.sky;g.fillRect(0,0,viewport.width,viewport.height);
   cameraLayer(g,cam,1,ctx=>drawSet(ctx,set,{state:f.state,moved:f.moved,actors:[{
    layer:10,depth:actor.depth,paint:c=>drawFigure(c,{x:f.x,y:actor.y,s:actor.scale,facing,
     pose:f.pose,ink:actor.ink,inkFar:actor.legs,outfit:{top:'hoodie',color:actor.top,legs:actor.legs}})
   }]}));
  }});
 });
 if(planned&&(planned.size!==shots.length||productionPlan.shots.length!==shots.length||productionPlan.shots.some((s,i)=>s.id!==shots[i].storyboard.id)))fail('reviewed plan must match complete native director shot sequence');
 const result=Object.freeze({shots:Object.freeze(shots),duration:end,
  diagnostics:Object.freeze(diagnostics),storyboard:Object.freeze(shots.map(s=>s.storyboard))});
 compiled.add(result);
 return result;
}

// Check approval-bound shot IDs and time ranges without rewriting any project file.
export function checkDirectorStoryboard(plan, storyboard){
 if(!compiled.has(plan)||!Array.isArray(storyboard?.shots)||storyboard.shots.length!==plan.storyboard.length||
    Math.abs(storyboard.duration-plan.duration)>1e-7||!finite(storyboard.duration))fail('approved storyboard does not match plan');
 for(const [i,row] of plan.storyboard.entries()){
  const actual=storyboard.shots[i];
  if(actual?.id!==row.id||!finite(actual.start)||!finite(actual.end)||
     Math.abs(actual.start-row.start)>1e-7||Math.abs(actual.end-row.end)>1e-7||
     actual.camera?.version!==2)fail('approved storyboard mismatch at '+row.id);
 }
 return true;
}

export function installDirector(plan,{shotIds}={}){
 if(!compiled.has(plan))fail('install a compiled plan only');
 const selection=shotIds??plan.storyboard.map(s=>s.id);
 if(!Array.isArray(selection)||!selection.length||new Set(selection).size!==selection.length)fail('invalid shot selection');
 const byId=new Map(plan.shots.map(s=>[s.storyboard.id,s]));
 const shots=selection.map(key=>{
  if(!byId.has(key)||getShot(key))fail('missing or already registered shot: '+key);
  return byId.get(key);
 });
 for(const shot of shots)registerShot(shot.storyboard.id,{draw(g,t){shot.draw(g,t,{width:E.W,height:E.H});}});
}
