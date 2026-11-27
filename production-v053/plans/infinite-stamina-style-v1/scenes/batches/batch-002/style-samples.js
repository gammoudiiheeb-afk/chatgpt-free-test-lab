import {registerShot} from '/engine/core.js';
import {ROOM,plan,view,apartment} from '../../sets/stamina.js';
const group=plan(ROOM,4.22,{x:885,y:930,height:2240},{x:865,y:930,height:2160});
registerShot('s010',{draw(g,t){view(g,group,t,g=>apartment(g,t+17.97,{visitors:true,expression:'smile'}));}});
const close=plan(ROOM,1.22,{x:470,y:930,height:1220},{x:475,y:850,height:1010});
registerShot('s011',{draw(g,t){view(g,close,t,g=>apartment(g,t+22.19,{visitors:true,expression:'worried',reaction:true}));}});
