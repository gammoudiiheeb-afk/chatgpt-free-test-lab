import {registerShot} from '/engine/core.js';
import {POSES} from '/engine/rig2d.js';
import {HOME_HERO,SISTER,CHESS_HERO,MASTER,ENV_LEFT,ENV_RIGHT,sit,reach,person,homeBase,chessBase,foreground,envelope,chessboard,piece,square,plan,view,smooth,point} from '../../sets/iq.js';
const opening=plan(2.27,{x:390,y:957,height:1070},{x:390,y:940,height:1020});
registerShot('s001',{cameraVersion:2,draw(g,t){view(g,opening,t,g=>{
 homeBase(g);
 const hero=reach(sit(HOME_HERO),'F',[428,946]);
 person(g,hero,t,{expression:'confused',look:[.48,.35]});
 person(g,sit(SISTER),t,{expression:'smirk'});
 foreground(g);
 });}});
const pair=plan(2.94,{x:720,y:1110,height:1910},{x:720,y:1100,height:1850});
registerShot('s002',{cameraVersion:2,draw(g,t){view(g,pair,t,g=>{
 homeBase(g);
 const a=reach(sit(HOME_HERO),'F',[491,1141]),b=reach(reach(sit(SISTER),'F',[900,1145]),'B',[1020,1151]);
 person(g,a,t,{expression:t<.55?'thinking':'confused',look:[.6,.20]});
 const girl=person(g,b,t,{expression:'smirk',look:[.65,.1]});
 foreground(g);
 envelope(g, girl.rightHand.x-25,girl.rightHand.y-12,-.035);
 envelope(g, girl.leftHand.x-3,girl.leftHand.y-12,.035);
 });}});
const mateCam=plan(1.92,{x:722,y:1090,height:1860},{x:730,y:1085,height:1800});
registerShot('s004',{cameraVersion:2,draw(g,t){view(g,mateCam,t,g=>{
 chessBase(g);
 const start=square(6,7),end=square(7,7),u=smooth(t/.72),q=point(start,end,u);
 q[1]-=17*Math.sin(Math.PI*u);
 chessboard(g,{queenAt:q,drawQueen:false,clockStopped:t>.75});
 const base=sit(CHESS_HERO);base.pose.sh[0]+=10;base.pose.head[0]+=6;
 const target=[q[0],q[1]-51],released=point(target,[615,1145],smooth((t-.80)/.40));
 const hero=reach(base,'F',released);
 person(g,hero,t,{expression:'smirk',blink:true,light:'station'});
 const m=sit(MASTER);const reacted=reach(m,'F',[1000,915]);
 person(g,t>.75?reacted:m,t,{expression:t>.75?'surprised':'neutral',light:'station'});
 foreground(g,true);piece(g,'queen',q[0],q[1],true,1);
 });}});
const liftCam=plan(2.54,{x:545,y:1050,height:1470},{x:536,y:1000,height:1370});
registerShot('s008',{cameraVersion:2,draw(g,t){view(g,liftCam,t,g=>{
 homeBase(g);
 const u=smooth(t/.88),l=point([548,1150],[489,840],u),r=point([704,1150],[672,885],u);
 const hero=reach(reach(sit(HOME_HERO),'B',l),'F',r);
 const a=person(g,hero,t,{expression:u>.95?'worried':'thinking',look:[.6,-.1]});
 person(g,sit(SISTER),t,{expression:'smirk'});
 foreground(g);
 envelope(g,a.leftHand.x+26,a.leftHand.y-38,-.15,{standing:true});
 envelope(g,a.rightHand.x+23,a.rightHand.y-38,.15,{standing:true});
 });}});
