import assert from 'node:assert/strict';
import {ASSET_IDS,assetCatalog,createAsset,drawAsset,assetAnchor,wheelRotation} from '../engine/transport-assets.js';
import {auditVisualRequirements} from './visual_gap_report.mjs';
import {resetVisualGapNotes,getVisualGapNotes} from '../engine/asset-gaps.js';
assert.equal(ASSET_IDS.length,10);assert.equal(new Set(ASSET_IDS).size,10);
const counts={};for(const item of assetCatalog())counts[item.category]=(counts[item.category]||0)+1;
assert.deepEqual(counts,{aircraft:3,vehicle:3,building:4});
let depth=0,ops=0;const grad={addColorStop(){}};
const g=new Proxy({save(){depth++},restore(){depth--;assert.ok(depth>=0)},createLinearGradient(){return grad}},{
 get(t,p){if(p in t)return t[p];if(typeof p==='symbol')return undefined;return (...a)=>{for(const n of a)if(typeof n==='number')assert.ok(Number.isFinite(n));ops++;};}});
for(const id of ASSET_IDS){
 const a=createAsset(id,{x:100,y:200,scale:1.3,rotation:.2,travel:300,time:.35,rpm:760,gear:.7});
 assert.ok(Object.isFrozen(a));drawAsset(g,a);assert.equal(depth,0);
 assert.ok(assetAnchor(a,'ground').every(Number.isFinite));
 assert.deepEqual(assetAnchor(createAsset(id,{x:100,y:200}),'ground'),[100,200+a.s.ground]);
}
assert.ok(ops>300);
const v=createAsset('sedan',{x:10,y:20,scale:2,facing:-1,travel:116});
assert.equal(wheelRotation(v),-2);assert.deepEqual(assetAnchor(v,'frontWheel'),[-246,-38]);
const p=createAsset('airliner',{gear:1}),q=createAsset('airliner',{gear:0});
assert.ok(assetAnchor(p,'frontWheel')[1]>assetAnchor(q,'frontWheel')[1]);
assert.ok(assetAnchor(createAsset('airliner',{rotation:Math.PI/2}),'nose')[1]>200);
assert.throws(()=>createAsset('sedan',{scale:0}));assert.throws(()=>createAsset('sedan',{color:'invalid'}));assert.throws(()=>createAsset('airliner',{rpm:Infinity}));
assert.throws(()=>createAsset('missing-aircraft'));assert.equal(getVisualGapNotes().length,1);resetVisualGapNotes();
const issues=auditVisualRequirements({style:'dusk'},{shots:[{id:'s1',requiredVisuals:[{type:'asset',name:'sedan'},{type:'asset',name:'airliner'},{type:'asset',name:'unavailable-asset'}]}]});
assert.equal(issues.length,1);assert.equal(issues[0].name,'unavailable-asset');
console.log(JSON.stringify({status:'PASS',assets:ASSET_IDS.length,counts,drawOperations:ops,geometry:'finite',transforms:'PASS',rotation:'PASS',gear:'PASS',assetGapIntegration:'PASS',assets:assetCatalog()},null,2));
