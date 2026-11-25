// Batch-003 continuity only. Approved shared art and earlier shots stay intact.
import { E, S, alpha, circle, mood, rr, seg, shade } from '/engine/core.js';
import { createCameraPlan } from '/engine/cinematic-stage.js';
import { drawHero, HERO_POSES } from '../../cast.js';
import { WORLD, drawStation } from '../../shared/world.js';
import { drawPhoneInsert, drawSmallPhone } from '../../shared/phone.js';
import { STATION_ACTOR, softStation } from '../batch-002/continuity.js';

export { STATION_ACTOR };
export const SISTER_CALL_AT=48.21;
export const CALL_READING_VIEW=Object.freeze({x:540,y:960,height:1920});
export const CALL_READING_BOX=Object.freeze({x:207,y:255,width:669,height:1140});
export const HELD_PHONE_POSE=Object.freeze({...HERO_POSES.phone,
  head:[8,-204],eF:[13,-135],hF:[18,-103]});

// A content cache for explicitly opted-in locked-camera backgrounds only.
// Capture the original per-primitive blur at the exact output transform; never
// substitute a lower-resolution backdrop or blur a precomposited station.
const BACKGROUND_CACHE_MAX_ENTRIES=3;
const BACKGROUND_CACHE_MAX_BYTES=24*1024*1024;
const backgroundCache=new Map();
let backgroundCacheBytes=0,backgroundCacheEnabled=true;
const backgroundCacheStats={hits:0,misses:0,bypasses:0};
const CANVAS_STATE_KEYS=Object.freeze([
  'globalAlpha','globalCompositeOperation','filter',
  'shadowBlur','shadowColor','shadowOffsetX','shadowOffsetY',
  'fillStyle','strokeStyle','lineWidth','lineCap','lineJoin','miterLimit',
  'lineDashOffset','font','textAlign','textBaseline','direction',
  'fontKerning','fontStretch','fontVariantCaps','letterSpacing','wordSpacing',
  'textRendering','imageSmoothingEnabled','imageSmoothingQuality',
]);

function releaseBackground(entry) {
  backgroundCacheBytes-=entry.bytes;
  entry.canvas.width=0;entry.canvas.height=0;
}

// These inspection hooks never draw diagnostics or alter Production Manager.
export function clearBatch03BackgroundCache() {
  for(const entry of backgroundCache.values())releaseBackground(entry);
  backgroundCache.clear();backgroundCacheBytes=0;
  backgroundCacheStats.hits=0;backgroundCacheStats.misses=0;backgroundCacheStats.bypasses=0;
}
export function setBatch03BackgroundCacheEnabled(enabled) {
  if(typeof enabled!=='boolean')throw new TypeError('Background cache toggle must be boolean');
  if(backgroundCacheEnabled!==enabled)clearBatch03BackgroundCache();
  backgroundCacheEnabled=enabled;
}
export function getBatch03BackgroundCacheStats() {
  return {...backgroundCacheStats,enabled:backgroundCacheEnabled,
    entries:backgroundCache.size,bytes:backgroundCacheBytes};
}

function drawStationBackground(g,globalT,{dim=.30,cacheBackground=false}={}) {
  const fallback=()=>{backgroundCacheStats.bypasses++;softStation(g,globalT,{dim});};
  // The ordinary native drawing path also supports non-browser geometry/QC
  // contexts. Caching is optional; no DOM or matrix method is assumed there.
  if(!cacheBackground||!backgroundCacheEnabled||typeof document==='undefined'||
    typeof document.createElement!=='function'||typeof g.getTransform!=='function'||
    typeof g.getLineDash!=='function'||!g.canvas)return fallback();
  const width=g.canvas.width,height=g.canvas.height,bytes=width*height*4;
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0||
    bytes>BACKGROUND_CACHE_MAX_BYTES)return fallback();
  const matrix=g.getTransform();
  if(!matrix)return fallback();
  const transform=[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f];
  if(!transform.every(Number.isFinite))return fallback();
  const state=Object.fromEntries(CANVAS_STATE_KEYS.filter(key=>key in g).map(key=>[key,g[key]]));
  const dash=Array.from(g.getLineDash());
  const key=JSON.stringify({width,height,transform,dim,style:S(),
    state:Object.fromEntries(Object.entries(state).map(([name,value])=>
      [name,typeof value==='object'?String(value):value])),dash});
  let entry=backgroundCache.get(key);
  if(entry) {
    backgroundCacheStats.hits++;
    backgroundCache.delete(key);backgroundCache.set(key,entry);
  } else {
    while(backgroundCache.size>=BACKGROUND_CACHE_MAX_ENTRIES||
      backgroundCacheBytes+bytes>BACKGROUND_CACHE_MAX_BYTES) {
      const oldest=backgroundCache.keys().next().value;
      releaseBackground(backgroundCache.get(oldest));backgroundCache.delete(oldest);
    }
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const off=canvas.getContext('2d');
    if(!off){canvas.width=0;canvas.height=0;return fallback();}
    // Every opted-in call is the first painter within its one native camera.
    // The player has filled that frame buffer opaque black. Reproduce that
    // starting surface, full Canvas state and exact physical-pixel transform.
    off.setTransform(1,0,0,1,0,0);off.fillStyle='#000';off.fillRect(0,0,width,height);
    for(const [name,value]of Object.entries(state))if(name in off)off[name]=value;
    off.setLineDash(dash);off.setTransform(...transform);
    softStation(off,globalT,{dim});
    entry={canvas,bytes};backgroundCache.set(key,entry);backgroundCacheBytes+=bytes;
    backgroundCacheStats.misses++;
  }
  g.save();
  try {
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='copy';
    g.filter='none';g.shadowBlur=0;g.shadowColor='rgba(0,0,0,0)';
    g.shadowOffsetX=0;g.shadowOffsetY=0;
    g.drawImage(entry.canvas,0,0);
  } finally {g.restore();}
  // Match the original helper's sole surviving Canvas property change.
  g.fillStyle=alpha(S().ink,dim);
}

export function shotDuration(id) {
  const shot=E.shots.find(s=>s.id===id);
  if(!shot)throw new Error('Missing approved batch-003 shot '+id);
  return shot.end-shot.start;
}

// The same readable phone pose continues from the second warning. The lower
// call card fits under that warning, with captions reserved below the handset.
export function createCallReadingPlan(id,{mode='locked',from=CALL_READING_VIEW,
  to,duration=shotDuration(id)}={}) {
  return createCameraPlan({world:WORLD,duration,mode,from,...(to?{to}:{}),
    height:from.height,
    targets:[{id:id+'-warning-caller-and-controls',box:CALL_READING_BOX}],
    safeArea:{left:.075,right:.075,top:.07,bottom:.23},
    composition:{x:.5,y:.45},fit:true});
}

export function drawCallReadingComposition(g,globalT,{withFinger=false,cacheBackground=false}={}) {
  drawStationBackground(g,globalT,{cacheBackground});
  // The approved shared drawing gates SISTER and both controls at48.21. Its
  // finger starts at52.25 and stops with a gap; it has no answered state.
  drawPhoneInsert(g,{mode:'call',globalT,withFinger});
}

function tinyCard(g,x,y,width,height,color) {
  rr(g,x,y,width,height,1.5);g.fillStyle=color;g.fill();
}

// A scale-appropriate view of the same conversation, never a new interface or
// an early caller disclosure. Legible wording belongs in the large inserts.
export function smallConversationPhone(g,hand,globalT,{tilt=-.07,scale=2.5}={}) {
  drawSmallPhone(g,hand,{scale,tilt,notification:false});
  g.save();g.translate(hand.x,hand.y);g.rotate(tilt);g.scale(scale,scale);
  const bubble=shade(mood('interiorCool').dark,.105);
  tinyCard(g,-10,-46,20,8,bubble);
  tinyCard(g,-10,-35,20,14,bubble);
  g.fillStyle=alpha(S().ui.cream,.86);
  g.fillRect(-7,-43,14,1.6);
  g.fillRect(-7,-31,14,1.6);g.fillRect(-7,-27,10,1.6);
  if(globalT>=SISTER_CALL_AT) {
    tinyCard(g,-10,-18,20,13,bubble);
    g.fillStyle=alpha(S().ui.cream,.86);g.fillRect(-5,-15,10,1.4);
    circle(g,-5,-8,2.25,'#df786d');circle(g,5,-8,2.25,'#42bf8d');
  }
  // Restore the same native front thumb over the mini UI, so the drawn screen
  // can never paint over its supporting hand at the right bezel.
  seg(g,[[12,-4],[14,-17]],6,S().ink);
  g.restore();
}

export function drawHeldReaction(g,globalT,{pose=HELD_PHONE_POSE,
  look=[.25,.35],phoneTilt=-.07,softBackground=false,cacheBackground=false,faceActing}={}) {
  if(softBackground)drawStationBackground(g,globalT,{dim:.13,cacheBackground});
  else drawStation(g,globalT,{pass:'back',wreck:true,atmosphere:false});
  const actor=drawHero(g,{...STATION_ACTOR,t:globalT,pose,expression:'worried',
    look,faceActing,breathing:false,blink:false});
  smallConversationPhone(g,actor.leftHand,globalT,{tilt:phoneTilt});
  if(!softBackground)drawStation(g,globalT,{pass:'front',wreck:true,atmosphere:false});
  return actor;
}
