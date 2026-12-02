import assert from 'node:assert/strict';
import {createAudioSyncAudit,compareAudioSyncReports} from './audio_sync_quality.mjs';
const shot={id:'s1',start:0,end:1,actions:[{kind:'walk',start:0,end:.5},{kind:'handle-prop',start:.5,end:1,target:'cup'}],
 audio_sync:{version:1,events:[{id:'steps',trigger:'footfall',index:0},{id:'grip',trigger:'grip',index:1},{id:'release',trigger:'release',index:1}]}};
const plan={shots:[shot],format:{fps:10},inputs:{proposal_sha256:'test'}},story={shots:[shot]};
const audit=createAudioSyncAudit(plan,story,10);
const ev=f=>({audioMotion:{shot_id:'s1',time:f/10,action:f<5?0:1,kind:f<5?'walk':'handle-prop',contacts:{F:f!==1&&f!==2,B:true},held:f>=6&&f<9?['cup']:[],door:{}}});
for(let f=9;f>=0;f--)audit.record(f,ev(f));
const r=audit.report([0,10]);assert.equal(r.status,'PASS');
assert.deepEqual(r.shots[0].events.map(e=>[e.trigger,e.frame]),[['footfall',3],['grip',6],['release',9]]);
compareAudioSyncReports(r,[r]);assert.throws(()=>compareAudioSyncReports(r,[{...r,shots:[]}]),/schedule changed/);
assert.throws(()=>audit.record(3,ev(2)),/missing exact/);
const incomplete=createAudioSyncAudit(plan,story,10);incomplete.record(0,ev(0));assert.equal(incomplete.report([0,10]).status,'INCOMPLETE');
console.log('PASS frame audio: exact contacts, grip/release, out-of-order workers, incomplete and changed schedules rejected');
