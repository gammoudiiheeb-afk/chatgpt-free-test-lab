import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compileDirector, installDirector, checkDirectorStoryboard } from '../engine/unified-director.js';
import { storyPlan } from '../examples/director-v1/plan.js';
const compile=()=>compileDirector(structuredClone(storyPlan));
const d=compile(), shot=d.shots[0], f=t=>shot.frame(t);
const reject=(edit,re)=>{const p=structuredClone(storyPlan);edit(p,p.shots[0]);assert.throws(()=>compileDirector(p),re);};
for(const name of ['director-v1','director-v1-portrait'])
 assert.deepEqual(d.storyboard,JSON.parse(fs.readFileSync(new URL('../examples/'+name+'/story/shots.json',import.meta.url))).shots);
assert.equal(d.duration,8);
assert.equal(f(0).x,346);assert.equal(f(1.5).x,562.9);
assert.notEqual(f(2.25).pose.hip[1],f(1.5).pose.hip[1]);
assert.equal(f(4.1).moved['signal-vessel'].depth,701);
assert.deepEqual(f(4.75).moved,{});
assert.equal(f(6.65).state['sliding-door'],0);
assert.ok(f(7.5).state['sliding-door']>.3);assert.equal(f(8).state['sliding-door'],1);
for(const t of [0,2,4,4.3,6,7.3,8])assert.deepEqual(f(t),compile().shots[0].frame(t));
const p=structuredClone(storyPlan);
p.sets.remote=structuredClone(p.sets.workshop);
p.sets.remote.objects=[];
p.shots.push({id:'other_location',set:'remote',start:8,end:9,actor:p.shots[0].actor,beats:[{type:'hold',end:1}],camera:{mode:'locked'}});
assert.equal(compileDirector(p).shots.length,2);
for(const [edit,re] of [
 [(_,s)=>s.start=.2,/contiguous/],[(_,s)=>s.beats[1].target='unknown',/unknown required target/],
 [(_,s)=>s.beats[1].type='stand',/without prior sit/],[(_,s)=>s.beats[2].lift=[9000,9000],/reachable/],
 [(_,s)=>s.beats.at(-1).end=7.9,/cover the shot/],[(_,s)=>s.actor.top='blue',/colors/],
 [(_,s)=>s.camera.mode='imaginary',/locked/],[(_,s)=>s.beats[0].to=300,/reversal/]
])reject(edit,re);
assert.ok(checkDirectorStoryboard(d,{duration:8,shots:d.storyboard}));
assert.throws(()=>checkDirectorStoryboard(d,{duration:8,shots:[{...d.storyboard[0],end:7.9}]}),/mismatch/);
assert.throws(()=>installDirector({}),/compiled/);
assert.throws(()=>installDirector(d,{shotIds:['missing']}),/missing/);
installDirector(d,{shotIds:['lighthouse_workshop']});
assert.throws(()=>installDirector(d),/already registered/);
installDirector(compileDirector(p),{shotIds:['other_location']});
console.log('PASS: unified director, alternate set and shot, valid geometry/contacts, deterministic frames, rejected bad plans');
