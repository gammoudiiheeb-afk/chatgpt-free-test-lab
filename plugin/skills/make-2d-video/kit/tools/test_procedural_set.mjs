import assert from 'node:assert/strict';
import { assetRegistry, compileSet, drawSet, setAnchor, blockedPath, depthOrder } from '../engine/procedural-set.js';
const light={sky:'#204050',horizon:'#908070',glow:'#fff0d0',wall:'#504060',floor:'#202040',floorDark:'#112233'};
const wood={body:'#112233',edge:'#223344',shade:'#334455'};
const obj=(id,kind,x,y,w,h,extra={})=>({id,kind,x,y,w,h,material:'wood',...extra});
const spec={world:{x:0,y:0,w:600,h:400},floor:300,light,materials:{wood},
 objects:[obj('portal','door',350,100,100,200),obj('desk','surface',180,230,80,70),obj('lens','vessel',200,210,18,20,{depth:280}),obj('aperture','window',20,25,120,105)]};
const set=compileSet(spec);
assert.deepEqual(compileSet(spec),set);
assert.ok(Object.isFrozen(set.objects[0]));
assert.equal(assetRegistry().door.cue,'door_open');
assert.deepEqual(setAnchor(set,'portal','threshold'),[402,300]);
assert.ok(setAnchor(set,'portal','handle',{portal:0})[0]>setAnchor(set,'portal','handle',{portal:1})[0]);
assert.deepEqual(blockedPath(set,330,490,300),['portal']);
assert.deepEqual(blockedPath(set,330,490,300,{portal:1}),[]);
assert.throws(()=>compileSet({...spec,objects:[...spec.objects,spec.objects[0]]}),/duplicate/);
assert.throws(()=>compileSet({...spec,objects:[obj('bad','rock',1,1,8,8)]}),/unknown/);
assert.throws(()=>compileSet({...spec,objects:[obj('bad','panel',1,1,800,8)]}),/out of world/);
assert.throws(()=>setAnchor(set,'portal','absent'),/unknown anchor/);
assert.deepEqual(setAnchor(set,'lens','grip'),[205.4,221]);
// Raster-style overlap: the actor occludes the center of two dissimilar
// prop silhouettes but neither their identity nor exposed edges disappear.
const shape=(id,depth,lo,hi)=>({id,depth,layer:10,lo,hi});
for(const prop of [shape('lens',280,1,4),shape('parcel',279,0,5)]){
 const actor=shape('actor',300,2,3);
 const draw=items=>{const px=[];for(const i of depthOrder(items))for(let x=i.lo;x<i.hi;x++)px[x]=i.id;return px;};
 for(const seq of [[actor,prop],[prop,actor]]){const px=draw(seq);assert.equal(px[2],'actor');assert.equal(px[1],prop.id);assert.equal(px[3],prop.id);}
 assert.equal(draw([actor,{...prop,depth:320}])[2],prop.id,'held/front prop is now nearer');
}
// Exercise renderer integration and aperture clip, not merely sort metadata.
const calls=[];
const g=new Proxy({},{get(_,k){if(String(k).endsWith('Gradient'))return ()=>({addColorStop(){}});return (...args)=>calls.push([k,...args]);}});
drawSet(g,set,{actors:[{layer:10,depth:300,paint:()=>calls.push(['actor'])}]});
const actorIndex=calls.findIndex(x=>x[0]==='actor'),vesselIndex=calls.findIndex(x=>x[0]==='arc'&&Math.abs(x[1]-214.4)<1e-6);
assert.ok(vesselIndex>=0&&actorIndex>vesselIndex);
assert.equal(calls.filter(x=>x[0]==='actor').length,1);
assert.equal(calls.filter(x=>x[0]==='clip').length,1);
assert.throws(()=>drawSet(g,set,{moved:{unknown:{x:0,y:0}}}),/unknown moved object/);
const independent=compileSet({...spec,objects:[obj('shipping-box','panel',111,250,60,50,{shadow:true}),obj('bench','seat',425,170,70,130)]});
assert.deepEqual(setAnchor(independent,'bench','support'),[463.5,235]);
assert.deepEqual(blockedPath(independent,400,510,300),['bench']);
console.log('PASS: registry, two location layouts, bounds, dynamic anchor, generic depth occlusion, clipping, and path checks');
