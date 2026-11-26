// Scene-global, camera-independent state. Compilation replays the authored
// timeline once; render/seek never mutates a snapshot or advances simulation.
// Identity, numeric channels and socket attachments are generic, not asset kinds.
const fail=s=>{throw new RangeError('Scene Continuity: '+s);};
const own=(o,k)=>Object.hasOwn(o,k);
const id=s=>typeof s==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(s)&&!['constructor','prototype','__proto__'].includes(s);
const finite=Number.isFinite;
const smooth=u=>u*u*(3-2*u);
const copy=o=>JSON.parse(JSON.stringify(o));
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
function validate(o){
 if(o===null||typeof o==='string'||typeof o==='boolean'||finite(o))return;
 if(!o||typeof o!=='object'||(!Array.isArray(o)&&Object.getPrototypeOf(o)!==Object.prototype))fail('state must be finite plain JSON');
 for(const [k,v] of Object.entries(o)){if(['__proto__','prototype','constructor'].includes(k))fail('reserved key');validate(v);}
}
const point=p=>p&&finite(p.x)&&finite(p.y);
/** initial.actors: stable ID -> numeric controls / identity metadata.
 * initial.objects: stable ID -> {x,y,...numeric channels/metadata}.
 * events: {kind:'tween',entity:'actors'|'objects',id,channel,start,end,to,ease?}
 * or {kind:'attach',frame,id,actor,socket,offset:{x,y}} / {kind:'detach',frame,id}.
 * sampleActor(id, controls, frame, fps, freeObjects) -> { ...rig, sockets:{name:{x,y}} }.
 * It must be a pure sampler. freeObjects excludes position derived from live
 * attachment sockets (held objects use their last authored free transform).
 * Attachment at an exact frame must meet the socket; detach preserves transform.
 * Each shot uses absolute scene frame (shot start + local frame). No camera data.
 */
export function compileSceneContinuity({fps=24,totalFrames,initial,events=[],sampleActor}){
 if(!Number.isInteger(fps)||fps<=0||fps>120||!Number.isInteger(totalFrames)||totalFrames<1||totalFrames>fps*180||typeof sampleActor!=='function'||!Array.isArray(events)||events.length>1000)fail('invalid timeline');
 validate(initial);validate(events);const state=copy(initial);
 for(const group of ['actors','objects']){
  if(!state[group]||typeof state[group]!=='object'||Array.isArray(state[group])||Object.keys(state[group]).length>128)fail('invalid '+group);
  for(const [key,v] of Object.entries(state[group]))if(!id(key)||!v||typeof v!=='object'||Array.isArray(v)||(group==='objects'&&(!point(v)||own(v,'attachment'))))fail('invalid entity '+key);
 }
 const eventsByFrame=new Map(),spans=new Map();
 for(const event of events){
  const e=copy(event);if(!e||!['tween','attach','detach'].includes(e.kind)||!id(e.id))fail('unknown event');
  const at=e.kind==='tween'?e.start:e.frame;
  if(!Number.isInteger(at)||at<0||at>totalFrames)fail('invalid event frame');
  if(e.kind==='tween'){
   if(!['actors','objects'].includes(e.entity)||!own(state[e.entity],e.id)||!id(e.channel)||!own(state[e.entity][e.id],e.channel)||!finite(state[e.entity][e.id][e.channel])||!finite(e.to)||!Number.isInteger(e.end)||e.end<=at||e.end>totalFrames||!['smooth','linear'].includes(e.ease??'smooth'))fail('invalid tween');
   const key=e.entity+'/'+e.id+'/'+e.channel,old=spans.get(key)??[];
   if(old.some(s=>at<s.end&&e.end>s.start))fail('overlapping channel '+key);
   old.push(e);spans.set(key,old);
  }else{
   if(!own(state.objects,e.id))fail('unknown object '+e.id);
   if(e.kind==='attach'&&(!id(e.actor)||!own(state.actors,e.actor)||!id(e.socket)||!point(e.offset??{x:0,y:0})))fail('invalid attachment');
  }
  const row=eventsByFrame.get(at)??[];if(e.kind!=='tween'&&row.some(x=>x.kind!=='tween'&&x.id===e.id))fail('ambiguous attachment boundary');row.push(e);eventsByFrame.set(at,row);
 }
 const active=new Map(),links=new Map(),frames=[];
 const socket=(actors,a)=>{const s=actors[a.actor]?.sockets?.[a.socket];if(!point(s))fail('missing socket '+a.actor+'/'+a.socket);return {x:s.x+a.offset.x,y:s.y+a.offset.y};};
 for(let f=0;f<=totalFrames;f++){
  for(const [key,e] of active){const u=(f-e.start)/(e.end-e.start),w=e.ease==='linear'?u:smooth(u);state[e.entity][e.id][e.channel]=f===e.end?e.to:e.from+(e.to-e.from)*w;if(f===e.end)active.delete(key);}
  const row=eventsByFrame.get(f)??[];
  for(const e of row.filter(x=>x.kind==='tween')){
   if(e.entity==='objects'&&['x','y'].includes(e.channel)&&links.has(e.id))fail('cannot tween held position');
   active.set(e.entity+'/'+e.id+'/'+e.channel,{...e,from:state[e.entity][e.id][e.channel]});
  }
  const freeObjects=freeze(copy(state.objects)),actors={};
  for(const [key,controls] of Object.entries(state.actors)){
   const result=sampleActor(key,freeze(copy(controls)),f,fps,freeObjects);validate(result);
   if(!result||!result.sockets||typeof result.sockets!=='object'||Object.entries(result.sockets).some(([k,p])=>!id(k)||!point(p)))fail('invalid actor sockets '+key);
   actors[key]=copy(result);
  }
  // Resolve held positions using the same sampled rig, including on release.
  const position=a=>socket(actors,a);
  for(const e of row.filter(x=>x.kind!=='tween')){
   if(e.kind==='detach'){
    const a=links.get(e.id);if(!a)fail('detach without attachment');Object.assign(state.objects[e.id],position(a));links.delete(e.id);
   }else{
    if(links.has(e.id)||[...links.values()].some(a=>a.actor===e.actor&&a.socket===e.socket)||[...active.values()].some(t=>t.entity==='objects'&&t.id===e.id&&['x','y'].includes(t.channel)))fail('occupied attachment or active position tween');
    const a={actor:e.actor,socket:e.socket,offset:copy(e.offset??{x:0,y:0})},p=position(a),o=state.objects[e.id];
    if(Math.hypot(p.x-o.x,p.y-o.y)>1e-4)fail('attachment would teleport '+e.id+' at frame '+f);
    links.set(e.id,a);
   }
  }
  const objects=copy(state.objects);
  for(const [key,a] of links){Object.assign(objects[key],position(a),{attachment:copy(a)});}
  frames.push(freeze({schema:'aitrends.scene-state.v1',frame:f,time:f/fps,actors,controls:copy(state.actors),objects}));
 }
 const sample=frame=>{if(!Number.isInteger(frame)||frame<0||frame>totalFrames)fail('frame outside scene');return frames[frame];};
 return Object.freeze({schema:'aitrends.scene-continuity.v1',fps,totalFrames,sample});
}
