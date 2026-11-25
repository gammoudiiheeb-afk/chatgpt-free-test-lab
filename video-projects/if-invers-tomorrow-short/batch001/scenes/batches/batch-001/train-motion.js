// Batch-001 dynamic version of the EXACT owner-approved station geometry.
// Shared style assets are immutable. Only the train transform and accident
// particles vary here; fixed architecture, barrier and floor retain their marks.
import { S, alpha, shade, mix, rr, poly, seg, circle, glow, linGrad, rng, clamp, ease } from '/engine/core.js';
import { palette, WORLD, GROUND, STATION } from '../../shared/world.js';

const rect=(g,x,y,w,h,c,r=0)=>{g.fillStyle=c;r?(rr(g,x,y,w,h,r),g.fill()):g.fillRect(x,y,w,h);};
const ellipse=(g,x,y,rx,ry,c,rotation=0)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,rotation,0,Math.PI*2);g.fill();};

export function derailPose(t){
  const p=ease.out(clamp((t+.12)/1.24));
  const impact=clamp((t-.87)/.35);
  const bounce=t>=.87&&t<1.22 ? Math.sin(impact*Math.PI*2)*7*(1-impact) : 0;
  return {x:STATION.carriage.x-310*(1-p),y:STATION.carriage.y-55*(1-p)+bounce,
    rotation:STATION.carriage.rotation*p};
}

function impactParticles(g,t){
  const M=palette('station'), C=derailPose(t), rnd=rng(235);
  // Scrape sparks are already underway at frame zero. A single stronger pulse
  // accompanies 'crashed' at0.89, then all sparks settle rather than restarting.
  for(let i=0;i<19;i++){
    const born=i<9?-.13+i*.022:.83+(i-9)*.017;
    const age=t-born,life=.28+rnd()*.18;
    const vx=-85-rnd()*180,vy=-35-rnd()*110;
    if(age<0||age>life)continue;
    const x=C.x+510+vx*age,y=C.y+60+vy*age+170*age*age;
    seg(g,[[x,y],[x+9+Math.abs(vx)*.025,y+4]],2.4,alpha(M.practical,(1-age/life)*.87));
  }
  const dust=clamp((t+.05)/.72)*(1-clamp((t-1.0)/.5));
  for(let i=0;i<7;i++){
    const phase=(t+.08)*(.8+i*.08),r=42+i*6;
    ellipse(g,C.x+450-i*46-phase*24,C.y+104-i*3-phase*19,r+phase*15,r*.36,
      alpha(M.fog,dust*(.045+(i%3)*.011)));
  }
}

function stationCarriage(g,t,wreck=true) {
  const M=palette('station'),C=derailPose(t);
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
  impactParticles(g,t);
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
export function drawMovingStation(g,t=0,o={}){
  g.save();
  if(o.pass!=='front')stationBack(g,t,o);
  if(o.pass!=='back')stationFront(g);
  g.restore();
  return {ground:GROUND,world:WORLD,barrier:STATION.barrier,lamp:STATION.lamp};
}

