// Project-owned motion captions; the pinned native engine remains unchanged.
import {E, allShots, registerShot} from '/engine/core.js';
const clamp = (x) => Math.max(0,Math.min(1,x));
const ease = (x) => 1-(1-clamp(x))**3;
export function drawMotionCaptions(g,t) {
  const words=E.words;
  if (!words?.length || !Number.isFinite(t)) return;
  let i=-1;
  for(let k=words.length-1;k>=0;k--){
    if(t>=words[k].start-.075){if(t<=words[k].end+.32)i=k;break;}
  }
  if(i<0)return;
  const start=Math.floor(i/4)*4, group=words.slice(start,start+4);
  const enter=ease((t-group[0].start+.075)/.22);
  const leave=clamp((t-group.at(-1).end-.04)/.28);
  const alpha=Math.min(1, .25+.75*enter)*(1-leave);
  if(alpha<=0)return;
  g.save();
  try{
    g.setTransform(E.PX,0,0,E.PX,0,0);
    g.globalCompositeOperation='source-over';g.globalAlpha=alpha;
    g.filter='none';g.direction='ltr';g.textAlign='left';g.textBaseline='middle';
    let sz=68;
    const labels=group.map(w=>w.word.trim());
    const font=()=>{g.font='900 '+sz+'px Nunito, sans-serif';};
    font();
    const width=()=>labels.reduce((a,x)=>a+g.measureText(x).width,0)+sz*.30*(labels.length-1);
    sz*=Math.min(1,E.W*.76/Math.max(1,width()));font();
    const gap=sz*.30, total=width();
    let x=(E.W-total)/2+88*(1-enter)-64*ease(leave);
    const y=E.H*.88;
    g.lineJoin='round';g.lineWidth=sz*.16;g.strokeStyle='rgba(8,12,22,.94)';
    labels.forEach((label,k)=>{
      const active=start+k===i;
      const emphasis=/\d|mph|hour|speed|miles/i.test(label);
      g.fillStyle=active?(emphasis?'#FFD45C':'#42E5FF'):'#F9FAFF';
      g.strokeText(label,x,y);g.fillText(label,x,y);
      x+=g.measureText(label).width+gap;
    });
  }finally{g.restore();}
}
// Native player imports project modules in lexical order. This is the final
// shared module, wrapping already registered 2D draws and 3D overlays.
for(const [id,def] of Object.entries(allShots())){
  if(def.kind==='3d'){
    const prev=def.overlay;
    registerShot(id,{...def,overlay(g,t,info,st){
      if(prev){g.save();try{prev(g,t,info,st);}finally{g.restore();}}
      drawMotionCaptions(g,info.globalT);
    }});
  }else{
    const prev=def.draw;
    registerShot(id,{...def,draw(g,t,info){
      g.save();try{prev(g,t,info);}finally{g.restore();}
      drawMotionCaptions(g,info.globalT);
    }});
  }
}
