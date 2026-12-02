// Bounded deterministic shot-wide 2D/2.5D staging. No pixel inference or per-frame repositioning.
// Author supplies legal candidates and native item factories; engine selects placements and a camera.
import {createCameraPlan,sampleCamera,worldToScreen} from './camera-v2.js';
import {validateLayout,drawLayout} from './scene-layout.js';
import {recordCompositionFrame} from './visual-qc-observer.js';
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,95}$/.test(v);
const between=(n,a,b)=>finite(n)&&n>=a&&n<=b;
const num=(v,name,a,b)=>{if(!between(v,a,b))throw new RangeError('Composition invalid '+name);return v;};
const box=b=>{if(!b||![b.x,b.y,b.width,b.height].every(finite)||b.width<=0||b.height<=0)throw new TypeError('Invalid composition box');return {x:b.x,y:b.y,width:b.width,height:b.height};};
const endX=b=>b.x+b.width,endY=b=>b.y+b.height;
const inside=(a,b)=>a.x>=b.x-1e-6&&a.y>=b.y-1e-6&&endX(a)<=endX(b)+1e-6&&endY(a)<=endY(b)+1e-6;
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
const union=bs=>{const x=Math.min(...bs.map(b=>b.x)),y=Math.min(...bs.map(b=>b.y));return {x,y,width:Math.max(...bs.map(endX))-x,height:Math.max(...bs.map(endY))-y};};
const deepFreeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))deepFreeze(v);Object.freeze(o);}return o;};
const plans=new WeakMap();
const defaults={subject:{target:.36,min:.13,max:.78,weight:4},support:{target:.26,min:.09,max:.70,weight:2},context:{target:.23,min:.07,max:.85,weight:1}};
function candidates(obj){
 if(!Array.isArray(obj.positions)||!obj.positions.length||obj.positions.length>12||!Array.isArray(obj.scales)||!obj.scales.length||obj.scales.length>5)throw new TypeError('Composition requires bounded position and scale candidates');
 const out=[];
 for(const p of obj.positions){
  if(!p||!id(p.zone)||!finite(p.x)||!finite(p.y))throw new TypeError('Invalid composition position');
  for(const scale of obj.scales){num(scale,'scale',.05,20);out.push({zone:p.zone,x:p.x,y:p.y,scale});}
 }
 const keys=new Set();return out.filter(p=>{const k=JSON.stringify(p);if(keys.has(k))return false;keys.add(k);return true;}).sort((a,b)=>a.zone.localeCompare(b.zone)||a.x-b.x||a.y-b.y||a.scale-b.scale);
}
function normalized(spec){
 if(!spec||!id(spec.id)||!Array.isArray(spec.objects)||!spec.objects.length||spec.objects.length>8)throw new TypeError('Expected 1-8 composition objects');
 const world=box(spec.world),duration=num(spec.duration,'duration',.1,120),fps=num(spec.fps??24,'fps',1,60);
 if(!Number.isInteger(fps)||Math.ceil(duration*fps)>3600)throw new RangeError('Composition exceeds bounded timeline');
 const safe={left:.07,right:.07,top:.12,bottom:.08,...spec.safeArea};
 for(const v of Object.values(safe))num(v,'safe margin',0,.45);
 if(safe.left+safe.right>=.85||safe.top+safe.bottom>=.85)throw new RangeError('Insufficient composition safe area');
 const anchor={x:.42,y:.53,...spec.anchor};
 num(anchor.x,'anchor x',safe.left,1-safe.right);num(anchor.y,'anchor y',safe.top,1-safe.bottom);
 const objects=[...spec.objects].sort((a,b)=>a.id.localeCompare(b.id)).map(o=>{
  if(!id(o.id)||!Object.hasOwn(defaults,o.role)||typeof o.build!=='function')throw new TypeError('Invalid composition object');
  const r={...defaults[o.role],...o.size};
  num(r.min,'minimum screen size',.02,.95);num(r.max,'maximum screen size',r.min,.98);num(r.target,'target screen size',r.min,r.max);num(r.weight,'role weight',.01,20);
  const cs=candidates(o),preferredScale=num(o.preferredScale??cs[0].scale,'preferred scale',.05,20);
  return {id:o.id,role:o.role,build:o.build,cs,size:r,preferredScale,preferredX:o.preferredX??null};
 });
 if(new Set(objects.map(o=>o.id)).size!==objects.length||!objects.some(o=>o.role==='subject'))throw new Error('Unique IDs and a subject are required');
 const combinationCount=objects.reduce((n,o)=>n*o.cs.length,1);
 const budget=num(spec.budget??1800,'search budget',1,5000);
 if(combinationCount>budget)throw new RangeError('Composition search budget exceeded; reduce candidates');
 return {id:spec.id,world,duration,fps,safe,anchor,objects,combinationCount,layout:spec.layout,fixed:spec.fixed??(()=>[]),cameraTravel:num(spec.cameraTravel??.20,'camera travel fraction',0,.5),maxHeight:num(spec.maxHeight??world.height,'max camera height',1,world.height)};
}
function instantiate(o,p,t){
 const item=o.build(Object.freeze({...p,t}));
 if(!item||item.id!==o.id||item.zone!==p.zone)throw new Error('Composition factory returned mismatched identity/zone');
 // A subject cannot be downgraded by its factory. Existing Layout checks all registered items.
 if(o.role==='subject'&&!item.protected)throw new Error('Composition subject must be protected');
 box(item.bounds);
 return item;
}
function screen(b,c){const p=worldToScreen(c,{x:b.x,y:b.y});return {x:p.x/c.viewport.width,y:p.y/c.viewport.height,width:b.width*c.scale/c.viewport.width,height:b.height*c.scale/c.viewport.height};}
function measure(spec,items,camera){
 const byId=new Map(items.map(i=>[i.id,i])),issues=[],metrics=[];let cost=0,weightedX=0,totalWeight=0;
 const safe={x:spec.safe.left,y:spec.safe.top,width:1-spec.safe.left-spec.safe.right,height:1-spec.safe.top-spec.safe.bottom};
 for(const o of spec.objects){
  const item=byId.get(o.id);if(!item){issues.push({id:o.id,code:'MISSING_COMPOSITION_OBJECT'});continue;}
  const b=screen(item.bounds,camera),size=Math.max(b.width,b.height),cx=b.x+b.width/2,cy=b.y+b.height/2,w=o.size.weight;
  if(!inside(b,safe))issues.push({id:o.id,code:'COMPOSITION_SAFE_AREA'});
  if(size<o.size.min-1e-6||size>o.size.max+1e-6)issues.push({id:o.id,code:'COMPOSITION_SIZE'});
  cost+=w*(size-o.size.target)**2;
  if(o.role==='subject')cost+=w*.60*((cx-spec.anchor.x)**2+(cy-spec.anchor.y)**2);
  weightedX+=cx*w;totalWeight+=w;
  metrics.push({id:o.id,role:o.role,rect:b,size});
 }
 if(totalWeight)cost+=.3*(weightedX/totalWeight-.5)**2;
 return {issues,metrics,cost};
}
const times=(d,f)=>Array.from({length:Math.ceil(d*f)+1},(_,i)=>Math.min(d,i/f));
function checkedFrame(s,chosen,cameraPlan,t,v){
 const camera=sampleCamera(cameraPlan,t,v),items=[...s.fixed(t),...s.objects.map((o,i)=>instantiate(o,chosen[i],t))];
 const layout=validateLayout(s.layout,items,camera),m=measure(s,items,camera);
 return {items,camera,layout,m,ok:layout.status==='PASS'&&!m.issues.length&&!camera.issues.some(i=>i.severity==='error')};
}
function chooseCamera(s,envelope,first,last,v){
 const aspect=v.width/v.height,sw=1-s.safe.left-s.safe.right,sh=1-s.safe.top-s.safe.bottom;
 const minH=Math.max(envelope.width/(aspect*sw),envelope.height/sh)*1.035;
 const maxH=Math.min(s.maxHeight,s.world.height,s.world.width/aspect);
 if(minH>maxH)return [];
 const out=[];
 for(const multiplier of [1,1.12,1.28,1.5]){
  const h=minH*multiplier;if(h>maxH+1e-6)continue;
  const w=h*aspect,cx=envelope.x+envelope.width/2+(.5-s.anchor.x)*w*.55,cy=envelope.y+envelope.height/2+(.5-s.anchor.y)*h*.55;
  const dx=(last.x-first.x)*s.cameraTravel,dy=(last.y-first.y)*s.cameraTravel;
  const from={x:cx-dx/2,y:cy-dy/2,height:h},to={x:cx+dx/2,y:cy+dy/2,height:h};
  // Constant shot-wide envelope forces an invariant safety constraint during pan.
  const p=createCameraPlan({world:s.world,duration:s.duration,mode:'pan',from,to,fit:true,height:h,minHeight:h,maxHeight:h,safeArea:s.safe,targets:[{id:'composition-envelope',box:envelope}]});
  out.push(p);
 }
 return out;
}
function center(items){const b=union(items.map(i=>i.bounds));return {x:b.x+b.width/2,y:b.y+b.height/2};}
export function solveComposition(spec,viewport){
 const s=normalized(spec),v={width:num(viewport?.width,'viewport width',1,10000),height:num(viewport?.height,'viewport height',1,10000)};
 const ticks=times(s.duration,s.fps);
 // Precompute candidate envelopes at every output tick, then rank complete assignments
 // using coarse time samples; shortlisted assignments receive the complete frame check.
 const candidatesByObject=s.objects.map(o=>o.cs.map(p=>{
  const samples=ticks.map(t=>instantiate(o,p,t));
  const envelope=union(samples.map(i=>i.bounds));
  return {p,envelope,samples};
 }));
 const probes=[...new Set([0,Math.floor((ticks.length-1)/4),Math.floor((ticks.length-1)/2),Math.floor((ticks.length-1)*.75),ticks.length-1])];
 const fixed=ticks.map(t=>s.fixed(t));
 const rank=[];let evaluated=0,rejected=0;
 function visit(selection,i){
  if(i<s.objects.length){for(const c of candidatesByObject[i])visit([...selection,c],i+1);return;}
  evaluated++;
  const envelope=union(selection.map(c=>c.envelope));if(!inside(envelope,s.world)){rejected++;return;}
  const first=center(selection.map(c=>c.samples[0])),last=center(selection.map(c=>c.samples.at(-1)));
  let accepted=false;
  for(const p of chooseCamera(s,envelope,first,last,v)){
   let cost=0,valid=true;
   for(const idx of probes){
    const camera=sampleCamera(p,ticks[idx],v),items=[...fixed[idx],...selection.map(c=>c.samples[idx])];
    const r=validateLayout(s.layout,items,camera),m=measure(s,items,camera);
    if(r.status!=='PASS'||m.issues.length||camera.issues.some(i=>i.severity==='error')){valid=false;break;}
    cost+=m.cost;
   }
   if(!valid)continue;
   accepted=true;cost/=probes.length;
   for(let j=0;j<selection.length;j++){
    const o=s.objects[j],q=selection[j].p;
    cost+=.05*(Math.log(q.scale/o.preferredScale))**2;
    if(finite(o.preferredX))cost+=.025*((q.x-o.preferredX)/s.world.width)**2;
   }
   const chosen=selection.map(c=>c.p),key=JSON.stringify(chosen)+':'+p.height;
   rank.push({chosen,plan:p,cost,key});
  }
  if(!accepted)rejected++;
 }
 visit([],0);rank.sort((a,b)=>a.cost-b.cost||a.key.localeCompare(b.key));
 let best=null,fullChecks=0,validated=0;
 // Check all ranked candidates until a feasible complete timeline is found.
 for(const r of rank){
  fullChecks++;
  let ok=true;for(const t of ticks){if(!checkedFrame(s,r.chosen,r.plan,t,v).ok){ok=false;break;}}
  if(ok){best=r;validated=ticks.length;break;}
 }
 if(!best)throw new Error('No feasible composition: '+s.id+' ('+evaluated+' combinations, '+rank.length+' ranked cameras)');
 const result=deepFreeze({schema:'aitrends.adaptive-composition.v1',id:s.id,viewport:v,duration:s.duration,fps:s.fps,choices:s.objects.map((o,i)=>({id:o.id,role:o.role,...best.chosen[i]})),cameraHeight:best.plan.height,score:best.cost,search:{evaluated,rejected,ranked:rank.length,fullChecks,validatedSamples:validated}});
 plans.set(result,{s,chosen:best.chosen,cameraPlan:best.plan,v});return result;
}
export function sampleComposition(plan,t){
 const state=plans.get(plan);if(!state)throw new TypeError('Use solveComposition first');
 num(t,'sample time',0,plan.duration+1e-7);
 const f=checkedFrame(state.s,state.chosen,state.cameraPlan,Math.min(t,plan.duration),state.v);
 if(!f.ok)throw new Error('Composition rejected at '+t+': '+JSON.stringify([...f.layout.issues,...f.m.issues,...f.camera.issues.filter(i=>i.severity==='error')]));
 return {items:f.items,camera:f.camera,metrics:f.m.metrics,score:f.m.cost};
}
export function drawComposition(g,plan,t,{drawSurface}={}){
 const state=plans.get(plan);if(!state)throw new TypeError('Invalid solved composition');
 const f=sampleComposition(plan,t),layout=drawLayout(g,state.s.layout,f.items,f.camera,{drawSurface});
 const evidence={schema:'aitrends.composition-frame.v1',status:'PASS',plan:plan.id,choices:plan.choices,viewport:plan.viewport,cameraHeight:plan.cameraHeight,metrics:f.metrics,drawOrder:layout.drawOrder,issues:[]};
 recordCompositionFrame(evidence);return evidence;
}
