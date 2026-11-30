import {registerShot} from '/engine/core.js';
import {HOME_HERO,SISTER,ENV_RIGHT,CARD,sit,reach,person,homeBase,foreground,envelope,sleeve,cardTop,plan,view,smooth,point} from '../../sets/iq.js';
const reveal=plan(2.56,{x:705,y:1010,height:1830},{x:705,y:1000,height:1760});
registerShot('s014',{cameraVersion:2,draw(g,t){view(g,reveal,t,g=>{
 homeBase(g);
 const top=cardTop(t),hero=reach(reach(sit(HOME_HERO),'F',[CARD.cx-CARD.w/2+8,top+70]),'B',[CARD.cx-CARD.sleeveW/2+7,1174]);
 const girl=sit(SISTER);girl.pose.sh[0]+=15;girl.pose.head[0]+=10;
 const b=reach(girl,'F',point([1020,1145],[CARD.cx+CARD.w/2+20,top+158],smooth(t/.77)));
 person(g,hero,t,{expression:t>1.35?'shocked':'confused',look:[.55,.1]});
 person(g,b,t,{expression:'smirk',look:[.5,.1]});
 foreground(g);envelope(g,...ENV_RIGHT,0);
 sleeve(g,top);
 });}});
