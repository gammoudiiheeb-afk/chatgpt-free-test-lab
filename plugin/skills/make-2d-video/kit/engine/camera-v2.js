// Cinematic Camera V2: bounded world-space framing sampled only from time.
// No DOM, random values, accumulated delta-time, or previous-frame state.
import { recordCameraFrame } from './visual-qc-observer.js';

export const CAMERA_MODES = Object.freeze(['locked','pan','dolly','follow','reveal','two','insert']);
export const CAMERA_LENSES = Object.freeze({wide:790/800,two:565/800,medium:490/800,close:280/800,insert:168/800});
const plans = new WeakSet();
const fallback = (v,d) => v===undefined?d:v;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a+(b-a)*t;
const smooth = t => t*t*t*(t*(t*6-15)+10);
const finite = (v,name) => { if(typeof v!=='number'||!Number.isFinite(v))throw new TypeError(`${name} must be finite`);return v; };
const positive = (v,name) => {finite(v,name);if(v<=0)throw new RangeError(`${name} must be positive`);return v;};
const nonnegative = (v,name) => {finite(v,name);if(v<0)throw new RangeError(`${name} must be nonnegative`);return v;};
const object = (v,name) => {if(!v||typeof v!=='object'||Array.isArray(v))throw new TypeError(`${name} must be an object`);return v;};
const freeze = value => {if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
const copyBox = (value,name,defaultOrigin=false) => {
  object(value,name);
  const b={x:finite(fallback(value.x,defaultOrigin?0:undefined),`${name}.x`),y:finite(fallback(value.y,defaultOrigin?0:undefined),`${name}.y`),
    width:positive(value.width,`${name}.width`),height:positive(value.height,`${name}.height`)};
  finite(b.x+b.width,`${name} right edge`);finite(b.y+b.height,`${name} bottom edge`);
  if(b.x+b.width<=b.x||b.y+b.height<=b.y)throw new RangeError(`${name} extent is too small for its coordinate precision`);
  return b;
};
const pose = (v,name,height) => {object(v,name);return {x:finite(v.x,`${name}.x`),y:finite(v.y,`${name}.y`),height:positive(fallback(v.height,height),`${name}.height`)};};

/**
 * Create once per shot. Targets are explicit world-space regions of interest:
 * {id,box:{x,y,width,height}} or {id,keyframes:[{t,x,y,width,height},...] }.
 * Keyframes interpolate linearly; the camera's tracking filter is analytic.
 * Lens presets are visible-height fractions of this world's height, not pixels.
 */
export function createCameraPlan(spec) {
  object(spec,'camera plan');
  const world=copyBox(spec.world,'world',true),duration=positive(spec.duration,'duration');
  const mode=fallback(spec.mode,'locked');
  if(!CAMERA_MODES.includes(mode))throw new RangeError(`Unknown camera mode ${String(mode)}`);
  if(spec.lens!==undefined&&!Object.hasOwn(CAMERA_LENSES,spec.lens))throw new RangeError(`Unknown camera lens ${String(spec.lens)}`);
  const lens=fallback(spec.lens,mode==='two'?'two':mode==='insert'?'insert':'medium');
  const height=positive(fallback(spec.height,world.height*CAMERA_LENSES[lens]),'height');
  const minHeight=nonnegative(fallback(spec.minHeight,0),'minHeight');
  const maxHeight=spec.maxHeight===undefined?null:positive(spec.maxHeight,'maxHeight');
  if(maxHeight!==null&&maxHeight<minHeight)throw new RangeError('maxHeight must be >= minHeight');
  const margins=object(fallback(spec.safeArea,{}),'safeArea'),comp=object(fallback(spec.composition,{}),'composition');
  const composition={x:finite(fallback(comp.x,.5),'composition.x'),y:finite(fallback(comp.y,.5),'composition.y'),
    headroom:nonnegative(fallback(comp.headroom,0),'composition.headroom'),lookRoom:nonnegative(fallback(comp.lookRoom,0),'composition.lookRoom'),
    facing:finite(fallback(comp.facing,0),'composition.facing')};
  if(![-1,0,1].includes(composition.facing))throw new RangeError('composition.facing must be -1, 0, or 1');
  const safeArea={left:nonnegative(fallback(margins.left,.08),'safeArea.left'),right:nonnegative(fallback(margins.right,.08),'safeArea.right'),
    top:nonnegative(fallback(margins.top,.08),'safeArea.top')+composition.headroom,bottom:nonnegative(fallback(margins.bottom,.12),'safeArea.bottom')};
  if(safeArea.left+safeArea.right>=1||safeArea.top+safeArea.bottom>=1)throw new RangeError('safeArea margins and headroom must leave a positive frame');
  const anchor={x:composition.x-composition.facing*composition.lookRoom,y:composition.y};
  if(anchor.x<=safeArea.left||anchor.x>=1-safeArea.right||anchor.y<=safeArea.top||anchor.y>=1-safeArea.bottom)
    throw new RangeError('composition anchor including lookRoom must lie inside the safe area');
  if(!Array.isArray(fallback(spec.targets,[])))throw new TypeError('targets must be an array');
  const ids=new Set(),targets=Array.from(fallback(spec.targets,[]),(target,i)=>{
    object(target,`targets[${i}]`);
    if(typeof target.id!=='string'||!target.id.trim()||ids.has(target.id))throw new TypeError('target IDs must be unique nonempty strings');
    ids.add(target.id);
    if((target.box!==undefined)===(target.keyframes!==undefined))throw new TypeError(`target ${target.id} needs exactly one of box or keyframes`);
    if(target.box!==undefined)return {id:target.id,box:copyBox(target.box,`target ${target.id}`)};
    if(!Array.isArray(target.keyframes)||target.keyframes.length<1)throw new TypeError(`target ${target.id} needs keyframes`);
    let previous=-Infinity;
    const keyframes=Array.from(target.keyframes,(key,j)=>{
      object(key,`target ${target.id} keyframe`);const t=finite(key.t,`target ${target.id} keyframe time`);
      if(t<0||t>duration||t<=previous||(j===0&&t!==0))throw new RangeError('target keyframes must start at 0 and increase within duration');
      previous=t;return {t,...copyBox(key,`target ${target.id} keyframe`)};
    });
    return {id:target.id,keyframes};
  });
  if(['follow','two','insert'].includes(mode)&&!targets.length)throw new TypeError(`${mode} camera needs targets`);
  if(mode==='two'&&targets.length<2)throw new TypeError('two camera needs at least two targets');
  const from=spec.from===undefined?null:pose(spec.from,'from',height),to=spec.to===undefined?null:pose(spec.to,'to',height);
  if(['pan','dolly','reveal'].includes(mode)&&(!from||!to))throw new TypeError(`${mode} camera needs from and to poses`);
  if(['follow','two','insert'].includes(mode)&&(from||to))throw new TypeError(`${mode} camera uses targets, not from/to poses`);
  if(mode==='locked'&&to)throw new TypeError('locked camera does not use a to pose');
  const smoothing=nonnegative(fallback(spec.smoothing,.25),'smoothing'),lookAhead=nonnegative(fallback(spec.lookAhead,.15),'lookAhead');
  if(spec.fit!==undefined&&typeof spec.fit!=='boolean')throw new TypeError('fit must be boolean');
  const plan=freeze({schema:'aitrends.camera-plan.v2',world,duration,mode,lens,height,minHeight,maxHeight,from,to,targets,safeArea,
    composition,anchor,smoothing,lookAhead,fit:fallback(spec.fit,true)});
  plans.add(plan);return plan;
}

function targetAt(target,t) {
  if(target.box)return {...target.box};
  const keys=target.keyframes;
  for(let i=1;i<keys.length;i++)if(t<keys[i].t){const a=keys[i-1],b=keys[i],k=(t-a.t)/(b.t-a.t);
    return {x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k),width:lerp(a.width,b.width,k),height:lerp(a.height,b.height,k)};}
  const {x,y,width,height}=keys.at(-1);return {x,y,width,height};
}

// Exact first-order low-pass response to piecewise-linear input. Every call
// replays authored knots, not rendered frames; workers/seeks give identical poses.
function filteredTargetAt(target,t,tau) {
  if(target.box||tau===0||t===0)return targetAt(target,t);
  const keys=target.keyframes,fields=['x','y','width','height'];
  let result=targetAt(target,0),start=0;
  for(let i=0;start<t;i++){
    const a=keys[Math.min(i,keys.length-1)],b=keys[Math.min(i+1,keys.length-1)];
    const end=i+1<keys.length?Math.min(t,b.t):t,d=end-start;
    if(d<=0)break;
    const decay=Math.exp(-d/tau),next={};
    for(const key of fields){const slope=a===b?0:(b[key]-a[key])/(b.t-a.t);
      // expm1 avoids cancellation for small intervals relative to smoothing.
      const oneMinusDecay=-Math.expm1(-d/tau);
      next[key]=result[key]*decay+a[key]*oneMinusDecay+slope*(d-tau*oneMinusDecay);}
    result=next;start=end;
  }
  return result;
}

function union(boxes) {
  if(!boxes.length)return null;
  const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
  return {x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y};
}
const issue=(issues,code,severity,message,targetId)=>issues.push({code,severity,message,...(targetId===undefined?{}:{targetId})});

function solve(plan,t,viewport,issues,actualBoxes=null) {
  const {world,mode,safeArea:safe,anchor}=plan,aspect=viewport.width/viewport.height;
  positive(aspect,'viewport aspect');
  const maxWorldHeight=Math.min(world.height,world.width/aspect);
  positive(maxWorldHeight,'world height at viewport aspect');
  const limit=Math.min(maxWorldHeight,plan.maxHeight??Infinity);
  const tracking=['follow','two','insert'].includes(mode);
  const targetTime=mode==='locked'?0:t;
  const planned=plan.targets.map(target=>targetAt(target,targetTime));
  // Preserve authored aim and timing. Fit the union of the planned envelope and
  // the exact rendered ROI, so interpolation cannot hide a limb at the margin.
  // Locked cameras must never move in response to live bounds.
  const group=union(actualBoxes&&mode!=='locked'?[...planned,...actualBoxes.values()]:planned);
  let desiredHeight=plan.height,cx,cy,aimGroup=union(planned);
  if(tracking){
    const future=clamp(t+(mode==='follow'?plan.lookAhead:0),0,plan.duration);
    aimGroup=union(plan.targets.map(target=>filteredTargetAt(target,future,plan.smoothing)));
  }
  if(['pan','dolly','reveal'].includes(mode)){
    const k=smooth(clamp(t/plan.duration,0,1));
    cx=lerp(plan.from.x,plan.to.x,k);cy=lerp(plan.from.y,plan.to.y,k);
    desiredHeight=Math.exp(lerp(Math.log(plan.from.height),Math.log(plan.to.height),k));
  }else if(plan.from){cx=plan.from.x;cy=plan.from.y;desiredHeight=plan.from.height;}
  if(plan.fit&&group){
    // Respect the requested anchor when feasible; retain full current ROI even
    // while the analytically filtered aim lags or looks ahead.
    const fitH=Math.max(group.height/(2*Math.min(anchor.y-safe.top,1-safe.bottom-anchor.y)),
      group.width/(2*aspect*Math.min(anchor.x-safe.left,1-safe.right-anchor.x)));
    desiredHeight=Math.max(desiredHeight,fitH);
  }
  desiredHeight=Math.max(desiredHeight,plan.minHeight);
  const height=Math.min(desiredHeight,limit),width=height*aspect;
  positive(height,'resolved camera height');positive(width,'resolved camera width');
  if(desiredHeight>limit*(1+1e-9))issue(issues,'WORLD_FIT_LIMIT','warning','Requested framing exceeded world or maxHeight limits; zoom was constrained.');
  if(cx===undefined){
    const ax=aimGroup?aimGroup.x+aimGroup.width/2:world.x+world.width/2;
    const ay=aimGroup?aimGroup.y+aimGroup.height/2:world.y+world.height/2;
    cx=ax+(.5-anchor.x)*width;cy=ay+(.5-anchor.y)*height;
  }
  const original={x:cx,y:cy};
  const bounds={x:[world.x+width/2,world.x+world.width-width/2],y:[world.y+height/2,world.y+world.height-height/2]};
  // Find the feasible center interval per axis. If safe framing conflicts with
  // world edges, first preserve visibility, then report the margin sacrifice.
  const constrain=(center,range,start,size,extent,near,far)=>{
    if(plan.fit&&group){
      let low=Math.max(range[0],start+size-(.5-far)*extent),high=Math.min(range[1],start+(.5-near)*extent);
      if(low<=high+1e-9)return clamp(center,low,Math.max(low,high));
      low=Math.max(range[0],start+size-extent/2);high=Math.min(range[1],start+extent/2);
      if(low<=high+1e-9)return clamp(center,low,Math.max(low,high));
    }
    return clamp(center,range[0],Math.max(range[0],range[1]));
  };
  cx=constrain(cx,bounds.x,group?.x,group?.width,width,safe.left,safe.right);
  cy=constrain(cy,bounds.y,group?.y,group?.height,height,safe.top,safe.bottom);
  if(Math.abs(cx-original.x)>width*1e-7||Math.abs(cy-original.y)>height*1e-7)
    issue(issues,'COMPOSITION_CONSTRAINED','info','Camera center was adjusted to preserve target visibility or world containment.');
  return {cx,cy,height,width,scale:viewport.height/height};
}

/** Sample any timestamp in any order. Out-of-range finite time holds endpoints. */
export function sampleCamera(plan,t,viewport,{actualTargets}={}) {
  if(!plans.has(plan))throw new TypeError('Use createCameraPlan before sampleCamera');
  t=clamp(finite(t,'camera time'),0,plan.duration);object(viewport,'viewport');
  viewport={width:positive(viewport.width,'viewport.width'),height:positive(viewport.height,'viewport.height')};
  let actualBoxes=null;
  if(actualTargets!==undefined){
    object(actualTargets,'actualTargets');
    if(Object.keys(actualTargets).length!==plan.targets.length||plan.targets.some(target=>!Object.hasOwn(actualTargets,target.id)))
      throw new TypeError('actualTargets must contain exactly the declared target IDs');
    actualBoxes=new Map(plan.targets.map(target=>[target.id,copyBox(actualTargets[target.id],'actual target '+target.id)]));
  }
  const issues=[],pose=solve(plan,plan.mode==='locked'?0:t,viewport,issues,actualBoxes);
  for(const [key,value]of Object.entries(pose))finite(value,`camera ${key}`);
  positive(pose.scale,'camera scale');
  const state={schema:'aitrends.camera-state.v2',time:t,mode:plan.mode,fit:plan.fit,...pose,viewport,world:plan.world,
    visible:{x:pose.cx-pose.width/2,y:pose.cy-pose.height/2,width:pose.width,height:pose.height},safeArea:plan.safeArea,targets:[],issues};
  const eps=Math.max(viewport.width,viewport.height)*1e-7,w=plan.world;
  for(const target of plan.targets){
    const box=actualBoxes?actualBoxes.get(target.id):targetAt(target,t),point=worldToScreen(state,box),screen={x:point.x,y:point.y,width:positive(box.width*pose.scale,'target screen width'),height:positive(box.height*pose.scale,'target screen height')};
    state.targets.push({id:target.id,box,screen});
    if(box.x<w.x-1e-7||box.y<w.y-1e-7||box.x+box.width>w.x+w.width+1e-7||box.y+box.height>w.y+w.height+1e-7)
      issue(issues,'TARGET_OUTSIDE_WORLD',plan.fit?'error':'warning','Declared target region extends outside the drawable world.',target.id);
    if(screen.x<-eps||screen.y<-eps||screen.x+screen.width>viewport.width+eps||screen.y+screen.height>viewport.height+eps)
      issue(issues,'TARGET_CLIPPED',plan.fit?'error':'info',plan.fit?'Target region cannot fit in the viewport under current constraints.':'Target region is cropped by the authored fit:false camera.',target.id);
    else if(screen.x<plan.safeArea.left*viewport.width-eps||screen.y<plan.safeArea.top*viewport.height-eps||
      screen.x+screen.width>(1-plan.safeArea.right)*viewport.width+eps||screen.y+screen.height>(1-plan.safeArea.bottom)*viewport.height+eps)
      issue(issues,'SAFE_AREA_OVERFLOW','warning','Target remains visible but crosses the reserved safe area.',target.id);
  }
  return freeze(state);
}

function transform(state,depth,options) {
  if(!state||state.schema!=='aitrends.camera-state.v2')throw new TypeError('Expected a Camera V2 sample');
  nonnegative(depth,'layer depth');
  const origin=options?.origin??{x:state.world.x+state.world.width/2,y:state.world.y+state.world.height/2};
  object(origin,'layer origin');finite(origin.x,'layer origin.x');finite(origin.y,'layer origin.y');
  const cx=origin.x+(state.cx-origin.x)*depth,cy=origin.y+(state.cy-origin.y)*depth;
  finite(cx,'layer center.x');finite(cy,'layer center.y');positive(state.scale,'camera scale');
  return {cx,cy,scale:state.scale};
}

/** Translate world coordinates into logical viewport pixels; depth 1 is geometry. */
export function worldToScreen(state,point,depth=1,options={}) {
  object(point,'world point');finite(point.x,'world point.x');finite(point.y,'world point.y');
  const tr=transform(state,depth,options);
  return {x:finite(state.viewport.width/2+(point.x-tr.cx)*tr.scale,'screen point.x'),
    y:finite(state.viewport.height/2+(point.y-tr.cy)*tr.scale,'screen point.y')};
}
export function screenToWorld(state,point,depth=1,options={}) {
  object(point,'screen point');finite(point.x,'screen point.x');finite(point.y,'screen point.y');
  const tr=transform(state,depth,options);
  return {x:finite(tr.cx+(point.x-state.viewport.width/2)/tr.scale,'world point.x'),
    y:finite(tr.cy+(point.y-state.viewport.height/2)/tr.scale,'world point.y')};
}

/** Apply one camera consistently to world layers. Depth changes translation only.
 * Decorative parallax layers need their own overscan; bounds guarantee applies
 * to depth 1. Do not combine this with core.layer or a second camera transform.
 */
export function cameraLayer(g,state,depth,draw,options={}) {
  if(typeof draw!=='function')throw new TypeError('cameraLayer needs a draw callback');
  const tr=transform(state,depth,options);
  if(depth===1)recordCameraFrame(state);
  g.save();
  try{g.translate(state.viewport.width/2,state.viewport.height/2);g.scale(tr.scale,tr.scale);g.translate(-tr.cx,-tr.cy);draw(g,state);}
  finally{g.restore();}
}
