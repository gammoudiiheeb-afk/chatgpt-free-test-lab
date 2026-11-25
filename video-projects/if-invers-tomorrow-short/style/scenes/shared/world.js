// If Invers — shared native assets for the owner-reviewed style sample.
// This module registers no shots and does not advance Production Manager state.
// Draw inside ONE Camera V2 depth-1 world transform. All geometry is persistent.
import { S, mood, alpha, shade, mix, rr, poly, seg, circle, glow, linGrad, rng } from '/engine/core.js';
import { drawFigure, POSES, breathe, face } from '/engine/rig2d.js';
import { HERO, WORLD, GROUND, STATION, HOME } from './style-tokens.js';

export { HERO, WORLD, GROUND, STATION, HOME };

const rect = (g,x,y,w,h,c,r=0) => { g.fillStyle=c; r ? (rr(g,x,y,w,h,r),g.fill()) : g.fillRect(x,y,w,h); };
const ellipse = (g,x,y,rx,ry,c,rotation=0) => {
  g.fillStyle=c; g.beginPath(); g.ellipse(x,y,rx,ry,rotation,0,Math.PI*2); g.fill();
};
const clone = p => Object.fromEntries(Object.entries(p).map(([k,v])=>[k,[...v]]));

// hB is the same anatomical LEFT wrist and hF the RIGHT throughout this project.
// The native far/near drawing order is retained even when the left hand is lifted.
export const HERO_POSES = Object.freeze({
  stand: {...POSES.stand},
  ticket: {...POSES.stand, head:[3,-209], eF:[24,-141], hF:[34,-119], eB:[-12,-136], hB:[-16,-102]},
  phone: {...POSES.stand, head:[8,-204], sh:[2,-172], eB:[20,-138], hB:[45,-158], eF:[13,-135], hF:[18,-103]},
  phonePoint: {...POSES.stand, head:[8,-204], sh:[2,-172], eB:[20,-138], hB:[45,-158], eF:[40,-143], hF:[62,-165]},
});

export function palette(location='station') {
  const m=mood(location==='home'?'interiorWarm':'day'), cool=mood('interiorCool');
  return location==='home' ? {
    ...m, ink:S().ink, face:S().feature,
    wallLit:mix(m.wall,m.key,.19), wallShade:shade(m.wall,-.12),
    floorTop:mix(m.floor,m.key,.12), floorBottom:shade(m.floor,-.35),
  } : {
    ...m, ink:S().ink, face:S().feature,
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
  return {x:o.x??420,y:o.y??GROUND,s:o.s??3.6,facing:o.facing??1,p,t,rot:o.rot??0};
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
  const M=palette(o.light),ink=S().ink,white=S().feature;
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
    outfit:{top:'none',head:'none',kid:false},ink:S().ink,inkFar:S().inkFar,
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
  seg(g,[[r*.04,r*.84],[r*.04,r*5.5]],r*.53,S().ink);
  seg(g,[[0,r*1.32],[-r*.57,r*1.76],[-r*.85,r*4.9]],r*.39,S().inkFar);
  seg(g,[[0,r*1.32],[r*.63,r*1.85],[r*.91,r*4.9]],r*.42,S().ink);
  scarf(g,0,r*1.28,r,t);
  circle(g,-r*.012,-r*.014,r*1.018,M.rim);
  paintHead(g,0,0,r,{...o,light:o.light??'station',front:true,
    blink:o.blink??((t+1.4)%3.7>3.57)});
  g.restore();
  return {head:{x,y,radius:r},bounds:{x:x-r*1.12,y:y-r*1.03,width:r*2.24,height:r*6.53}};
}

function stationCarriage(g,t,wreck=true) {
  const M=palette('station'),C=STATION.carriage;
  g.save();g.translate(C.x,C.y);g.rotate(wreck?C.rotation:0);
  const shell=mix(M.wallLit,M.fog,.37),edge=shade(shell,-.22),glass=shade(M.wallShade,-.1);
  ellipse(g,0,137,758,52,alpha(S().ink,.25));
  // Bogies and wheels stay behind the carriage. One displaced bogie marks damage.
  for(const b of [-475,384]){
    rect(g,b-106,99,218,35,M.wallShade,9);
    for(const dx of [-62,64]){circle(g,b+dx,138+(wreck&&b>0?10:0),36,S().ink);circle(g,b+dx,138+(wreck&&b>0?10:0),15,edge);}
  }
  poly(g,[[-810,-137],[580,-137],[730,-99],[782,-26],[782,103],[-810,103]],shell);
  poly(g,[[-810,-137],[580,-137],[730,-99],[-810,-99]],mix(shell,M.rim,.35));
  poly(g,[[-810,42],[782,42],[782,103],[-810,103]],edge);
  // One muted ochre stripe is an invariant carriage landmark.
  rect(g,-810,11,1518,19,mix(M.practical,M.wallLit,.49));
  for(let x=-744;x<520;x+=183){
    rect(g,x,-80,143,77,glass,9);
    poly(g,[[x+8,-72],[x+63,-72],[x+20,-9],[x+8,-9]],alpha(M.key,.08));
    seg(g,[[x+2,-78],[x+138,-78]],2,alpha(M.rim,.35));
  }
  // Leading cab and the small kink at its lower corner are non-graphic damage.
  poly(g,[[566,-82],[675,-67],[715,-20],[565,-20]],glass);
  if(wreck){
    seg(g,[[653,-64],[631,-40],[658,-24]],2.5,alpha(M.fog,.52));
    poly(g,[[708,68],[783,70],[749,112],[680,99]],shade(edge,-.3));
    seg(g,[[691,111],[751,126],[788,114]],10,M.wallShade);
  }else seg(g,[[707,99],[780,99]],10,M.wallShade);
  for(const x of [-320,236]){rect(g,x,-88,77,180,mix(shell,edge,.25),5);seg(g,[[x+39,-80],[x+39,87]],3,edge);}
  g.restore();
}

function stationBack(g,t,o){
  const M=palette('station');
  rect(g,WORLD.x,WORLD.y,WORLD.width,WORLD.height,linGrad(g,0,-150,0,1160,M.sky));
  // Receding concourse architecture and a luminous overcast opening.
  poly(g,[[-600,375],[170,470],[1110,470],[1680,332],[1680,672],[-600,672]],mix(M.wallLit,M.fog,.19));
  for(let x=-520;x<1750;x+=190){rect(g,x,449,8,236,alpha(M.wallShade,.35));}
  rect(g,-600,613,2280,21,alpha(M.wallShade,.5));
  poly(g,[[-600,-300],[1680,-300],[1680,243],[1010,355],[-100,304],[-600,181]],shade(M.wallShade,-.12));
  poly(g,[[-600,169],[-100,294],[1010,345],[1680,234],[1680,265],[1010,375],[-100,321],[-600,200]],mix(M.wallLit,M.rim,.23));
  for(const x of [-90,1210]){poly(g,[[x,275],[x+33,277],[x+51,1100],[x+13,1100]],shade(M.wallShade,-.09));}
  seg(g,[[-430,70],[212,306]],22,alpha(M.wallLit,.52));
  seg(g,[[1390,65],[892,350]],18,alpha(M.wallLit,.52));
  // Main daylight opening is left-of-frame; subdued lamp is an unlit landmark.
  glow(g,128,430,470,M.key,.065);
  seg(g,[[STATION.lamp.x,STATION.lamp.foot],[STATION.lamp.x,STATION.lamp.y]],13,M.wallShade);
  rect(g,STATION.lamp.x-65,STATION.lamp.y-12,130,21,mix(M.wallLit,M.rim,.24),7);
  // Track bed. Converging rails and sleepers sit behind the platform barrier.
  rect(g,-600,844,2280,343,shade(M.wallShade,-.15));
  for(let n=0;n<15;n++){const y=855+n*19,w=800+n*39;seg(g,[[540-w,y],[540+w,y+29]],11,alpha(M.wallLit,.22));}
  seg(g,[[-600,1158],[1680,911]],9,mix(M.wallLit,M.rim,.45));
  seg(g,[[-600,1054],[1680,858]],7,mix(M.wallLit,M.rim,.34));
  stationCarriage(g,t,o.wreck!==false);
  // Concourse is on the near side of the barrier, below the railway image.
  rect(g,-600,1104,2280,1116,linGrad(g,0,1104,0,2220,[M.floorTop,M.floorBottom]));
  poly(g,[[-600,1104],[1680,1104],[1680,1130],[-600,1130]],mix(M.wallLit,M.fog,.22));
  for(const x of [-500,100,720,1370])seg(g,[[x,1117],[x+(x-540)*1.4,2220]],2.2,alpha(M.rim,.075));
  for(const y of [1320,1620,2030])seg(g,[[-600,y],[1680,y]],2,alpha(M.rim,.065));
  // Fixed two-post safety barrier. Hero is staged IN FRONT of this structure.
  for(const x of STATION.barrier.posts){
    rect(g,x-11,STATION.barrier.top,22,STATION.barrier.y-STATION.barrier.top,M.wallShade,6);
    rect(g,x-19,STATION.barrier.y-6,38,11,shade(M.wallShade,-.15),3);
    seg(g,[[x-6,STATION.barrier.top+7],[x-6,STATION.barrier.y-8]],2,alpha(M.rim,.32));
  }
  seg(g,[[-600,STATION.barrier.top],[1680,STATION.barrier.top]],17,M.wallShade);
  seg(g,[[-600,STATION.barrier.top-5],[1680,STATION.barrier.top-5]],3,alpha(M.rim,.48));
  seg(g,[[-600,1047],[1680,1047]],8,alpha(M.wallShade,.78));
  // Floor stripe and one short pair of landing marks establish recurring geography.
  poly(g,[[75,1165],[780,1165],[794,1175],[67,1175]],alpha(M.practical,.34));
  for(const x of [115,176,237])poly(g,[[x,1216],[x+37,1216],[x+29,1226],[x-8,1226]],alpha(M.rim,.14));
  if(o.atmosphere!==false){
    const rnd=rng(44);
    for(let i=0;i<13;i++){
      const x=-260+rnd()*1720,cy=720+rnd()*265,r=35+rnd()*72;
      ellipse(g,x+Math.sin(t*.13+i)*8,cy-r*.1,r,r*.34,alpha(M.fog,.035));
    }
  }
}
function stationFront(g){
  const M=palette('station');
  // Cropped foreground ledge gives depth but leaves the caption band open.
  poly(g,[[-600,1595],[24,1706],[24,1910],[-600,1860]],alpha(M.wallShade,.75));
  seg(g,[[-600,1595],[24,1706]],11,alpha(M.rim,.09));
}
export function drawStation(g,t=0,o={}){
  g.save();
  if(o.pass!=='front')stationBack(g,t,o);
  if(o.pass!=='back')stationFront(g);
  g.restore();
  return {ground:GROUND,world:WORLD,barrier:STATION.barrier,lamp:STATION.lamp};
}

function homeBack(g,t,o){
  const M=palette('home'),D=HOME.door,W=HOME.window;
  rect(g,WORLD.x,WORLD.y,WORLD.width,WORLD.height,M.wallShade);
  rect(g,-600,-300,2280,1620,linGrad(g,-600,0,1220,400,[M.wallLit,M.wallShade]));
  // One morning window is the key, rather than unrelated coloured practicals.
  rect(g,W.x-24,W.y-24,W.width+48,W.height+48,shade(M.dark,-.12),7);
  rect(g,W.x,W.y,W.width,W.height,linGrad(g,0,W.y,0,W.y+W.height,[mix(M.key,M.sky[0],.46),M.key]));
  rect(g,W.x+W.width*.48,W.y,12,W.height,shade(M.wall,-.25));
  rect(g,W.x,W.y+W.height*.52,W.width,11,shade(M.wall,-.25));
  rect(g,W.x-36,W.y+W.height+12,W.width+72,23,mix(M.wall,M.key,.28),3);
  poly(g,[[W.x+W.width,W.y+50],[W.x+W.width,W.y+W.height],[740,1320],[1046,1320]],alpha(M.key,.07));
  glow(g,W.x+W.width*.6,W.y+W.height*.65,480,M.key,.07);
  // Stable door with panel depth, inset seam, handle and keyhole.
  rect(g,D.x-25,D.y-25,D.width+50,D.height+30,shade(M.dark,-.1),5);
  rect(g,D.x-9,D.y-9,D.width+18,D.height+9,mix(M.wall,M.key,.18),3);
  rect(g,D.x,D.y,D.width,D.height,mix(M.wall,M.dark,.23),3);
  for(const [y,h] of [[D.y+65,327],[D.y+453,438]]){
    rect(g,D.x+39,y,D.width-78,h,alpha(M.dark,.22),6);
    seg(g,[[D.x+42,y+h],[D.x+42,y+5],[D.x+D.width-42,y+5]],2,alpha(M.rim,.10));
  }
  const H=HOME.handle;
  rect(g,H.x-14,H.y-31,18,73,mix(M.key,M.wall,.46),7);
  circle(g,H.x-5,H.y-7,13,mix(M.key,M.wall,.34));
  seg(g,[[H.x-5,H.y-7],[H.x+39,H.y-7]],8,mix(M.key,M.fog,.22));
  circle(g,H.x-5,H.y+20,3.4,M.dark);
  for(const y of [D.y+210,D.y+710])rect(g,D.x+D.width-8,y,13,49,mix(M.wall,M.key,.25),3);
  // Key hook and a single neutral coat; neither adds a second signature colour.
  rect(g,481,493,103,25,mix(M.wall,M.key,.24),7);
  for(const x of [500,554]){circle(g,x,510,5,M.dark);seg(g,[[x,512],[x,533],[x+6,533]],4,mix(M.key,M.wall,.48));}
  circle(g,505,548,10,alpha(M.key,.6));
  seg(g,[[505,556],[505,579],[514,579]],4,alpha(M.key,.6));
  rect(g,344,411,65,16,mix(M.wall,M.key,.28),4);
  seg(g,[[377,416],[377,448]],7,mix(M.wall,M.key,.22));
  poly(g,[[356,448],[373,455],[390,447],[414,478],[403,539],[393,524],
    [394,653],[348,653],[350,523],[338,538],[326,481]],shade(M.wall,-.4));
  seg(g,[[371,467],[371,635]],2,alpha(M.rim,.1));
  // Skirting, warm floor, perspective boards and an unpatterned fabric runner.
  rect(g,-600,1284,2280,36,shade(M.wall,-.29));
  seg(g,[[-600,1285],[1680,1285]],3,alpha(M.rim,.13));
  rect(g,-600,GROUND,2280,900,linGrad(g,0,GROUND,0,2220,[M.floorTop,M.floorBottom]));
  for(const x of [-560,-200,160,520,880,1240,1600])seg(g,[[x,GROUND],[x+(x-540)*1.1,2220]],2,alpha(M.key,.065));
  for(const y of [1490,1780,2150])seg(g,[[-600,y],[1680,y]],2,alpha(M.dark,.3));
  poly(g,[[344,1335],[878,1335],[1070,1685],[213,1685]],mix(M.wall,M.fog,.12));
  seg(g,[[356,1351],[865,1351]],3,alpha(M.key,.14));
  seg(g,[[234,1668],[1043,1668]],3,alpha(M.key,.14));
  poly(g,[[W.x+23,GROUND],[W.x+W.width,GROUND],[996,1751],[686,1751]],alpha(M.key,.095));
  seg(g,[[W.x+184,GROUND],[833,1751]],9,alpha(M.dark,.13));
  if(o.atmosphere!==false){
    const rnd=rng(73);
    for(let i=0;i<20;i++){
      const x=-40+rnd()*750,y=400+rnd()*850;
      circle(g,x+Math.sin(t*.3+i)*4,y-Math.sin(t*.22+i*.6)*3,1.3+rnd()*1.5,alpha(M.key,.12+rnd()*.09));
    }
  }
}
function homeFront(g){
  const M=palette('home');
  // The left jamb crops naturally during an insert; this is geometry, not bars.
  rect(g,-600,-300,463,2520,shade(M.dark,-.04));
  rect(g,-145,-300,10,2520,alpha(M.key,.08));
}
export function drawHome(g,t=0,o={}){
  g.save();
  if(o.pass!=='front')homeBack(g,t,o);
  if(o.pass!=='back')homeFront(g);
  g.restore();
  return {ground:GROUND,world:WORLD,door:HOME.door,handle:{...HOME.handle},window:HOME.window};
}
