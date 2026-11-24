// Deterministic 2D acting. All contacts are caller-supplied scene geometry.
import { POSES } from './rig2d.js';
import { reachArmNatural } from './visual-dna.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const soft=x=>{const u=clamp(x);return u*u*(3-2*u);};
const mix=(a,b,u)=>a+(b-a)*u;
const point=(a,b,u)=>a.map((x,i)=>mix(x,b[i],u));
const finite=(...n)=>n.every(Number.isFinite);
const blend=(a,b,u)=>Object.fromEntries(Object.keys(a).map(k=>[k,point(a[k],b[k],u)]));
const neutral=()=>blend(POSES.stand,POSES.stand,0);
// Preserve the rig's simple silhouette; no visible joint markers.
function knee(hip,foot){
 const dx=foot[0]-hip[0],dy=foot[1]-hip[1],d=Math.hypot(dx,dy);
 const h=Math.sqrt(Math.max(0,52**2-d*d/4)),l=Math.max(d,1e-9);
 return [(hip[0]+foot[0])/2+dy/l*h,(hip[1]+foot[1])/2-dx/l*h];
}
function legs(p){p.kF=knee(p.hip,p.fF);p.kB=knee(p.hip,p.fB);return p;}
// Plant points are in world space. Swing position uses a smooth trajectory,
// while walking rate follows distance rather than an unrelated animation clock.
export function groundedWalk(t,{from,to,duration,scale=1,step=38,lift=19}){
 if(!finite(t,from,to,duration,scale,step,lift)||duration<=0||scale<=0||step<12||step>54||lift<0)throw RangeError('Invalid walk geometry');
 const dist=Math.abs(to-from)/scale,facing=to<from?-1:1;
 if(dist<1e-8)return {x:from,facing,pose:neutral(),contacts:{F:true,B:true}};
 const count=Math.max(2,Math.ceil(dist/step)), stride=dist/count, q=count*soft(t/duration);
 const i=Math.min(count-1,Math.floor(q)),u=q-i,x=mix(from,to,q/count);
 const F=i%2===0;
 const along=(base,last)=>[base*stride+last-q*stride,0];
 const lead=i===0?0:i+1, start=i===1?0:i;
 const fF=along(F?i:lead,3),fB=along(F?lead:i,-11);
 const swing=F?fF:fB;
 swing[0]=(i===count-1?mix(start*stride,count*stride,soft(u)):mix(start*stride,(i+2)*stride,soft(u)))-q*stride+(F?3:-11);
 swing[1]=Math.abs(Math.sin(Math.PI*u))**2*-lift;
 // At either end keep both feet settled. The trailing foot steps into a
 // stagger, not into the same contact point as the leading foot.
 if(q===0){fF[0]=3;fB[0]=-11;}
 const activity=Math.sin(Math.PI*clamp(q/0.8)/2)*Math.sin(Math.PI*clamp((count-q)/0.8)/2);
 const p=neutral(), swingArm=12*Math.sin(Math.PI*q)*activity;
 p.hip=[0,-100+10*activity];p.sh=[3*activity,p.hip[1]-74];p.head=[3+4*activity,p.hip[1]-108];
 p.eF=[9-swingArm*.45,p.hip[1]-37];p.hF=[13-swingArm,p.hip[1]-1];
 p.eB=[-7+swingArm*.45,p.hip[1]-36];p.hB=[-9+swingArm,p.hip[1]];
 p.fF=fF;p.fB=fB;
 return {x,facing,pose:legs(p),contacts:{F:!F||u===0||u===1,B:F||u===0||u===1}};
}
// Hip arrives at the actual seat edge. The feet keep the same x/y throughout.
export function seatedBeat(t,{seatHeight=72,duration=1,standUp=false}={}){
 if(!finite(t,seatHeight,duration)||duration<=0||seatHeight<55||seatHeight>84)throw RangeError('Invalid seat geometry');
 const q=standUp?1-soft(t/duration):soft(t/duration);
 const p=blend(POSES.stand,POSES.sit,q),lean=18*Math.sin(Math.PI*q)**2;
 p.hip=[-35*q,mix(-100,-seatHeight,q)];
 for(const k of ['sh','head','eF','hF','eB','hB'])p[k][0]+=lean-35*q;
 p.fF=[3,0];p.fB=[-11,0];
 return legs(p);
}
// A world-space, mirrored contact beat. Reject unreachable targets instead
// of silently grabbing a different point. Caller keeps props visible in place.
export function handContact(pose,{x,y,facing=1,scale=1},target,{side='F',upper=46,lower=45}={}){
 if(!Array.isArray(target)||target.length!==2||!finite(x,y,scale,...target,upper,lower)||scale<=0||
    upper<=0||lower<=0||![-1,1].includes(facing)||!['F','B'].includes(side))throw RangeError('Invalid hand contact');
 const local=[(target[0]-x)*facing/scale,(target[1]-y)/scale];
 const distance=Math.hypot(local[0]-pose.sh[0],local[1]-pose.sh[1]);
 if(distance>=upper+lower-.02||distance<=Math.abs(upper-lower)+.02)throw RangeError('Hand contact outside reachable arc');
 const next=reachArmNatural(pose,local,{side,upper,lower,elbow:'down'});
 return {pose:next,hand:[x+next['h'+side][0]*facing*scale,y+next['h'+side][1]*scale]};
}
export function propContact(t,actor,{rest,lift,reachAt,gripAt,liftAt,returnAt,releaseAt,settleAt,side='F'}){
 const keys=[reachAt,gripAt,liftAt,returnAt,releaseAt,settleAt];
 if(!finite(t,...keys)||keys.some((x,i)=>i&&x<=keys[i-1]))throw RangeError('Invalid prop timing');
 const home=actor.pose['h'+side],start=[actor.x+home[0]*(actor.facing??1)*(actor.scale??1),actor.y+home[1]*(actor.scale??1)];
 const held=t>=gripAt&&t<releaseAt;
 const grip=t<gripAt?point(start,rest,soft((t-reachAt)/(gripAt-reachAt))):
  t<liftAt?point(rest,lift,soft((t-gripAt)/(liftAt-gripAt))):
  t<returnAt?lift:t<releaseAt?point(lift,rest,soft((t-returnAt)/(releaseAt-returnAt))):
  point(rest,start,soft((t-releaseAt)/(settleAt-releaseAt)));
 if(t<=reachAt||t>=settleAt)return {pose:actor.pose,hand:start,prop:rest,held:false};
 const arm=handContact(actor.pose,actor,grip,{side});
 // Blend the elbow only in the free approach and withdrawal. The wrist
 // still follows the authored path, including exact grip/release contacts.
 const contact=t<gripAt?soft((t-reachAt)/(gripAt-reachAt)):t>=releaseAt?1-soft((t-releaseAt)/(settleAt-releaseAt)):1;
 arm.pose['e'+side]=point(actor.pose['e'+side],arm.pose['e'+side],contact);
 return {...arm,prop:held?arm.hand:rest,held};
}

// Paint a world-side resting prop behind the foreground actor, and the
// wrist-attached prop in front. Each gets exactly one draw call per frame.
export function paintContactBeat(held,paintActor,paintProp){
 if(held){paintActor();paintProp();}
 else{paintProp();paintActor();}
}
