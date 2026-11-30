// Native Infinite IQ Batch 001: eight complete, continuous actor/prop beats.
// Shared sets, approved cast identities, storyboard, timing and engine remain unchanged.
import {registerShot} from '/engine/core.js';
import {HOME_HERO,SISTER,CHESS_HERO,MASTER,ENV_LEFT,ENV_RIGHT,sit,reach,person,homeBase,chessBase,foreground,envelope,chessboard,piece,square,plan,view,smooth,point,mix,cl} from '../../sets/iq.js';
const PI=Math.PI;
const beat=(t,a,b)=>smooth((t-a)/(b-a));
const grip=(a,k)=>[a.x+a.pose['h'+k][0]*a.scale*a.facing,a.y+a.pose['h'+k][1]*a.scale];
const lean=(a,angle)=>{
 const p=a.pose,c=Math.cos(angle),s=Math.sin(angle),[x,y]=p.hip;
 for(const k of ['head','sh','eF','hF','eB','hB']){
  const dx=p[k][0]-x,dy=p[k][1]-y;p[k]=[x+dx*c-dy*s,y+dx*s+dy*c];
 }
 return a;
};
const aim=(a,k,target,u=1)=>reach(a,k,point(grip(a,k),target,u));
const head=(a,dx,dy)=>{a.pose.head[0]+=dx;a.pose.head[1]+=dy;return a;};
const startL=[838,1150],startR=[1010,1150];
const restL=[...ENV_LEFT],restR=[...ENV_RIGHT];
function closedPair(g,l=restL,r=restR){envelope(g,...l,0);envelope(g,...r,0);}
function handsOnPair(a,l,r,u=1){return aim(aim(a,'F',[l[0]+55,l[1]+10],u),'B',[r[0]+55,r[1]+10],u);}
const intro=plan(2.27,{x:390,y:957,height:1070},{x:390,y:940,height:1020});
registerShot('s001',{cameraVersion:2,draw(g,t){view(g,intro,t,g=>{
 homeBase(g);
 const a=head(lean(sit(HOME_HERO),.035*Math.sin(t*2.2)),1.7*Math.sin(t*2.5),2*Math.sin(t*1.8));
 const h=point([428,946],[450,920],beat(t,.12,.75));
 const hero=aim(a,'F',point(h,[486,1110],beat(t,1.40,2.10)));
 person(g,hero,t,{expression:t<.24?'thinking':'confused',look:[.55,.30]});
 person(g,handsOnPair(sit(SISTER),startL,startR),t,{expression:'smirk',look:[.65,.10]});
 foreground(g);closedPair(g,startL,startR);
 });}});
const pair=plan(2.94,{x:720,y:1110,height:1910},{x:720,y:1100,height:1850});
registerShot('s002',{cameraVersion:2,draw(g,t){view(g,pair,t,g=>{
 homeBase(g);
 const a=head(sit(HOME_HERO),2*beat(t,.35,1),3*beat(t,1.1,1.9));
 person(g,aim(a,'F',[491,1141]),t,{expression:t<.52?'thinking':'confused',look:[.65,.18]});
 const b=head(lean(sit(SISTER),.04*Math.sin(2.1*t)),1.6*Math.sin(t*2.8),-.9*beat(t,.4,.9));
 person(g,handsOnPair(b,startL,startR),t,{expression:t<.5?'smirk':'happy',look:[.65,.1]});
 foreground(g);closedPair(g,startL,startR);
 });}});
// Chess uses the very same board coordinates from the approved style.
// White Kf6, Qg6, black Kh8; Qg7 is checkmate. Only the queen changes squares.
const q0=square(6,7),q1=square(7,7),topOf=q=>[q[0],q[1]-53];
const chessApproach=plan(2.24,{x:720,y:1110,height:1900},{x:730,y:1090,height:1810});
registerShot('s003',{cameraVersion:2,draw(g,t){view(g,chessApproach,t,g=>{
 chessBase(g);chessboard(g,{queenAt:q0,drawQueen:false,clockStopped:false});
 const a=lean(sit(CHESS_HERO),.31*beat(t,.15,.9));
 const hero=aim(a,'F',topOf(q0),beat(t,.70,1.60));
 person(g,hero,t,{expression:'smirk',blink:true,light:'station'});
 const b=head(sit(MASTER),-1.8*Math.sin(t*1.8),2*beat(t,.5,1.8));
 person(g,aim(b,'F',[998,1140],.65),t,{expression:'thinking',look:[.6,.30],light:'station'});
 foreground(g,true);piece(g,'queen',q0[0],q0[1],true,1);
 });}});
const mateCam=plan(1.92,{x:722,y:1090,height:1860},{x:730,y:1085,height:1800});
registerShot('s004',{cameraVersion:2,draw(g,t){view(g,mateCam,t,g=>{
 chessBase(g);
 const u=beat(t,.04,.78),q=point(q0,q1,u);q[1]-=17*Math.sin(PI*u);
 const release=beat(t,.82,1.28),a=lean(sit(CHESS_HERO),.31*(1-.82*release));
 const h=aim(a,'F',point(topOf(q),[595,1141],release));
 chessboard(g,{queenAt:q,drawQueen:false,clockStopped:t>=.82});
 person(g,h,t,{expression:'smirk',blink:true,light:'station'});
 const reaction=beat(t,.79,1.33),b=lean(sit(MASTER),-.14*reaction);
 person(g,aim(b,'F',[996,907],reaction),t,{expression:t<.82?'thinking':'surprised',light:'station',look:[.60,.18]});
 foreground(g,true);piece(g,'queen',q[0],q[1],true,1);
 });}});
// Identical sealed sleeves begin on the sister's side. Her wrists push each
// rear edge to release, then the papers coast with decreasing speed.
const slideCam=plan(3.36,{x:720,y:1110,height:1910},{x:700,y:1100,height:1790});
const pushedL=[750,1150],pushedR=[910,1150];
function coast(u){u=cl(u);return 1-(1-u)**2;}
registerShot('s005',{cameraVersion:2,draw(g,t){view(g,slideCam,t,g=>{
 homeBase(g);
 const p=beat(t,.16,.98),k=coast((t-.98)/.85);
 const l=point(point(startL,pushedL,p),restL,k),r=point(point(startR,pushedR,p),restR,k);
 const a=head(sit(HOME_HERO),2*beat(t,.6,1.4),4*beat(t,1,1.85));
 person(g,aim(a,'F',[485,1135]),t,{expression:'thinking',look:[.65,.35]});
 const b=lean(sit(SISTER),.26*beat(t,.16,.60)*(1-beat(t,1.0,1.7)));
 const recover=beat(t,.99,1.66),pl=t<.98?l:pushedL,pr=t<.98?r:pushedR;
 const girl=aim(aim(b,'F',point([pl[0]+55,pl[1]+10],grip(b,'F'),recover)),'B',point([pr[0]+55,pr[1]+10],grip(b,'B'),recover));
 person(g,girl,t,{expression:'smirk',look:[.65,.25]});
 foreground(g);closedPair(g,l,r);
 });}});
const explainCam=plan(2.20,{x:810,y:1080,height:1650},{x:825,y:1065,height:1570});
registerShot('s006',{cameraVersion:2,draw(g,t){view(g,explainCam,t,g=>{
 homeBase(g);
 const a=head(sit(HOME_HERO),3*beat(t,.1,.6),3*beat(t,.8,1.4));
 person(g,aim(a,'F',[489,1141]),t,{expression:'thinking',look:[.7,.3]});
 const u=beat(t,.18,.63)*(1-beat(t,1.64,2.08)),b=lean(sit(SISTER),.12*u);
 const h=aim(b,'F',[808+28*Math.sin(t*2.3),1088],u);
 person(g,h,t,{expression:'smirk',look:[.65,.17]});
 foreground(g);closedPair(g);
 });}});
const doubtCam=plan(2.78,{x:670,y:1050,height:1690},{x:645,y:1045,height:1600});
registerShot('s007',{cameraVersion:2,draw(g,t){view(g,doubtCam,t,g=>{
 homeBase(g);
 const a=head(lean(sit(HOME_HERO),.055*beat(t,.45,1.15)),2*Math.sin(t*1.7),4*beat(t,.5,1.3));
 person(g,aim(a,'F',[500,1143]),t,{expression:t<.48?'thinking':'confused',look:[.67,.35]});
 const b=head(lean(sit(SISTER),-.055*beat(t,.2,.8)),1.7*Math.sin(t*2),-1.4*beat(t,.4,1));
 const u=.60*beat(t,.25,.85)*(1-beat(t,1.70,2.5));
 person(g,aim(b,'F',[1008,1003],u),t,{expression:t<.50?'smirk':'happy',look:[.65,.1]});
 foreground(g);closedPair(g);
 });}});
// Two wrists grip the identical sleeves at their same left edges. The
// envelope pivots about that precise contact, not about a floating center.
const liftCam=plan(2.54,{x:545,y:1050,height:1470},{x:536,y:1000,height:1370});
function heldEnvelope(g,h,angle){
 const dx=55,dy=-10,c=Math.cos(angle),s=Math.sin(angle);
 envelope(g,h[0]+dx*c-dy*s,h[1]+dx*s+dy*c,angle,{standing:true});
}
registerShot('s008',{cameraVersion:2,draw(g,t){view(g,liftCam,t,g=>{
 homeBase(g);
 const a=lean(sit(HOME_HERO),.115*beat(t,.05,.44)*(1-beat(t,.45,1.16)));
 const left=[restL[0]-55,restL[1]+10],right=[restR[0]-55,restR[1]+10];
 const u=beat(t,.44,1.31),l=point(left,[505,905],u),r=point(right,[665,965],u);
 const h=aim(aim(a,'B',l,beat(t,0,.44)),'F',r,beat(t,0,.44));
 const hero=person(g,h,t,{expression:u<.93?'thinking':'worried',look:[.65,-.17]});
 person(g,sit(SISTER),t,{expression:'smirk',look:[.66,.11]});
 foreground(g);
 if(t<.44)closedPair(g);
 else {heldEnvelope(g,[hero.leftHand.x,hero.leftHand.y],-.115*u);heldEnvelope(g,[hero.rightHand.x,hero.rightHand.y],.105*u);}
 });}});
