import assert from 'node:assert/strict';
import { createCast, HERO, heroGeometry, drawHeroFace, MAX_SUPPORTING } from '../engine/if-invers-cast.js';
import { setStyle } from '../engine/core.js';
const ids=Array.from({length:MAX_SUPPORTING},(_,i)=>`guest-${i}`);
const short=createCast(ids.slice(0,3)),long=createCast(ids);
const signature=o=>JSON.stringify(o.outfit);
assert.equal(new Set(Object.values(long.supporting).map(signature)).size,24);
assert.deepEqual(Object.values(short.supporting),Object.values(long.supporting).slice(0,3));
assert.deepEqual(createCast(ids).supporting,long.supporting);
assert.equal(createCast().hero,short.hero);
assert.deepEqual([HERO.head,HERO.scarf,HERO.ink,HERO.headRadius],['#f4efe6','#3d8dce','#0e0b12',26]);
assert.throws(()=>createCast(['commuter']),TypeError);
assert.throws(()=>createCast(['guard','guard']),TypeError);
assert.throws(()=>createCast([...ids,'extra']),RangeError);
assert.throws(()=>short.draw(null,'missing'),RangeError);
assert.throws(()=>{long.supporting['guest-0'].outfit.color='#fff';},TypeError);
const noop=()=>{};
const ctx=new Proxy({globalAlpha:1},{get:(o,k)=>o[k]??noop});
const pose={x:19,y:82,s:1.7,t:.7,facing:-1,pose:'phone',rot:.15};
setStyle('dusk');
assert.deepEqual(short.draw(ctx,'commuter',pose),heroGeometry(pose));
const colorTrace=style=>{
  setStyle(style);
  const paints=[];
  const g=new Proxy({globalAlpha:1},{get:(o,k)=>o[k]??noop,set:(o,k,value)=>{if(k==='fillStyle'||k==='strokeStyle')paints.push(value);o[k]=value;return true;}});
  drawHeroFace(g,{r:20,t:0,light:'station'});
  return paints;
};
for(const style of ['dusk','midnight','golden']){
  const colors=colorTrace(style);
  for(const required of [HERO.head,HERO.ink,HERO.scarf])assert(colors.includes(required));
}
assert.deepEqual(short.draw(ctx,'guest-1',pose),long.draw(ctx,'guest-1',pose));
console.log('Recurring cast: 24 unique outfits, stable IDs, reserved hero colors, pose/prop geometry and close-up passed');
