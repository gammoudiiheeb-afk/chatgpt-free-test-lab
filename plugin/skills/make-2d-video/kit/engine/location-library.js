// Reusable procedural locations. Original Canvas 2D geometry; no external assets.
// Distinct from styles: any location works under any of the colour styles.
// Draw back, then characters at depth 1, then front to correctly occlude actors.
import { E, V, mood, layer, glow, alpha, shade, mix, lerp, rr, circle, seg, linGrad, rng, text } from './core.js';
import { noteMissingVisual } from './asset-gaps.js';
import { drawRoomDepth, furnitureContactShadow, furnitureEdge } from './scene-depth.js';
import { recordClippedWindow } from './visual-qc-observer.js';
import { separateIndoorPalette } from './color-separation.js';

export const LOCATION_IDS = Object.freeze([
  'city-street', 'city-crossing', 'house-exterior', 'front-door', 'hallway',
  'kitchen', 'dining-room', 'living-room', 'bedroom', 'cafe', 'classroom',
  'office', 'lab', 'park', 'grocery', 'rooftop',
]);
const TERMS = {
  'city-street':['city','street','urban','road','avenue'],
  'city-crossing':['crossing','intersection','crosswalk','junction'],
  'house-exterior':['home outside','house outside','front yard','house exterior','garden house'],
  'front-door':['front door','door entrance','door opens','enter house'],
  'hallway':['hallway','corridor','entryway','foyer'],
  kitchen:['kitchen','cook','cooking','sink','stove'],
  'dining-room':['dining room','dinner','dining table','eat dinner'],
  'living-room':['living room','lounge','sofa','television'],
  bedroom:['bedroom','sleep','bed','wake up'],
  cafe:['cafe','coffee shop','restaurant cafe'],
  classroom:['classroom','school','students','teacher'],
  office:['office','meeting room','work desk'],
  lab:['lab','laboratory','scientist','experiment'],
  park:['park','playground','public garden'],
  grocery:['grocery','supermarket','shop','store'],
  rooftop:['rooftop','roof','skyline rooftop'],
};
export function findLocation(description) {
  const s = String(description ?? '').trim().toLowerCase();
  if (LOCATION_IDS.includes(s)) return s;
  for (const [name, words] of Object.entries(TERMS)) if (words.some(w => s.includes(w))) return name;
  return null;
}
export function resolveLocation(description, fallback = 'city-street') {
  return findLocation(description) || fallback;
}
const X = n => E.W*n, Y = n => E.H*n;
function rect(g,x,y,w,h,c) {g.fillStyle=c;g.fillRect(x,y,w,h);}
function rounded(g,x,y,w,h,r,c) {rr(g,x,y,w,h,r);g.fillStyle=c;g.fill();}
function gradRect(g,x,y,w,h,c1,c2) {rect(g,x,y,w,h,linGrad(g,x,y,x,y+h,[c1,c2]));}
function line(g,points,w,c){seg(g,points,w,c);}
// World outside a window is ALWAYS clipped to the glass. No skyline, sun or
// particles can bleed onto the wall, even with parallax camera transforms.
// Public for custom 2D location sets that have windows.
export function drawClippedWindow(g,x,y,w,h,M,o={}) {
  if (![x,y,w,h].every(Number.isFinite) || w<=0 || h<=0) throw new RangeError('valid window bounds required');
  const frame=Math.min(Math.max(1,Math.min(9,Math.min(w,h)*.035)),Math.min(w,h)*.24);
  // Recess shadow behind the frame makes the window read as wall geometry.
  rect(g,x-frame*1.7,y-frame*1.7,w+frame*3.4,h+frame*3.4,alpha(M.dark,.34));
  g.save();
  try {
    g.beginPath(); g.rect(x+frame,y+frame,w-2*frame,h-2*frame); g.clip();
    recordClippedWindow();
    gradRect(g,x,y,w,h,M.sky[0],M.sky[M.sky.length-1]);
    if(o.city) citySilhouette(g,x,y,w,h,M,o.seed??1);
    // Glass tint stays INSIDE the clipping region too.
    rect(g,x,y,w,h,alpha(M.key,.032));
    rect(g,x+12,y+10,w*.16,h*.76,alpha('#ffffff',.045));
  } finally { g.restore(); }
  // Frame and mullions AFTER the outside scene; these belong to the wall.
  rect(g,x,y,w,frame,shade(M.wall,.43));
  rect(g,x,y,frame,h,shade(M.wall,.40));
  rect(g,x+w-frame,y,frame,h,shade(M.wall,.35));
  rect(g,x,y+h-frame,w,frame,shade(M.wall,.48));
  rect(g,x+w*.5-frame*.5,y,frame,h,shade(M.wall,.38));
  rect(g,x,y+h*.55,w,frame*.8,shade(M.wall,.38));
  rect(g,x,y+h,w,Math.max(3,frame*.55),alpha(M.dark,.3));
}
const glass=drawClippedWindow;
function citySilhouette(g,x,y,w,h,M,seed=1){
  const random=rng(seed);const horizon=y+h*.87;
  for(let i=0;i<16;i++){
    const bw=w/12*(.8+random()), bx=x+(i-1)*w/14;
    const bh=h*(.22+random()*.55),by=horizon-bh;
    rect(g,bx,by,bw,bh,shade(M.wall,-.27-random()*.3));
    for(let r=0;r<4;r++)for(let c=0;c<3;c++) if(random()>.49)
      rect(g,bx+6+c*bw/4,by+10+r*bh/5,Math.max(2,bw/9),Math.max(2,bh/26),alpha(M.practical,.18+random()*.55));
  }
}
function lamp(g,x,y,M){line(g,[[x,y],[x,y-115]],8,shade(M.dark,.2));circle(g,x,y-126,13,M.practical);glow(g,x,y-125,85,M.practical,.24);}
function tree(g,x,y,s,M){
  line(g,[[x,y],[x-4*s,y-118*s]],17*s,shade(M.dark,.1));
  for(const [dx,dy,r] of [[-32,-160,46],[12,-190,50],[48,-152,39]]) circle(g,x+dx*s,y+dy*s,r*s,shade(M.grass,dy<-175?.12:-.15));
  circle(g,x-34*s,y-171*s,18*s,alpha(M.key,.05));
}
function cloud(g,x,y,w,M){g.fillStyle=alpha(M.fog,.21);g.beginPath();g.ellipse(x,y,w,25,0,0,Math.PI*2);g.fill();}
function sky(g,M,time=0){gradRect(g,-E.W,-E.H,E.W*3,E.H*3,M.sky[0],M.sky[M.sky.length-1]);
  const sx=X(.73),sy=Y(.2);glow(g,sx,sy,X(.28),M.key,.33);
  circle(g,sx,sy,Math.min(E.W,E.H)*.027,alpha(M.key,.7));
  cloud(g,X(.27)+time*2,Y(.22),X(.08),M);
}
function street(g,M,{crossing=false,rooftop=false,seed=1}={}){
  const ground=Y(.81);
  if(rooftop){ rect(g,-E.W,ground,E.W*3,E.H*2,shade(M.dark,-.15));for(let i=0;i<4;i++)rect(g,X(i*.33)-100,ground-60,140,80,shade(M.wall,-.25));
    line(g,[[-E.W,ground-28],[E.W*2,ground-28]],13,shade(M.wall,.3));return; }
  rect(g,-E.W,ground,E.W*3,E.H*.2,shade(M.floor,.06));
  rect(g,-E.W,ground+Y(.11),E.W*3,E.H,shade(M.road,-.12));
  line(g,[[0,ground+Y(.11)],[E.W,ground+Y(.11)]],5,shade(M.floor,.34));
  line(g,[[0,ground+Y(.35)],[E.W,ground+Y(.35)]],5,alpha(M.key,.22));
  if(crossing)for(let i=0;i<10;i++)rect(g,X(.06+i*.095),ground+Y(.14),X(.058),Y(.105),alpha(M.fog,.5));
  for(let i=0;i<6;i++){let bx=X(i/5)-X(.08),bh=Y(.36+(i%3)*.09),by=ground-bh;
    rect(g,bx,by,X(.19),bh,shade(M.wall,-.18-(i%3)*.06));
    rect(g,bx+X(.015),by-9,X(.15),12,shade(M.wall,.19));
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
      let xx=bx+X(.03+col*.045),yy=by+Y(.047+row*.085);
      rect(g,xx,yy,X(.025),Y(.039), (i+row+col)%3===0?alpha(M.practical,.8):shade(M.dark,.25));
      rect(g,xx,yy,X(.025),3,alpha(M.key,.18));
    }
    if(i===2||i===4)rect(g,bx+X(.065),ground-Y(.12),X(.06),Y(.12),shade(M.dark,.04));
  }
  for(let i=0;i<3;i++)lamp(g,X(.18+i*.37),ground,M);
}
function house(g,M,opts={}){
 const ground=Y(.81);
 rect(g,-E.W,ground,E.W*3,E.H,M.grass);
 rect(g,X(.12),ground-Y(.44),X(.77),Y(.44),shade(M.wall,.03));
 g.fillStyle=shade(M.dark,.12);g.beginPath();g.moveTo(X(.08),ground-Y(.43));g.lineTo(X(.5),ground-Y(.68));g.lineTo(X(.92),ground-Y(.43));g.closePath();g.fill();
 rect(g,X(.175),ground-Y(.32),X(.19),Y(.23),shade(M.dark,.11));glass(g,X(.185),ground-Y(.31),X(.17),Y(.21),M,{city:false});
 rect(g,X(.64),ground-Y(.32),X(.18),Y(.22),shade(M.dark,.11));glass(g,X(.65),ground-Y(.31),X(.16),Y(.20),M);
 drawDoor(g,X(.455),ground-Y(.31),X(.12),Y(.31),M,opts.doorOpen??0);
 rect(g,X(.37),ground,X(.29),Y(.025),shade(M.floor,.15));
 for(let i=0;i<4;i++){circle(g,X(.15+i*.24),ground-23,27,shade(M.grass,.15));}
 tree(g,X(.04),ground,1.5,M);tree(g,X(.95),ground,1.3,M);
}
function drawDoor(g,x,y,w,h,M,open=0){
 const k=Math.max(0,Math.min(1,Number(open)||0));rect(g,x-6,y-6,w+12,h+6,shade(M.dark,-.13));
 // revealing a visible interior as the door opens
 rect(g,x,y,w,h,shade(M.wall,-.37));rect(g,x+14,y+12,w-28,h-15,alpha(M.practical,.18));
 if(k<.99){
   let dw=w*(1-k*.79);
   gradRect(g,x,y,dw,h,shade(M.wall,-.22),shade(M.wall,-.42));
   rect(g,x+dw*.18,y+h*.18,dw*.45,4,alpha(M.key,.15));
   circle(g,x+dw*.85,y+h*.56,4, M.practical);
   line(g,[[x+dw,y],[x+dw,y+h]],4,alpha(M.key,.33));
 }
}
// Paint the opening panel again in the FOREGROUND, after the actor, to
// preserve the illusion of stepping from behind a physical door.
function doorPanelFront(g,x,y,w,h,M,opening){
  const open=Math.max(0,Math.min(1,Number(opening)||0));
  if(open>.995)return;
  const dw=w*(1-open*.79);
  gradRect(g,x,y,dw,h,shade(M.wall,-.22),shade(M.wall,-.42));
  line(g,[[x+dw,y],[x+dw,y+h]],4,alpha(M.key,.33));
  circle(g,x+dw*.85,y+h*.56,4,M.practical);
}
function interior(g,M,opts={}){
 const wall=Y(.79);const c=opts.cool?shade(M.wall,-.13):M.wall;
 gradRect(g,-E.W,-E.H,E.W*3,wall+E.H,shade(c,.25),shade(c,-.22));
 rect(g,-E.W,wall,E.W*3,E.H,shade(M.floor,-.09));
 for(let i=0;i<9;i++)line(g,[[i*X(.14),wall],[E.W*.5+(i-4)*X(.65),E.H*2]],2,alpha(M.key,.09));
 line(g,[[0,wall],[E.W,wall]],9,shade(M.wall,.26));
 // Shared depth/material separation for EVERY indoor 2D location.
 drawRoomDepth(g,M,{floorY:wall});
 glass(g,X(.64),Y(.13),X(.27),Y(.36),M,{city:true,seed:opts.seed||3});
 glow(g,X(.75),Y(.38),X(.19),M.key,.16);
}
function table(g,x,y,w,M,{front=false}={}){
 furnitureContactShadow(g,x,y+133,w*.63,23,M);
 const c=front?shade(M.wall,-.32):shade(M.wall,-.2);
 rounded(g,x-w/2,y,w,24,9,shade(c,.24)); furnitureEdge(g,x-w/2,y,w,24,M,{material:'wood'});rect(g,x-w*.41,y+20,15,120,c);rect(g,x+w*.35,y+20,15,120,c);
}
function chair(g,x,y,M){furnitureContactShadow(g,x,y+80,100,20,M);rounded(g,x-44,y-95,88,93,15,shade(M.wall,-.36));rect(g,x-34,y-4,13,82,shade(M.wall,-.35));rect(g,x+24,y-4,13,82,shade(M.wall,-.35));}
function picture(g,x,y,w,h,M){
 rect(g,x+8,y+9,w,h,alpha(M.dark,.22));
 rounded(g,x,y,w,h,5,shade(M.dark,.22));rect(g,x+8,y+8,w-16,h-16,shade(M.wall,.28));
 g.fillStyle=alpha(M.key,.35);g.beginPath();g.moveTo(x+20,y+h-16);g.lineTo(x+w*.38,y+h*.28);g.lineTo(x+w*.62,y+h*.65);g.lineTo(x+w*.85,y+h*.28);g.lineTo(x+w-18,y+h-16);g.closePath();g.fill();
}
function bed(g,M){const yy=Y(.77);furnitureContactShadow(g,X(.38),yy+Y(.055),X(.53),Y(.045),M);rounded(g,X(.16),yy-Y(.14),X(.45),Y(.15),16,shade(M.wall,-.34));rounded(g,X(.15),yy-Y(.185),X(.43),Y(.07),15,shade(M.fog,-.26));
 rounded(g,X(.13),yy-Y(.25),X(.075),Y(.25),12,shade(M.dark,.1));rounded(g,X(.24),yy-Y(.17),X(.13),Y(.065),12,shade(M.fog,.12));
 rect(g,X(.19),yy,X(.015),Y(.065),shade(M.dark,.12));rect(g,X(.54),yy,X(.015),Y(.065),shade(M.dark,.12));}
function counter(g,M,{sink=false,stove=false}={}){
 const yy=Y(.64);rect(g,X(.08),yy,X(.6),Y(.18),shade(M.wall,-.3));
 for(let i=0;i<4;i++){rect(g,X(.11+i*.14),yy+Y(.045),X(.12),Y(.115),shade(M.wall,-.13));
   line(g,[[X(.16+i*.14),yy+Y(.066)],[X(.2+i*.14),yy+Y(.066)]],4,shade(M.key,-.3));}
 rounded(g,X(.07),yy-13,X(.63),22,4,shade(M.floor,.35)); furnitureEdge(g,X(.07),yy-13,X(.63),22,M,{material:'stone'});
 if(sink){rounded(g,X(.2),yy-8,X(.16),13,5,shade(M.dark,.4));line(g,[[X(.28),yy-4],[X(.28),yy-52],[X(.3),yy-52]],8,shade(M.fog,-.2));}
 if(stove){for(let i=0;i<3;i++)circle(g,X(.42+i*.07),yy-6,16,shade(M.dark,.2));}
 rect(g,X(.09),Y(.15),X(.31),Y(.24),shade(M.wall,-.13));
 for(let i=0;i<2;i++)rect(g,X(.105+i*.14),Y(.17),X(.125),Y(.18),shade(M.wall,-.25));
}
function couch(g,M){const y=Y(.74);furnitureContactShadow(g,X(.35),y+58,X(.49),Y(.045),M);rounded(g,X(.14),y-Y(.13),X(.42),Y(.14),22,shade(M.wall,-.3));
 rounded(g,X(.135),y-Y(.23),X(.43),Y(.12),26,shade(M.wall,-.18)); furnitureEdge(g,X(.135),y-Y(.23),X(.43),Y(.12),M,{material:'fabric'});
 for(let i=0;i<3;i++)rounded(g,X(.17+i*.13),y-Y(.17),X(.12),Y(.09),11,shade(M.wall,-.09));
 rect(g,X(.17),y+3,13,60,shade(M.dark,.12));rect(g,X(.51),y+3,13,60,shade(M.dark,.12));}
function tv(g,M){rounded(g,X(.68),Y(.42),X(.24),Y(.2),12,shade(M.dark,-.45));gradRect(g,X(.696),Y(.437),X(.207),Y(.16),shade(M.sky[0],-.06),M.sky.at(-1));
 glow(g,X(.79),Y(.5),X(.16),M.practical,.15);rect(g,X(.785),Y(.62),12,Y(.11),shade(M.wall,.06));}
function shelves(g,M,opts={}){let y=Y(.25),x=X(.1);for(let i=0;i<3;i++){
  rect(g,x,y+i*Y(.13),X(.22),9,shade(M.wall,-.4));for(let j=0;j<6;j++){
    let xx=x+X(.018+j*.031);rect(g,xx,y-29+i*Y(.13),X(.017),29, shade(j%2===0?M.practical:M.fog,-.35));}}
}
function indoorSpecific(g,id,M,opts={}){
 const floor=Y(.79);
 if(id==='front-door'||id==='hallway'){
   drawDoor(g,X(.18),Y(.29),X(.16),floor-Y(.29),M,opts.doorOpen??0);picture(g,X(.55),Y(.24),X(.13),Y(.21),M);
   rounded(g,X(.48),floor-Y(.15),X(.2),Y(.15),10,shade(M.wall,-.27));
 } else if(id==='kitchen'){
   counter(g,M,{sink:true,stove:true});rounded(g,X(.72),Y(.53),X(.2),Y(.27),9,shade(M.wall,-.26));
   rect(g,X(.75),Y(.56),X(.13),5,shade(M.key,-.3));
 } else if(id==='dining-room'){
   picture(g,X(.22),Y(.2),X(.17),Y(.22),M);chair(g,X(.4),floor-10,M);chair(g,X(.67),floor-10,M);
   table(g,X(.53),floor-Y(.13),X(.4),M);
   line(g,[[X(.51),Y(.08)],[X(.51),Y(.36)]],5,shade(M.wall,-.15));circle(g,X(.51),Y(.37),25,M.practical);glow(g,X(.51),Y(.36),X(.16),M.practical,.28);
 } else if(id==='living-room'){
   couch(g,M);picture(g,X(.1),Y(.2),X(.21),Y(.19),M);tv(g,M);
 } else if(id==='bedroom'){
   bed(g,M);rounded(g,X(.7),floor-Y(.17),X(.13),Y(.17),7,shade(M.wall,-.3));
   lamp(g,X(.74),floor-Y(.18),M);picture(g,X(.22),Y(.24),X(.15),Y(.15),M);
 } else if(id==='cafe'){
   rounded(g,X(.06),Y(.19),X(.44),Y(.3),8,shade(M.wall,-.25));shelves(g,M);chair(g,X(.38),floor,M);chair(g,X(.65),floor,M);
   table(g,X(.52),floor-Y(.16),X(.37),M);
 } else if(id==='classroom'){
   rounded(g,X(.08),Y(.22),X(.48),Y(.3),12,shade(M.dark,-.12));
   for(let i=0;i<5;i++)line(g,[[X(.13),Y(.28+i*.04)],[X(.38+i*.02),Y(.28+i*.04)]],3,alpha(M.fog,.38));
   for(let i=0;i<3;i++)table(g,X(.21+i*.28),floor-Y(.14),X(.17),M);
 } else if(id==='office'){
   for(let i=0;i<2;i++)rounded(g,X(.1+i*.3),Y(.2),X(.19),Y(.21),7,shade(M.wall,-.2));
   table(g,X(.5),floor-Y(.18),X(.55),M);rounded(g,X(.36),floor-Y(.34),X(.25),Y(.13),9,shade(M.dark,.24));
 } else if(id==='lab'){
   for(let i=0;i<3;i++)rounded(g,X(.09+i*.19),Y(.23),X(.16),Y(.18),9,shade(M.dark,.12));
   table(g,X(.51),floor-Y(.18),X(.59),M);
   for(let i=0;i<5;i++) {let xx=X(.3+i*.09);circle(g,xx,floor-Y(.23),16,alpha(M.practical,.36));}
 } else if(id==='grocery'){
   for(let i=0;i<3;i++)for(let k=0;k<3;k++){
     let x=X(.07+i*.26),y=Y(.25+k*.16);
     rect(g,x,y,X(.19),9,shade(M.dark,.16));
     for(let j=0;j<6;j++)rounded(g,x+12+j*X(.026),y-30,X(.015),30,4,shade(j%2?M.practical:M.grass,.12));
   }
 }
}
function drawBackground(g,id,M,opts){
 if(['city-street','city-crossing','rooftop','park','house-exterior'].includes(id)){
   sky(g,M,opts.time||0);citySilhouette(g,0,Y(.31),E.W,Y(.46),M,opts.seed||5);
   if(id==='park'){rect(g,-E.W,Y(.79),E.W*3,E.H,M.grass);for(let i=0;i<6;i++)tree(g,X(i*.2),Y(.82),.7+(i%3)*.22,M);
     line(g,[[0,Y(.94)],[E.W,Y(.94)]],13,shade(M.floor,.4));}
   else if(id==='house-exterior')house(g,M,opts);
   else street(g,M,{crossing:id==='city-crossing',rooftop:id==='rooftop',seed:opts.seed});
 }else{
   interior(g,M,opts);indoorSpecific(g,id,M,opts);
 }
}
function frontLayer(g,id,M,opts){
 // Foreground silhouettes should be called AFTER character layers; actors can pass behind them.
 if(['city-street','city-crossing','house-exterior','rooftop'].includes(id)){
  rect(g,-E.W,Y(.957),E.W*3,Y(.07),shade(M.dark,-.22));
  for(let i=0;i<3;i++)line(g,[[X(.05+i*.45),Y(.82)],[X(.05+i*.45),Y(.96)]],5,shade(M.wall,-.3));
  if(id==='house-exterior' && opts.occludeDoor!==false)
    doorPanelFront(g,X(.455),Y(.81)-Y(.31),X(.12),Y(.31),M,opts.doorOpen);
  if(id==='city-street'||id==='city-crossing'){
    // Crop-visible side facades occupy the near plane; characters may walk behind.
    rect(g,X(-.07),Y(.13),X(.11),Y(.79),shade(M.wall,-.38));
    rect(g,X(.96),Y(.08),X(.13),Y(.84),shade(M.wall,-.38));
    rect(g,X(.977),Y(.19),X(.05),Y(.16),alpha(M.practical,.48));
  }
 } else if(id==='park'){tree(g,X(.02),Y(.96),1.45,M);tree(g,X(1.04),Y(.96),1.3,M);}
 else if(id==='front-door' && opts.occludeDoor!==false){
    doorPanelFront(g,X(.18),Y(.29),X(.16),Y(.79)-Y(.29),M,opts.doorOpen);
 } else if(['cafe','dining-room','kitchen','lab'].includes(id)){
   // Optional countertop / table as foreground for hand-object occlusion.
   if(opts.foregroundFurniture!==false){rounded(g,X(.18),Y(.84),X(.67),Y(.047),9,shade(M.floor,.1));
    rect(g,X(.21),Y(.883),X(.043),Y(.14),shade(M.wall,-.3));rect(g,X(.76),Y(.883),X(.043),Y(.14),shade(M.wall,-.3));}
 } else if(id==='living-room'){rect(g,-E.W,Y(.98),E.W*3,Y(.04),shade(M.dark,-.2));}
}
// opts: {pass:'all'|'back'|'front', moodName, time, seed, camera, doorOpen:0..1, foregroundFurniture}
// Camera controls use depth/parallax automatically; character drawing goes between the passes.
export function drawLocation(g, location, opts={}) {
 const exact=LOCATION_IDS.includes(location);
 const id=exact?location:resolveLocation(location);
 if (!exact && String(location??'').trim()) noteMissingVisual({
   type:'location',name:String(location),fallback:id,
   reason:'No exact reusable location template; used nearest available 2D/2.5D set.',
   suggestion:'Create a named reusable location template when this request recurs.',
 });
 const rawMood=mood(opts.moodName || (id.includes('city')?'dusk':'interiorWarm'));
 const M=opts.autoSeparateColors===false?rawMood:separateIndoorPalette(rawMood,id);
 const cam=opts.camera||{}; const pass=opts.pass||'all';
 if(pass==='back'||pass==='all')layer(g,cam,.63,x=>drawBackground(x,id,M,opts));
 if(pass==='front'||pass==='all')layer(g,cam,1.28,x=>frontLayer(x,id,M,opts));
 return {id, ground:Y(.81), mood:M, anchor:{door:[X(.52),Y(.67)],centre:[X(.5),Y(.81)]}};
}
