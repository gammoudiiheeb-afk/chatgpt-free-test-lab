// Native Acting V2: deterministic world-space foot plants, fixed limb lengths,
// phase-based contact, and explicit solid geometry. No previous-frame state.
import {POSES} from './rig2d.js';
const fail=m=>{throw new RangeError('Acting V2: '+m)};
const check=(v,m)=>{if(!v)fail(m)};
const finite=Number.isFinite, clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t, lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
const norm=p=>Math.hypot(...p),dist=(a,b)=>norm(sub(a,b));
const rot=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a)];
const valid=p=>Array.isArray(p)&&p.length===2&&p.every(finite);
const sides=['F','B'], joints=['head','sh','hip','eF','hF','eB','hB','kF','fF','kB','fB'];
const base=POSES.stand;
// Near-extended resting legs, without an IK singularity.
const STAND_HIP=-102.8;
export const LIMB_LENGTHS=Object.freeze(Object.fromEntries(sides.map(s=>[s,Object.freeze({
 upper:dist(base.sh,base['e'+s]),lower:dist(base['e'+s],base['h'+s]),thigh:52,shin:52,
 bend:Math.sign((base['h'+s][0]-base.sh[0])*(base['e'+s][1]-base.sh[1])-(base['h'+s][1]-base.sh[1])*(base['e'+s][0]-base.sh[0]))})])));
function solveJoint(a,b,l1,l2,bend){
 const delta=sub(b,a),d=norm(delta);
 check(d>Math.abs(l1-l2)+1e-5&&d<l1+l2-1e-5,'contact outside reachable arc');
 const along=(l1*l1-l2*l2+d*d)/(2*d),off=Math.sqrt(Math.max(0,l1*l1-along*along));
 return [a[0]+delta[0]/d*along-delta[1]/d*off*bend,a[1]+delta[1]/d*along+delta[0]/d*off*bend];
}
function feet(p){
 for(const s of sides)p['k'+s]=solveJoint(p.hip,p['f'+s],52,52,-1);
 return p;
}
function arms(p,angles={F:0,B:0},bend=0){
 for(const s of sides){
  const upper=rot(sub(base['e'+s],base.sh),angles[s]);
  const lower=rot(sub(base['h'+s],base['e'+s]),angles[s]-bend);
  p['e'+s]=add(p.sh,upper);p['h'+s]=add(p['e'+s],lower);
 }
 return p;
}
export function neutralPoseV2(){
 const p=Object.fromEntries(joints.map(k=>[k,[...base[k]]]));
 for(const k of ['hip','sh','head','eF','hF','eB','hB'])p[k][1]+=STAND_HIP-base.hip[1];
 return feet(p);
}
// Integrated velocity profile: smooth acceleration/deceleration, constant middle.
function progress(t){
 const r=.18,u=clamp(t),area=x=>x*x*x-.5*x*x*x*x;
 if(u<r)return r*area(u/r)/(1-r);
 if(u>1-r)return 1-progress(1-u);
 return (u-r/2)/(1-r);
}
export function locomotionV2(t,{from,to,duration,scale=1,mode='walk'}){
 check([t,from,to,duration,scale].every(finite)&&duration>0&&scale>0&&['walk','run'].includes(mode),'invalid locomotion');
 const run=mode==='run',D=Math.abs(to-from)/scale,facing=to<from?-1:1;
 if(D<1e-6)return {x:from,facing,pose:neutralPoseV2(),contacts:{F:true,B:true},mode};
 const count=Math.max(2,2*Math.ceil(D/(2*(run?52:40)))),stride=D/count;
 check(count/duration<=(run?8:6),'locomotion cadence exceeds supported rig speed');
 const q=count*progress(t/duration),i=Math.min(count-1,Math.floor(q)),u=clamp(q-i);
 if(q===0||q===count)return {x:q===0?from:to,facing,pose:neutralPoseV2(),contacts:{F:true,B:true},mode};
 const root=q*stride,F=i%2===0,swing=F?'F':'B',support=F?'B':'F',p=neutralPoseV2(),contacts={F:true,B:true};
 const offset={F:base.fF[0],B:base.fB[0]};
 const plant=(s,j)=>j<0?offset[s]:((s==='F'&&j===count-2)||j===count-1?D:(j+1)*stride)+offset[s];
 const flightLift=run?10:0;
 for(const s of sides){
  const active=s===swing;
  const prior=active?i-2:i-1;
  const start=plant(s,prior);
  const release=active&&i>0?flightLift:0;
  const x=active?mix(start,plant(s,i),ease(u)):start;
  // A running support foot lifts near toe-off. The following swing starts at
  // that exact height; the final phase settles both feet onto stable plants.
  const y=active?-(release*(1-ease(u))+(run?30:18)*Math.sin(Math.PI*u)**2):
    -((run&&i<count-1)?flightLift*ease((u-.74)/.26):0);
  p['f'+s]=[x-root,y];contacts[s]=Math.abs(y)<1e-9;
 }
 const activity=ease(q/.8)*ease((count-q)/.8);
 const bob=(run?4:2.5)*(1-Math.cos(2*Math.PI*q))/2;
 // Compression during support, elevation during flight. Feasibility still
 // takes priority over expressive motion and never stretches the leg.
 const flight=run?Math.min(-p.fF[1],-p.fB[1]):0;
 let hy=STAND_HIP+((run?3:1.8)+bob)*activity-.65*flight;
 for(const s of sides){
  const f=p['f'+s],dx=f[0];
  check(Math.abs(dx)<103.8,'stride is unreachable');
  hy=Math.max(hy,f[1]-Math.sqrt(103.8**2-dx*dx));
 }
 const lean=(run?18:5)*activity;
 p.hip=[0,hy];p.sh=[lean,hy-Math.sqrt(74**2-lean**2)];
 p.head=[p.sh[0]+3+lean*.15,p.sh[1]-34];
 // Ipsilateral arm moves opposite the swinging leg, with natural elbow flex.
 const a=(run?.65:.42)*Math.sin(Math.PI*q)*activity;
 arms(p,{F:a,B:-a},(run?.74:.10)*activity);
 feet(p);
 return {x:from+facing*root*scale,facing,pose:p,contacts,mode};
}
// Feet remain fixed; seat support is expressed in rig units. Torso leans
// forward through the transfer, rather than linearly morphing disconnected joints.
export function seatTransitionV2(t,{duration=1,seatHeight=72,standUp=false}={}){
 check([t,duration,seatHeight].every(finite)&&duration>0&&seatHeight>=55&&seatHeight<=84,'invalid seat geometry');
 const q=standUp?1-ease(t/duration):ease(t/duration);
 const p=neutralPoseV2(),lean=24*Math.sin(Math.PI*q)**2;
 p.hip=[-35*q,mix(STAND_HIP,-seatHeight,q)];
 p.sh=[p.hip[0]+lean,p.hip[1]-Math.sqrt(74**2-lean**2)];
 p.head=[p.sh[0]+3+lean*.2,p.sh[1]-34];
 arms(p,{F:-.13*q,B:.08*q},.08*q);
 return feet(p);
}
const world=(p,a)=>[a.x+p[0]*a.scale*a.facing,a.y+p[1]*a.scale];
const local=(p,a)=>[(p[0]-a.x)*a.facing/a.scale,(p[1]-a.y)/a.scale];
function actorOK(a){
 check(a&&[a.x,a.y,a.scale].every(finite)&&a.scale>0&&[-1,1].includes(a.facing)&&a.pose&&joints.every(k=>valid(a.pose[k])),'invalid actor');
}
export function contactIKV2(actor,target,side='F'){
 actorOK(actor);check(sides.includes(side)&&valid(target),'invalid hand target');
 const p=Object.fromEntries(joints.map(k=>[k,[...actor.pose[k]]])),h=local(target,actor),l=LIMB_LENGTHS[side];
 p['e'+side]=solveJoint(p.sh,h,l.upper,l.lower,l.bend);p['h'+side]=h;
 return {pose:p,hand:[...target]};
}
// Reach, grip, lift, hold, return, release, settle. Fixed analytic elbow
// branch throughout; no elbow interpolation or limb stretching.
export function propInteractionV2(t,actor,{rest,lift,duration,side='F'}){
 actorOK(actor);check([t,duration].every(finite)&&duration>0&&valid(rest)&&valid(lift)&&sides.includes(side),'invalid prop interaction');
 const u=clamp(t/duration),home=world(actor.pose['h'+side],actor);
 if(u===0||u===1)return {pose:actor.pose,hand:home,prop:rest,held:false};
 const target=u<.2?lerp(home,rest,ease(u/.2)):u<.42?lerp(rest,lift,ease((u-.2)/.22)):
  u<.57?lift:u<.8?lerp(lift,rest,ease((u-.57)/.23)):lerp(rest,home,ease((u-.8)/.2));
 const a=contactIKV2(actor,target,side),held=u>=.2&&u<.8;
 return {...a,prop:held?a.hand:rest,held};
}
export function doorInteractionV2(t,actor,{duration,handle,side='F'}){
 actorOK(actor);check([t,duration].every(finite)&&duration>0&&typeof handle==='function'&&sides.includes(side),'invalid door interaction');
 const u=clamp(t/duration),opening=ease((u-.28)/.52),home=world(actor.pose['h'+side],actor);
 if(u===0||u===1)return {pose:actor.pose,opening,hand:home,held:false};
 const grip=handle(opening);check(valid(grip),'invalid door handle');
 const blend=u<.28?ease(u/.28):u>.8?1-ease((u-.8)/.2):1;
 return {...contactIKV2(actor,lerp(home,grip,blend),side),opening,held:u>=.28&&u<=.8};
}
function intersect(a,b,r,margin=0){
 // Liang-Barsky line/expanded-rectangle test. Conservative capsule proxy.
 const lo=[r.x-margin,r.y-margin],hi=[r.x+r.w+margin,r.y+r.h+margin];
 let enter=0,exit=1;
 for(let j=0;j<2;j++){const d=b[j]-a[j];if(Math.abs(d)<1e-10){if(a[j]<lo[j]||a[j]>hi[j])return false;continue;}
  let p=(lo[j]-a[j])/d,q=(hi[j]-a[j])/d;if(p>q)[p,q]=[q,p];enter=Math.max(enter,p);exit=Math.min(exit,q);if(enter>exit)return false;}
 return true;
}
const overlap=(a,b)=>a.x<b.x+b.w-1e-6&&a.x+a.w>b.x+1e-6&&a.y<b.y+b.h-1e-6&&a.y+a.h>b.y+1e-6;
// At each evaluated frame check fixed limb lengths, planted feet, and
// collisions with explicitly solid geometry in the actor's depth lane.
// Seat support and intentional contacting hand are narrowly exempted.
export function validateActingFrame(actor,{set,contacts,seatId=null,contactId=null,hand='F',moved={},state={}}={}){
 actorOK(actor);const p=actor.pose,z=actor.scale;
 for(const s of sides){
  const l=LIMB_LENGTHS[s];
  for(const [a,b,len] of [['sh','e'+s,l.upper],['e'+s,'h'+s,l.lower],['hip','k'+s,52],['k'+s,'f'+s,52]])
   check(Math.abs(dist(p[a],p[b])-len)<1e-5,'limb length changed '+a+'-'+b);
  check(p['f'+s][1]<=1e-7,'foot below floor');
  if(contacts?.[s])check(Math.abs(p['f'+s][1])<1e-7,'plant not on floor');
 }
 if(!set)return true;
 const w=set.world,segments=[['head','head',28],['sh','hip',8],...sides.flatMap(s=>[
  ['sh','e'+s,8],['e'+s,'h'+s,7],['hip','k'+s,7],['k'+s,'f'+s,7]])];
 for(const key of joints){
  const q=world(p[key],actor);
  check(q[0]>=w.x&&q[0]<=w.x+w.w&&q[1]>=w.y&&q[1]<=w.y+w.h,'joint outside world '+key);
 }
 const solids=set.objects.filter(o=>o.solid&&Math.abs(o.depth-actor.depth)<=24*z&&!(o.kind==='door'&&(state[o.id]??0)>.85));
 for(const o of solids){
  for(const [a,b,r] of segments){
   if(o.id===seatId&&o.kind==='seat'&&[a,b].some(k=>k==='hip'||/^k|^f/.test(k)))continue;
   if(o.id===contactId&&o.kind==='door'&&b==='h'+hand)continue;
   check(!intersect(world(p[a],actor),world(p[b],actor),o,r*z),'collision '+o.id+' '+a+'-'+b);
  }
 }
 for(const [id,m] of Object.entries(moved)){
  const o=set.objects.find(x=>x.id===id);check(o&&[m.x,m.y].every(finite),'unknown moved prop');
  const r={x:m.x,y:m.y,w:o.w,h:o.h};
  check(r.x>=w.x&&r.y>=w.y&&r.x+r.w<=w.x+w.w&&r.y+r.h<=w.y+w.h,'held prop outside world '+id);
  // A held object can hit another resting prop even when neither is a solid
  // obstacle in the actor's lane. Use the authored source depth as a
  // conservative interaction plane; do not mistake paint ordering for physics.
  const obstacles=set.objects.filter(b=>b.id!==id&&
   ((b.solid&&!(b.kind==='door'&&(state[b.id]??0)>.85))||['bag','vessel'].includes(b.kind))&&
   (Math.abs(b.depth-o.depth)<=24*z||solids.includes(b)));
  for(const obstacle of obstacles){
   const other=moved[obstacle.id],bounds=other?{...obstacle,x:other.x,y:other.y}:obstacle;
   check(!overlap(r,bounds),'held prop collision '+id+' / '+obstacle.id);
  }
 }
 return true;
}
export function auditPoseJoin(previous,next){
 check(Math.abs(previous.x-next.x)<1e-6&&previous.facing===next.facing,'pose join root/facing mismatch');
 for(const k of joints)check(dist(previous.pose[k],next.pose[k])<1e-5,'pose join discontinuity '+k);
 return true;
}
