import assert from 'node:assert/strict';
import {neutralPoseV2,locomotionV2,seatTransitionV2,contactIKV2,propInteractionV2,doorInteractionV2,validateActingFrame,auditPoseJoin,LIMB_LENGTHS} from '../engine/acting-v2.js';
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<=e,a+' != '+b);
const actor=(pose,x=0,facing=1)=>({x,y:700,scale:1,facing,depth:700,pose});
const sides=['F','B'];
let flights=0;
for(const mode of ['walk','run'])for(const facing of [-1,1])for(const d of [15,80,150,240]){
 const opt={from:100,to:100+facing*d,duration:d<20?1:2,scale:1,mode};
 let prev=null,air=0,armMovement=0,feetMoved=0;
 for(let i=0;i<=480;i++){
  const a=locomotionV2(opt.duration*i/480,opt);
  validateActingFrame(actor(a.pose,a.x,facing),{contacts:a.contacts});
  if(mode==='walk')assert.ok(a.contacts.F||a.contacts.B);
  if(!a.contacts.F&&!a.contacts.B)air++;
  for(const s of sides){
   const x=a.x+a.pose['f'+s][0]*facing;
   if(prev&&a.contacts[s]&&prev.contacts[s])near(x,prev[s],1e-5);
   if(prev){assert.ok(Math.abs(x-prev[s])<12,'foot trajectory jumps');feetMoved+=Math.abs(x-prev[s]);}
   (a.world??={})[s]=x;
  }
  if(prev)armMovement+=Math.abs(a.pose.hF[0]-prev.hand);
  prev={...a.world,contacts:a.contacts,hand:a.pose.hF[0]};
 }
 const end=locomotionV2(opt.duration,opt);near(end.x,opt.to);assert.deepEqual(end.pose,neutralPoseV2());
 assert.ok(armMovement>1&&feetMoved>1);if(mode==='run')assert.ok(air>0,'run requires flight');
 flights+=air;
 assert.deepEqual(locomotionV2(.38,opt),locomotionV2(.38,opt));
}
assert.throws(()=>locomotionV2(.1,{from:0,to:900,duration:.25,mode:'run'}),/cadence/);
for(const height of [55,72,84])for(let i=0;i<=120;i++){
 const p=seatTransitionV2(i/120,{seatHeight:height});
 validateActingFrame(actor(p),{contacts:{F:true,B:true}});
 const reverse=seatTransitionV2(1-i/120,{seatHeight:height,standUp:true});
 for(const k of Object.keys(p))for(let j=0;j<2;j++)near(p[k][j],reverse[k][j]);
 if(i===120)near(p.hip[1],-height);
}
for(const facing of [-1,1])for(const side of sides){
 const a=actor(neutralPoseV2(),100,facing),rest=[100+48*facing,552],lift=[100+34*facing,507];
 for(let i=0;i<=500;i++){
  const p=propInteractionV2(i/250,a,{rest,lift,duration:2,side});
  validateActingFrame({...a,pose:p.pose});
  assert.deepEqual(p.prop,p.held?p.hand:rest);
  if(p.held){const h=p.pose['h'+side];near(a.x+h[0]*facing,p.prop[0]);near(a.y+h[1],p.prop[1]);}
 }
 const d=doorInteractionV2(.5,a,{duration:1,side,handle:o=>[100+(48-10*o)*facing,551]});
 validateActingFrame({...a,pose:d.pose});assert.equal(d.held,true);
 assert.throws(()=>contactIKV2(a,[99999,99999],side),/reachable arc/);
}
const set={world:{x:-900,y:-900,w:3000,h:2300},objects:[{id:'obstacle',kind:'panel',solid:true,x:-30,y:520,w:60,h:180,depth:700}]};
assert.throws(()=>validateActingFrame(actor(neutralPoseV2()),{set}),/collision obstacle/);
assert.ok(validateActingFrame(actor(neutralPoseV2(),200),{set}));
assert.ok(validateActingFrame(actor(neutralPoseV2()),{set:{...set,objects:[{...set.objects[0],depth:600}]}}));
const seat=seatTransitionV2(1);
assert.ok(auditPoseJoin({...actor(seat),facing:1},{...actor(seatTransitionV2(0,{standUp:true})),facing:1}));
assert.throws(()=>auditPoseJoin(actor(seat),actor(neutralPoseV2())),/discontinuity/);
console.log('PASS Acting V2: mirrored walk/run, fixed limb lengths, exact plants, flight, arm motion, seat/stand, stable grip/release, door IK, collision rejection, pose joins; flight samples '+flights);
