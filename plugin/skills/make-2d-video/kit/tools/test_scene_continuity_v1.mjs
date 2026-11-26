import assert from 'node:assert/strict';
import {compileSceneContinuity} from '../engine/scene-continuity-v1.js';
const make=()=>({fps:24,totalFrames:48,initial:{actors:{courier:{x:0,extension:0},observer:{x:50}},objects:{signal:{x:30,y:8,level:0},parcel:{x:10,y:8},spare:{x:10,y:8}}},events:[
 {kind:'tween',entity:'objects',id:'signal',channel:'level',start:0,end:8,to:1},
 {kind:'tween',entity:'actors',id:'courier',channel:'x',start:12,end:24,to:20},
 {kind:'attach',id:'parcel',actor:'courier',socket:'left',frame:8,offset:{x:2,y:0}},
 {kind:'tween',entity:'actors',id:'courier',channel:'extension',start:24,end:32,to:4},
 {kind:'detach',id:'parcel',frame:32},
 {kind:'tween',entity:'objects',id:'parcel',channel:'x',start:36,end:48,to:80},
 ],sampleActor:(id,c,f)=>({id,x:c.x,pose:{arm:c.extension??0},sockets:{left:{x:c.x+8+(c.extension??0),y:8},right:{x:c.x-8,y:8}}})});
const spec=make(),p=compileSceneContinuity(spec),sample=f=>p.sample(f);
const fresh=()=>compileSceneContinuity(make());let checks=0;
function ok(name,f){f();checks++;console.log('PASS',name);}
ok('persistent signal, stable IDs, unrelated actor unchanged',()=>{assert.equal(sample(7).objects.signal.level<1,true);for(let f=8;f<=48;f++){assert.equal(sample(f).objects.signal.level,1);assert.equal(sample(f).actors.observer.x,50);assert.deepEqual(Object.keys(sample(f).objects),['signal','parcel','spare']);}});
ok('attach exact contact, left socket follows, stable through arbitrary cuts',()=>{assert.equal(sample(7).objects.parcel.attachment,undefined);for(let f=8;f<32;f++){const s=sample(f),v=s.objects.parcel;assert.equal(v.attachment.socket,'left');assert.equal(v.attachment.actor,'courier');assert.equal(v.x,s.actors.courier.sockets.left.x+2);assert.equal(v.y,8);}});
ok('detach preserves released transform and subsequent authored motion',()=>{assert.equal(sample(32).objects.parcel.attachment,undefined);assert.equal(sample(32).objects.parcel.x,34);assert.equal(sample(36).objects.parcel.x,34);assert.equal(sample(48).objects.parcel.x,80);});
ok('arbitrary seek, reversed, permutation, fresh independent compilation',()=>{const q=fresh(),order=Array.from({length:49},(_,i)=>(i*17+3)%49);for(const f of [...order,...order.slice().reverse()])assert.deepEqual(sample(f),q.sample(f));});
ok('immutable snapshots and no mutation of authored state',()=>{assert.throws(()=>{sample(9).objects.parcel.x=900;},TypeError);assert.throws(()=>{sample(9).actors.courier.sockets.left.x=900;},TypeError);assert.equal(spec.initial.objects.signal.level,0);assert.equal(spec.initial.actors.courier.x,0);});
ok('unknown entity, invalid channels, out-of-range frame',()=>{for(const edit of [s=>s.events.push({kind:'detach',frame:4,id:'unknown'}),s=>s.events[0].channel='unknown',s=>s.events[0].end=49]){const s=make();edit(s);assert.throws(()=>compileSceneContinuity(s));}assert.throws(()=>sample(-1));assert.throws(()=>sample(49));});
ok('reject overlapping tracks and ambiguous binding operations',()=>{const s=make();s.events.push({kind:'tween',entity:'objects',id:'signal',channel:'level',start:2,end:5,to:0});assert.throws(()=>compileSceneContinuity(s),/overlapping/);const q=make();q.events.push({kind:'detach',frame:8,id:'parcel'});assert.throws(()=>compileSceneContinuity(q),/ambiguous/);});
ok('reject teleport and missing socket',()=>{for(const edit of [s=>s.initial.objects.parcel.x++,s=>s.events[2].socket='missing']){const s=make();edit(s);assert.throws(()=>compileSceneContinuity(s),/teleport|missing socket/);}});
ok('reject socket double occupancy, detach without hold, position tween while held',()=>{for(const e of [{kind:'attach',id:'spare',actor:'courier',socket:'left',frame:8,offset:{x:2,y:0}},{kind:'detach',id:'parcel',frame:2},{kind:'tween',entity:'objects',id:'parcel',channel:'x',start:9,end:10,to:30}]){const s=make();s.events.push(e);assert.throws(()=>compileSceneContinuity(s),/occupied|without attachment|held position/);}});
console.log(checks+' continuity engine groups PASS');
