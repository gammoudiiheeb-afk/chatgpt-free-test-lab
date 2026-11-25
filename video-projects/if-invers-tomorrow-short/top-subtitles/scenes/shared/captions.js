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

// One upper caption band for every part of the vertical Short. The frame's
// top 154px and side 80px stay clear. Two memory shots retain their existing
// EARLIER badge on the left; their captions use the open upper-right region.
export const TOP_CAPTION_SAFE_RECT=Object.freeze({x:80,y:154,width:920,height:126});
export const TOP_CAPTION_LAYOUT=Object.freeze({baselineY:208,maxTextWidth:840,
  badgeCenterX:640,badgeMaxTextWidth:588,paddingX:26,halfHeight:51});

// The renderer and read-only geometry checks share these exact font metrics.
// This changes layout only; visibleCaption remains the original timing authority.
export function progressiveCaptionGeometry(g,info) {
  const words=visibleCaption(info); if(!words.length)return null;
  const line=words.map(w=>w.word).join(' ');
  const hasEarlierBadge=info.shot.id==='s004'||info.shot.id==='s009';
  const maxWidth=hasEarlierBadge?TOP_CAPTION_LAYOUT.badgeMaxTextWidth:TOP_CAPTION_LAYOUT.maxTextWidth;
  const centerX=hasEarlierBadge?TOP_CAPTION_LAYOUT.badgeCenterX:E.W/2;
  let size=64;
  while(size>44&&measure(g,line,size,FONTS.ui,900)>maxWidth)size-=2;
  const total=measure(g,line,size,FONTS.ui,900),x=centerX-total/2,y=TOP_CAPTION_LAYOUT.baselineY;
  return {words,line,size,total,x,y,hasEarlierBadge,rect:{x:x-26,y:y-51,width:total+52,height:102}};
}

export function drawProgressiveCaptions(g,info) {
  const layout=progressiveCaptionGeometry(g,info); if(!layout)return;
  const {words,size,x,y,rect}=layout,s=S();
  rr(g,rect.x,rect.y,rect.width,rect.height,20);g.fillStyle=alpha(s.ink,.81);g.fill();
  let cursor=x;
  words.forEach((w,i)=>{
    const col=i===words.length-1?s.ui.cream:alpha(s.ui.cream,.88);
    text(g,w.word,cursor,y,{font:FONTS.ui,weight:900,size,align:'left',color:col});
    cursor+=measure(g,w.word+' ',size,FONTS.ui,900);
  });
}
