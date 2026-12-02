import assert from 'node:assert/strict';
import {createUnifiedQualityAudit} from './unified_quality.mjs';
import {neutralPoseV2} from '../engine/acting-v2.js';
const s={id:'s1',start:0,end:1,camera:{version:2,adaptive:{}},cast:['hero'],acting:{version:2},actions:[{kind:'hold',start:0,end:1}]};
const plan={shots:[s],inputs:{proposal_sha256:'test'}},story={shots:[s]},make=()=>createUnifiedQualityAudit(plan,story,12,'a'.repeat(64),'attempt');
const evidence=(f,x=100)=>({cameras:[{shot_id:'s1'}],actingFrame:{shot_id:'s1',proposal_sha256:'test',actor_id:'hero',time:f/12,action:0,kind:'hold',actor:{x,y:700,scale:1,facing:1,pose:neutralPoseV2()},contacts:{F:true,B:true},moved:{},door:{}}});
const a=make(),b=make(),c=make();
for(let f=0;f<12;f++){a.record(f,evidence(f));b.record(11-f,evidence(11-f));c.record(f,evidence(f,f===5?101:100))}
assert.equal(a.report([0,12]).status,'PASS');assert.deepEqual(a.report([0,12]),b.report([0,12]));
assert.notEqual(a.report([0,12]).shots[0].motion_sha256,c.report([0,12]).shots[0].motion_sha256);
assert.throws(()=>a.record(0,evidence(0)),/duplicate/);
assert.throws(()=>make().record(0,{cameras:[{shot_id:'s1'}]}),/missing\/stale/);
const bad=evidence(0);bad.actingFrame.actor.pose.hF[0]+=50;
assert.throws(()=>make().record(0,bad),/limb length changed/);
const partial=make();partial.record(0,evidence(0));assert.equal(partial.report([0,12]).status,'INCOMPLETE');
console.log('PASS unified QC: exact frame coverage, duplicate/missing frame rejection, independent limb check, worker-order invariance, motion drift fingerprint');
