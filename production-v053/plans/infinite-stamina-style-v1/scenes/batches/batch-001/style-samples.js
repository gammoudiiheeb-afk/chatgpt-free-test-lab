import {registerShot} from '/engine/core.js';
import {createCameraPlan} from '/engine/camera-v2.js';
import {STREET,FACADE,view,plan,track,exterior} from '../../sets/stamina.js';
const duration=2.05,speed=690,x0=180;
const runCam=createCameraPlan({world:STREET,duration,mode:'follow',height:1780,targets:[{id:'runner',keyframes:[{t:0,x:x0-210,y:510,width:420,height:960},{t:duration,x:x0+duration*speed-210,y:510,width:420,height:960}]}],safeArea:{top:.19,bottom:.12,left:.09,right:.13},composition:{x:.47,y:.57,lookRoom:.06,facing:1},smoothing:0,lookAhead:.07});
registerShot('s001',{draw(g,t){view(g,runCam,t,g=>track(g,t,x0+speed*t));}});
const outside=plan(FACADE,2.64,{x:540,y:960,height:1920});
registerShot('s006',{draw(g,t){view(g,outside,t,g=>exterior(g,true,t));}});
