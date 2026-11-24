import assert from 'node:assert/strict';
import { groundedWalk, seatedBeat, handContact, propContact, paintContactBeat } from '../engine/acting-v1.js';
import { POSES } from '../engine/rig2d.js';
const close=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
for(const dir of [-1,1]){
 const options={from:100,to:100+204*dir,duration:3,scale:1.33};
 let last;
 for(let i=0;i<=600;i++){
   const v=groundedWalk(i/200,options);
   assert.equal(v.facing,dir);assert.ok(v.contacts.F||v.contacts.B);
   for(const side of ['F','B']){
     const f=v.pose['f'+side],x=v.x+f[0]*dir*options.scale;
     if(v.contacts[side])close(f[1],0);else assert.ok(f[1]<0);
     if(last){assert.ok(Math.abs(x-last[side])<5);if(v.contacts[side]&&last.contacts[side]&&i<600&&i>1)close(x,last[side],1);}
     (v.world??={})[side]=x;
   }
   last={...v.world,contacts:v.contacts};
 }
 close(groundedWalk(3,options).x,options.to);
 const actor={x:200,y:400,facing:dir,scale:1.33,pose:seatedBeat(1)};
 const rest=[200+48*dir*1.33,400-118*1.33],lift=[200+16*dir*1.33,400-168*1.33];
 const grip=handContact(actor.pose,actor,rest);assert.deepEqual(grip.hand,rest);
 const options2={rest,lift,reachAt:0,gripAt:1,liftAt:2,returnAt:3,releaseAt:4,settleAt:5};
 for(let i=0;i<=100;i++){
   const a=propContact(i/20,actor,options2);
   assert.deepEqual(a.prop,a.held?a.hand:rest);
   if(i===20||i===80)assert.deepEqual(a.hand,rest);
   if(i===50)assert.deepEqual(a.prop,lift);
 }
 assert.throws(()=>handContact(actor.pose,actor,[99999,99999]),/reachable/);
}
for(let i=0;i<=100;i++){
 const a=seatedBeat(i/100,{seatHeight:69});
 assert.deepEqual(a.fF,POSES.stand.fF);assert.deepEqual(a.fB,POSES.stand.fB);
 assert.deepEqual(a,seatedBeat(1-i/100,{seatHeight:69,standUp:true}).hip.every((x,j)=>Math.abs(x-a.hip[j])<1e-9)?a:null);
}
close(seatedBeat(1,{seatHeight:69}).hip[1],-69);
console.log('PASS: mirrored gait, planted feet, seat support, grip continuity and unreachable contact refusal');

for (const [held,expected] of [[false,['prop','actor']],[true,['actor','prop']]]){
 const commands=[];
 paintContactBeat(held,()=>commands.push('actor'),()=>commands.push('prop'));
 assert.deepEqual(commands,expected,'resting and held props require a different layer order');
}
