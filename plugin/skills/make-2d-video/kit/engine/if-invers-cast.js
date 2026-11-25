// Canonical If Invers character from the approved Message From Tomorrow Short.
import {mood,alpha,shade,mix,rr,poly,seg,circle} from './core.js';
import {drawFigure, POSES, breathe, face} from './rig2d.js';

export const HERO = Object.freeze({
  id:'commuter', adult:true, headRadius:26, head:'#f4efe6', ink:'#0e0b12', inkFar:'#2b2333',
  scarf:'#3d8dce', scarfLight:'#8cc8ed', scarfShade:'#27618c',
  bodyWidth:15, nearLimbWidth:12.5, farLimbWidth:11.5,
  phoneHand:'left', actionHand:'right',
});

const rect = (g,x,y,w,h,c,r=0) => { g.fillStyle=c; r ? (rr(g,x,y,w,h,r),g.fill()) : g.fillRect(x,y,w,h); };
const clone = p => Object.fromEntries(Object.entries(p).map(([k,v])=>[k,[...v]]));

// hB is the same anatomical LEFT wrist and hF the RIGHT throughout this project.
// The native far/near drawing order is retained even when the left hand is lifted.
export const HERO_POSES = Object.freeze({
  stand: {...POSES.stand},
  ticket: {...POSES.stand, head:[3,-209], eF:[24,-141], hF:[34,-119], eB:[-12,-136], hB:[-16,-102]},
  phone: {...POSES.stand, head:[8,-204], sh:[2,-172], eB:[20,-138], hB:[45,-158], eF:[13,-135], hF:[18,-103]},
  phonePoint: {...POSES.stand, head:[8,-204], sh:[2,-172], eB:[20,-138], hB:[45,-158], eF:[40,-143], hF:[62,-165]},
});

function palette(location='station') {
  const m=mood(location==='home'?'interiorWarm':'day'), cool=mood('interiorCool');
  return location==='home' ? {
    ...m, ink:HERO.ink, face:HERO.head,
    wallLit:mix(m.wall,m.key,.19), wallShade:shade(m.wall,-.12),
    floorTop:mix(m.floor,m.key,.12), floorBottom:shade(m.floor,-.35),
  } : {
    ...m, ink:HERO.ink, face:HERO.head,
    sky:[mix(m.sky[0],cool.wall,.62),mix(m.sky[1],cool.ambient,.42),mix(m.sky[2],cool.key,.2)],
    wallLit:mix(m.wall,cool.wall,.50), wallShade:mix(m.dark,cool.dark,.53),
    floorTop:mix(m.floor,cool.wall,.45), floorBottom:shade(cool.floor,-.27),
    rim:mix(m.rim,cool.rim,.75), fog:mix(m.fog,cool.key,.3),
  };
}

function actorModel(o={}) {
  const t=o.t??0;
  const source=typeof o.pose==='object' ? o.pose : HERO_POSES[o.pose??'stand']??HERO_POSES.stand;
  const p=o.breathing===false ? clone(source) : breathe(clone(source),t,o.breathing??.23,2.4);
  return {x:o.x??420,y:o.y??1320,s:o.s??3.6,facing:o.facing??1,p,t,rot:o.rot??0};
}
function localToWorld(a,p) {
  let [x,y]=p;
  if(a.rot){ const [hx,hy]=a.p.hip,c=Math.cos(a.rot),s=Math.sin(a.rot); [x,y]=[hx+(x-hx)*c-(y-hy)*s,hy+(x-hx)*s+(y-hy)*c]; }
  return {x:a.x+x*a.s*a.facing,y:a.y+y*a.s};
}
function actorResult(a) {
  const head=localToWorld(a,a.p.head), leftHand=localToWorld(a,a.p.hB),rightHand=localToWorld(a,a.p.hF);
  const pts=Object.values(a.p).map(p=>localToWorld(a,p));
  pts.push({x:head.x-26*a.s,y:head.y-26*a.s},{x:head.x+26*a.s,y:head.y+26*a.s});
  const minX=Math.min(...pts.map(p=>p.x))-8*a.s,maxX=Math.max(...pts.map(p=>p.x))+14*a.s;
  const minY=Math.min(...pts.map(p=>p.y))-4*a.s,maxY=Math.max(...pts.map(p=>p.y))+8*a.s;
  return {head:{...head,radius:26*a.s},leftHand,rightHand,feet:[localToWorld(a,a.p.fB),localToWorld(a,a.p.fF)],
    bounds:{x:minX,y:minY,width:maxX-minX,height:maxY-minY},pose:a.p};
}
export function heroGeometry(options={}) { return actorResult(actorModel(options)); }

// The exact same white disc + dark facial recipe is used for medium and close-up.
function paintHead(g,x,y,r,o={}) {
  const M=palette(o.light),ink=HERO.ink,white=HERO.head;
  const concerned=['worried','nervous','scared'].includes(o.expression);
  circle(g,x,y,r,white);
  // One flat side facet, not a shaded/photo-real head. It inherits the environment.
  g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();
  poly(g,[[x+r*.55,y-r],[x+r*1.2,y-r],[x+r*1.2,y+r],[x+r*.32,y+r]],alpha(M.wallShade,.09));
  g.restore();
  face(g,x,y,r,{
    expr:o.expression??'worried',talk:0,blink:o.blink??false,
    front:o.front??false,look:o.look??[.35,.16],color:ink,
    // Native 'wide' would use ink pupils on dark eyes; rings read on white.
    override:concerned?{eyes:'dot',brows:null,mouth:'smallFlat'}:
      (o.expression==='shocked'||o.expression==='awe')?{eyes:'ring'}:undefined,
    performance:o.faceActing,
  });
  if(concerned&&!o.faceActing){
    // Raised inner brows read as concern. Keep this project expression independent
    // of the native named brow preset, whose inward slope reads as anger here.
    const fx=x+(o.front?0:r*.34),by=y-r*.46;
    const ex=o.front?[fx-r*.34,fx+r*.34]:[fx-r*.26,fx+r*.32];
    seg(g,[[ex[0]-r*.15,by+r*.055],[ex[0]+r*.15,by-r*.09]],r*.065,ink);
    seg(g,[[ex[1]-r*.15,by-r*.09],[ex[1]+r*.15,by+r*.045]],r*.065,ink);
  }
}
function scarf(g,x,y,r,t=0) {
  const k=r/26,sw=Math.sin(t*1.2)*.45*k;
  poly(g,[[x-10*k,y-2*k],[x+3*k,y+3*k],[x-2*k+sw,y+48*k],
    [x-17*k+sw,y+41*k],[x-13*k,y+17*k]],HERO.scarfShade);
  poly(g,[[x-3*k,y+1*k],[x+10*k,y+3*k],[x+13*k+sw,y+35*k],
    [x+4*k+sw,y+40*k],[x-2*k,y+24*k]],HERO.scarf);
  g.save();g.translate(x,y);g.rotate(-.04);
  rect(g,-19*k,-9*k,38*k,17*k,HERO.scarf,5*k);
  seg(g,[[-15*k,-6*k],[11*k,-6*k]],1.5*k,alpha(HERO.scarfLight,.67));
  g.restore();
}

/** Draw the native rig, then its shared project head/scarf adaptation.
 * Props are NOT drawn here: attach a single phone/ticket to returned wrist.
 * Breathing applies consistently to head and wrists; feet stay on GROUND.
 */
export function drawHero(g,o={}) {
  const a=actorModel(o),M=palette(o.light??'station');
  drawFigure(g,{x:a.x,y:a.y,s:a.s,facing:a.facing,pose:a.p,rot:a.rot,
    outfit:{top:'none',head:'none',kid:false},ink:HERO.ink,inkFar:HERO.inkFar,
    expr:'neutral',talk:0,shadow:o.shadow!==false,
    rim:{color:M.rim,dir:[-.8,-.4],w:3.1},alpha:o.alpha??1});
  g.save();g.globalAlpha*=o.alpha??1;g.translate(a.x,a.y);g.scale(a.facing*a.s,a.s);
  if(a.rot){g.translate(...a.p.hip);g.rotate(a.rot);g.translate(-a.p.hip[0],-a.p.hip[1]);}
  scarf(g,a.p.sh[0],a.p.sh[1]-1,26,a.t);
  paintHead(g,...a.p.head,26,{...o,light:o.light??'station',
    blink:o.blink??((a.t+1.4)%3.7>3.57),front:o.front??false});
  g.restore();
  return actorResult(a);
}

/** Same hero in an intentional cropped reaction insert; no narration lip-sync. */
export function drawHeroFace(g,o={}) {
  const x=o.x??450,y=o.y??690,r=o.r??265,t=o.t??0,M=palette(o.light??'station');
  g.save();g.translate(x,y);g.rotate(o.tilt??-.025);
  // The narrow stick neck and shoulder arcs preserve the full-body silhouette.
  seg(g,[[0,r*.84],[0,r*5.5]],r*.54,M.rim);
  seg(g,[[r*.04,r*.84],[r*.04,r*5.5]],r*.53,HERO.ink);
  seg(g,[[0,r*1.32],[-r*.57,r*1.76],[-r*.85,r*4.9]],r*.39,HERO.inkFar);
  seg(g,[[0,r*1.32],[r*.63,r*1.85],[r*.91,r*4.9]],r*.42,HERO.ink);
  scarf(g,0,r*1.28,r,t);
  circle(g,-r*.012,-r*.014,r*1.018,M.rim);
  paintHead(g,0,0,r,{...o,light:o.light??'station',front:true,
    blink:o.blink??((t+1.4)%3.7>3.57)});
  g.restore();
  return {head:{x,y,radius:r},bounds:{x:x-r*1.12,y:y-r*1.03,width:r*2.24,height:r*6.53}};
}

// Eight silhouettes, each with three muted palettes. No hero scarf or
// cream head in the native supporting-character rig. No random choice per frame.
const SILHOUETTES = [
  ['beanie','hoodie',.94], ['bun','trench',1.03], ['cap','jersey',1.08],
  ['spiky','tshirt',.89], ['ponytail','tracksuit',1.00], ['curly','dress',.96],
  ['fedora','suit',1.10], ['headband','labcoat',.91],
];
const PALETTES = [
  ['#b27055','#6b3d39'], ['#839d68','#455638'], ['#a28aa7','#5f4c65'],
  ['#bc9a57','#746136'], ['#648e82','#405e54'], ['#b77779','#70474e'],
  ['#9fa59f','#695b55'], ['#ae8667','#694f41'],
];
const ROTATIONS = [0,3,5];
export const MAX_SUPPORTING = SILHOUETTES.length * ROTATIONS.length;

export function createCast(supportIds = []) {
  if (!Array.isArray(supportIds) || supportIds.length > MAX_SUPPORTING)
    throw new RangeError('Cast supports 0–24 featured secondary IDs; reuse layouts across crowd depth tiers');
  if (supportIds.some(id => typeof id !== 'string' || !/^[a-z][a-z0-9_-]{0,47}$/.test(id) || id === HERO.id))
    throw new TypeError('Use unique lowercase secondary IDs; commuter is reserved for the hero');
  if (new Set(supportIds).size !== supportIds.length) throw new TypeError('Duplicate secondary ID');
  // Append IDs in story order; append-only edits never reassign an existing look.
  const roster = Object.freeze(Object.fromEntries(supportIds.map((id,i)=>{
    const slot = i % SILHOUETTES.length;
    const [head, top, scale] = SILHOUETTES[slot];
    const [color, headColor] = PALETTES[(slot + ROTATIONS[Math.floor(i/8)]) % PALETTES.length];
    return [id,Object.freeze({id,scale,outfit:Object.freeze({head,top,color,headColor})})];
  })));
  function draw(g,id,o={}) {
    if (id===HERO.id) return drawHero(g,o);
    if (!Object.hasOwn(roster,id)) throw new RangeError('Unknown cast ID: '+id);
    const person = roster[id];
    const a = actorModel({...o,s:(o.s??3.6)*person.scale});
    drawFigure(g,{x:a.x,y:a.y,s:a.s,pose:a.p,facing:a.facing,rot:a.rot,
      outfit:person.outfit, expr:o.expression??'neutral', look:o.look,
      blink:o.blink, talk:o.talk??0, shadow:o.shadow!==false, alpha:o.alpha??1,
      rim:{color:palette(o.light??'station').rim,dir:[-.8,-.4],w:3.1}});
    return actorResult(a);
  }
  return Object.freeze({hero:HERO,supporting:roster,draw});
}
