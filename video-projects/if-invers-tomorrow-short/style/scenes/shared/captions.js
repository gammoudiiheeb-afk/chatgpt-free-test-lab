// Narration captions reveal only words already spoken. Native lookahead is disabled
// by the approved storyboard's per-shot captions:false declarations.
import { E, S, text, measure, rr, alpha, FONTS } from '/engine/core.js';

export function visibleCaption(info) {
  const d=info.shot.direction||{};
  if(d.caption_mode==='phone_text_only') return [];
  const indices=d.caption_mode==='mixed_phone_and_progressive'
    ? (d.context_caption_word_indices||[])
    : Array.from({length:d.word_indices[1]-d.word_indices[0]+1},(_,i)=>d.word_indices[0]+i);
  const groups=[];let group=[];
  for(const index of indices) {
    const w=E.words[index]; if(!w)continue;
    group.push({...w,index});
    if(group.length===4||/[.!?]$/.test(w.word)) {groups.push(group);group=[];}
  }
  if(group.length)groups.push(group);
  const eligible=groups.filter(x=>x[0].start<=info.globalT);
  if(!eligible.length)return [];
  const current=eligible[eligible.length-1];
  if(info.globalT>current[current.length-1].end+.5)return [];
  return current.filter(w=>w.start<=info.globalT);
}

export function drawProgressiveCaptions(g,info) {
  const words=visibleCaption(info); if(!words.length)return;
  const line=words.map(w=>w.word).join(' '),s=S();
  let size=64;
  while(size>44&&measure(g,line,size,FONTS.ui,900)>840)size-=2;
  const total=measure(g,line,size,FONTS.ui,900),x=(E.W-total)/2,y=1590;
  rr(g,x-26,y-51,total+52,102,20);g.fillStyle=alpha(s.ink,.81);g.fill();
  let cursor=x;
  words.forEach((w,i)=>{
    const col=i===words.length-1?s.ui.cream:alpha(s.ui.cream,.88);
    text(g,w.word,cursor,y,{font:FONTS.ui,weight:900,size,align:'left',color:col});
    cursor+=measure(g,w.word+' ',size,FONTS.ui,900);
  });
}
