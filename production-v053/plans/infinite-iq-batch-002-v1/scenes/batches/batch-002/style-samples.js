// Infinite IQ: final seven native shots. Only batch-002 source is replaced.
// Canonical cast, approved room, batch-001 scenes, audio, timing and engine are untouched.
import {registerShot,seg,poly} from '/engine/core.js';
import {HOME_HERO,SISTER,ENV_LEFT,ENV_RIGHT,sit,reach,person,homeBase,foreground,envelope,potatoArt,box,plan,view,smooth,point,mix,cl} from '../../sets/iq.js';
const PI=Math.PI,beat=(t,a,b)=>smooth((t-a)/(b-a));
const grip=(a,k)=>[a.x+a.pose['h'+k][0]*a.scale*a.facing,a.y+a.pose['h'+k][1]*a.scale];
const aim=(a,k,target,u=1)=>reach(a,k,point(grip(a,k),target,u));
const lean=(a,angle)=>{
 const p=a.pose,c=Math.cos(angle),s=Math.sin(angle),[x,y]=p.hip;
 for(const k of ['head','sh','eF','hF','eB','hB']){
  const dx=p[k][0]-x,dy=p[k][1]-y;p[k]=[x+dx*c-dy*s,y+dx*s+dy*c];
 }
 return a;
};
const head=(a,dx,dy)=>{a.pose.head[0]+=dx;a.pose.head[1]+=dy;return a;};
const rot=(v,a)=>[v[0]*Math.cos(a)-v[1]*Math.sin(a),v[0]*Math.sin(a)+v[1]*Math.cos(a)];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
const L=[...ENV_LEFT],R=[...ENV_RIGHT];
const leftGrip=[L[0]-55,L[1]+10],rightGrip=[R[0]-55,R[1]+10];
const heldCenter=(hand,angle)=>add(hand,rot([55,-10],angle));
function closedPair(g){envelope(g,...L,0);envelope(g,...R,0);}
function held(g,h,angle){envelope(g,...heldCenter(h,angle),angle,{standing:true});}
function idleGirl(t){return head(sit(SISTER),1.1*Math.sin(t*1.45),-.8*Math.sin(t*1.1));}
// s009 begins at the exact terminal hand targets and angles of approved s008.
// Both identical paper objects settle at equal height and return to the same
// two table marks. No asset substitution or swapping of envelope identity.
const balanceCam=plan(1.78,{x:606,y:1070,height:1130},{x:620,y:1080,height:1110});
registerShot('s009',{cameraVersion:2,draw(g,t){view(g,balanceCam,t,g=>{
 homeBase(g);
 const level=beat(t,0,.40),lower=beat(t,.61,1.46),release=beat(t,1.46,1.76);
 const a=sit(HOME_HERO);
 const l=point(point([505,905],[518,1009],level),leftGrip,lower);
 const r=point(point([665,965],[679,1009],level),rightGrip,lower);
 const lAngle=-.115*(1-level)*(1-lower),rAngle=.105*(1-level)*(1-lower);
 const h=aim(aim(a,'B',point(l,[509,1130],release)),'F',point(r,[530,1126],release));
 const actor=person(g,h,t,{expression:'worried',look:[.60,.21]});
 person(g,idleGirl(t+20.25),t,{expression:'smirk'});
 foreground(g);
 if(t<1.46){held(g,[actor.leftHand.x,actor.leftHand.y],lAngle);held(g,[actor.rightHand.x,actor.rightHand.y],rAngle);}
 else closedPair(g);
 });}});
const thinkCam=plan(3.84,{x:620,y:1060,height:1780},{x:562,y:1035,height:1530});
registerShot('s010',{cameraVersion:2,draw(g,t){view(g,thinkCam,t,g=>{
 homeBase(g);const concentration=beat(t,.15,.73)*(1-beat(t,1.7,2.4));
 const shrug=beat(t,1.78,2.47)*(1-beat(t,2.95,3.72));
 const a=head(lean(sit(HOME_HERO),.085*concentration-.055*shrug),2*concentration,-4*shrug);
 const b=aim(aim(a,'B',point([509,1130],[443,976],concentration)),'F',point([530,1126],[576,990],shrug));
 person(g,b,t,{expression:t<1.8?'thinking':t<2.65?'confused':'worried',look:t<2.65?[.55,.18]:[.67,.34]});
 person(g,idleGirl(t+22.03),t,{expression:'smirk',look:[.65,.12]});
 foreground(g);closedPair(g);
 });}});
// Physical card fits inside the selected envelope when the long axis is
// upright. The approved illustration is drawn at a uniform smaller scale,
// not changed or recolored. Camera inserts, rather than prop scaling, make
// the card readable. The original closed envelope was 148 by 88.
const C=[660,1122],mouth=C[1]-74,cardScale=.44,cardW=176*cardScale,cardH=245*cardScale;
const cardX=C[0]-cardW/2,holdSleeve=add(C,rot([-55,10],-PI/2));
const hiddenTop=mouth+2;
const scarfEdge=(10+223*.70-3)*cardScale;
const cueTop=mouth-scarfEdge;
const plainTop=cueTop+7.5;
const fullTop=mouth-cardH-5;
const cardHand=top=>[cardX+2,top+25];
function sleeveBack(g,c,open){
 const x=c[0]-44,y=c[1]-74;
 box(g,x,y,88,148,'#c5a988',5);box(g,x+2,y+2,84,144,'#f5e9d0',4);
 // The short end of the reverse face opens on a fixed top hinge.
 const flap=32*Math.sin(open*PI*.5);
 if(open>0){poly(g,[[x+3,y+2],[x+85,y+2],[x+66,y-flap],[x+22,y-flap]],'#e4d2b5');seg(g,[[x+3,y+2],[x+85,y+2]],2.5,'#af9273');}
}
function sleeveFront(g,c,open){
 const x=c[0]-44,y=c[1]-74;
 box(g,x,y,88,148,'#c5a988',5);box(g,x+2,y+2,84,144,'#f0e3c9',4);
 seg(g,[[x+5,y+6],[x+44,y+34],[x+83,y+6]],2.5,'#c8af8d');
 seg(g,[[x+5,y+143],[x+44,y+81],[x+83,y+143]],2.3,'#d8c4a3');
 if(open>0)seg(g,[[x+4,y+3],[x+84,y+3]],3,'#9d866f');
}
function drawCard(g,top){
 if(top>=mouth)return;
 g.save();g.beginPath();g.rect(cardX-2,top-2,cardW+4,mouth-top+2);g.clip();
 g.translate(cardX,top);g.scale(cardScale,cardScale);
 box(g,0,0,176,245,'#faf2dc',7);potatoArt(g,10,10,156,223);
 g.restore();
}
function paperScene(g,top,open=1){
 sleeveBack(g,C,open);drawCard(g,top);sleeveFront(g,C,open);
}
// The left hand supports the same E-L paper. The right wrist grips the
// emerging card edge; while still hidden it grips the flap/mouth instead.
function reader(g,t,top,{expression='thinking',look=[.62,.20],gesture=0}={}){
 const a=head(lean(sit(HOME_HERO),.05),1.5*gesture,-2*gesture);
 const h=aim(aim(a,'B',holdSleeve),'F',cardHand(Math.min(top,mouth)));
 return person(g,h,t,{expression,look});
}
const pickCam=plan(2.04,{x:644,y:1105,height:920},{x:655,y:1080,height:865});
registerShot('s011',{cameraVersion:2,draw(g,t){view(g,pickCam,t,g=>{
 homeBase(g);
 const approach=beat(t,.02,.36),turn=beat(t,.36,1.05),open=beat(t,1.06,1.54);
 const c=point(L,C,turn),angle=-PI/2*turn;
 const target=add(c,rot([-55,10],angle));
 const a=lean(sit(HOME_HERO),.06*approach);
 const flapPoint=[C[0]-24,mouth-28*open+8];
 const right=point([530,1126],flapPoint,beat(t,1.04,1.25));
 const top=point([hiddenTop,0],[mouth-8,0],beat(t,1.68,2.04))[0];
 const reachCard=point(right,cardHand(Math.min(top,mouth)),beat(t,1.59,1.77));
 const h=aim(aim(a,'B',target,approach),'F',reachCard);
 person(g,h,t,{expression:'thinking',look:[.67,.34]});
 person(g,idleGirl(t+25.87),t,{expression:'smirk'});
 foreground(g);envelope(g,...R,0);
 if(t<.36)envelope(g,...L,0);
 else if(t<1.05)envelope(g,...c,angle,{standing:true});
 else paperScene(g,top,open);
 });}});
const potatoCam=plan(1.30,{x:660,y:1050,height:700},{x:660,y:1045,height:625});
registerShot('s012',{cameraVersion:2,draw(g,t){view(g,potatoCam,t,g=>{
 homeBase(g);
 const top=mix(mouth-8,plainTop,beat(t,.01,.66));
 reader(g,t,top,{expression:t<.53?'thinking':'confused',look:[.67,.22]});
 person(g,idleGirl(t+27.91),t,{expression:'smirk'});
 foreground(g);envelope(g,...R,0);paperScene(g,top);
 });}});
const wrongCam=plan(2.54,{x:520,y:1010,height:1200},{x:536,y:1000,height:1170});
registerShot('s013',{cameraVersion:2,draw(g,t){view(g,wrongCam,t,g=>{
 homeBase(g);
 reader(g,t,plainTop,{expression:'worried',look:t<1.05?[.56,.25]:[.76,.10],gesture:beat(t,.34,.92)});
 person(g,idleGirl(t+29.21),t,{expression:'smirk',look:[.6,.10]});
 foreground(g);envelope(g,...R,0);paperScene(g,plainTop);
 });}});
// The same printed scarf crosses the real paper mouth at global 32.84s.
// It is completely clipped until the cue; both layers keep the same artwork.
function revealTop(t){
 if(t<1.09)return mix(plainTop,cueTop,beat(t,.63,1.09));
 return mix(cueTop,fullTop,beat(t,1.09,1.72));
}
function pointingGirl(g,t,top,progress=1){
 const b=head(lean(sit(SISTER),.46*progress),3*progress,0);
 const target=[C[0]+cardW/2+24,Math.min(mouth+8,top+scarfEdge+12)];
 return person(g,aim(b,'F',target,progress),t,{expression:'happy',look:[.63,.14]});
}
const revealCam=plan(2.56,{x:712,y:1050,height:1460},{x:665,y:1058,height:625});
registerShot('s014',{cameraVersion:2,draw(g,t){view(g,revealCam,t,g=>{
 homeBase(g);const top=revealTop(t);
 reader(g,t,top,{expression:t<1.09?'confused':'shocked',look:[.66,.12],gesture:beat(t,1.09,1.60)});
 pointingGirl(g,t,top,beat(t,.02,.95));
 foreground(g);envelope(g,...R,0);paperScene(g,top);
 });}});
const endCam=plan(1.13,{x:718,y:1080,height:1810},{x:718,y:1073,height:1760});
registerShot('s015',{cameraVersion:2,draw(g,t){view(g,endCam,t,g=>{
 homeBase(g);
 reader(g,t,fullTop,{expression:'shocked',look:[.57+.13*beat(t,.10,.65),.10],gesture:1});
 pointingGirl(g,t,fullTop,1);
 foreground(g);envelope(g,...R,0);paperScene(g,fullTop);
 });}});
