// Reusable choreography with continuous, deterministic timing.
// All authored values are 2D rig-local and do not alter POSES or renderer.
import { clamp, lerp, ease } from './core.js';
import { POSES, walkPose } from './rig2d.js';
import { armAt } from './visual-dna.js';
const progress=(t,start,duration)=>ease.inOut(clamp((t-start)/duration));
export function doorOpening(t,options={}){
 const start=options.start??0,duration=options.duration??1.1;
 if(!Number.isFinite(duration)||duration<=0)throw new RangeError('duration must be > 0');
 return progress(t,start,duration);
}
export function cupDrinkPose(t,options={}){
 const base=options.base||POSES.stand;
 const hand=options.targets||[[0,[55,-135]],[.8,[62,-142]],[1.65,[38,-187]],[2.3,[38,-187]],[3.1,[62,-142]]];
 return armAt(base,t,hand,{side:options.side||'F',upper:options.upper??61,lower:options.lower??58,elbow:'down'});
}
export function walkingActor(t,options={}){
 const start=options.start??0,duration=options.duration??3;
 const from=options.from??0,to=options.to??420;
 const u=progress(t,start,duration);
 return {x:lerp(from,to,u),pose:walkPose((t-start)*(options.rate??5.5),{run:!!options.run})};
}
