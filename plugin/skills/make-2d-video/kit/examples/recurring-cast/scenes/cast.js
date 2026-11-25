import { V,E,registerShot,linGrad,seg } from '/engine/core.js';
import { walkPose } from '/engine/rig2d.js';
import { createCast,drawHeroFace } from '/engine/if-invers-cast.js';
const cast = createCast(['guard','friend','passenger']);
function backdrop(g){
  g.fillStyle=linGrad(g,0,0,0,E.H,['#26293a','#565770','#313141']);
  g.fillRect(0,0,E.W,E.H);
  for(let i=1;i<5;i++)seg(g,[[i*E.W/5,E.H*.18],[i*E.W/5,E.H*.76]],3,'#737286');
  g.fillStyle='#302d3e';g.fillRect(0,E.H*.76,E.W,E.H*.24);
  seg(g,[[0,E.H*.76],[E.W,E.H*.76]],7,'#838395');
}
registerShot('hero_solo',{draw(g,t){
  backdrop(g);
  cast.draw(g,'commuter',{x:E.W*(.40+.12*t/2),y:E.H*.80,s:V(3.1,4.25),pose:walkPose(t*5),t,expression:'worried'});
}});
registerShot('hero_close',{draw(g,t){
  backdrop(g);
  drawHeroFace(g,{x:E.W*.5,y:E.H*.42,r:V(150,218),t,expression:t<.9?'worried':'thinking'});
}});
registerShot('same_hero_group',{draw(g,t){
  backdrop(g);
  const s=V(2.55,2.96);
  cast.draw(g,'guard',{x:E.W*.15,y:E.H*.77,s,facing:1,t,pose:'crossArms'});
  cast.draw(g,'passenger',{x:E.W*.82,y:E.H*.77,s,facing:-1,t,pose:'relaxed'});
  cast.draw(g,'friend',{x:E.W*.65,y:E.H*.84,s,facing:-1,t,pose:'talk',expression:'smile'});
  cast.draw(g,'commuter',{x:E.W*.36,y:E.H*.84,s:s*1.07,t,pose:'stand',expression:'worried'});
}});
