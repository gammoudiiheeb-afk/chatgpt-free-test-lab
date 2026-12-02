// Native kinetic typography, driven by the exact normalized production plan.
// No text reversal, inferred timings, external TTS or scene-side fake overlays.
const finite=Number.isFinite, clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const check=(ok,msg)=>{if(!ok)throw new Error('Kinetic typography: '+msg)};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const entrances=['none','right-to-left','left-to-right','pop','fade'];
export function contrast(color){
 check(hex(color),'invalid color');
 const l=c=>{const q=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*q[0]+.7152*q[1]+.0722*q[2]};
 return (l(color)+.05)/(l('#11131a')+.05);
}
// Pure validation shared by the browser and render process. Legacy projects
// and approved plans without the optional directive remain byte-compatible.
export function compileKineticPlan(plan,story,sourceWords,cfg){
 const map=new Map();
 if(!plan)return map;
 check(Array.isArray(plan.shots),'invalid saved plan');
 if(!plan.shots.some(s=>s.typography!==undefined))return map;
 check(plan.schema===1&&plan.status==='INTENT_VALIDATED_NOT_RENDER_READY'&&cfg.captions===true&&plan.format?.captions===true,'invalid caption contract');
 const format=plan.format,aspect=cfg.aspect||'16:9',zone=aspect==='9:16'?[.06,.08,.94,.24]:[.06,.72,.94,.94];
 check(format.aspect===aspect&&format.fps===(cfg.fps||24)&&eq(format.caption_safe_zone,zone),'approved format/safe-zone mismatch');
 check(Array.isArray(plan.words)&&Array.isArray(sourceWords)&&plan.words.length===sourceWords.length,'timeline mismatch');
 for(let i=0;i<sourceWords.length;i++){
  const w=plan.words[i],s=sourceWords[i];
  check(w.index===i&&w.word===s.word&&w.start===s.start&&w.end===s.end&&w.timing===(s.timing??'unknown'),'word timeline mismatch '+i);
 }
 check(plan.shots.length===story.shots.length,'shot count mismatch');
 for(let i=0;i<plan.shots.length;i++){
  const p=plan.shots[i],s=story.shots[i],o=p.typography;
  check(p.id===s.id&&p.start===s.start&&p.end===s.end,'storyboard timing mismatch');
  if(o===undefined)continue;
  check(o?.version===1&&['auto','ltr','rtl'].includes(o.direction)&&[1,2].includes(o.max_lines)&&contrast(o.active_color)>=4.5,'invalid directive');
  check(s.camera?.version===2&&s.captions!==false&&(!s.in||s.in.type==='cut'),'scene must use enabled captions, Camera V2 and cut transitions');
  const a=p.camera?.adaptive;
  check(a&&Array.isArray(a.secondary_targets),'missing adaptive camera');
  const protectedIds=[p.camera.target,...a.secondary_targets];
  check(protectedIds.length===new Set(protectedIds).size&&p.cast.every(id=>protectedIds.includes(id))&&p.actions.every(x=>!['sit','handle-prop','open-door'].includes(x.kind)||protectedIds.includes(x.target)),'missing protected subject/contact');
  const cues=p.captions,all=[];
  check(Array.isArray(cues),'missing cues');
  let end=p.start;
  for(const c of cues){
   check(Array.isArray(c.words)&&c.words.length>0&&c.words.length<=8&&c.words.every((v,j)=>Number.isInteger(v)&&v>=0&&v<plan.words.length&&(!j||v===c.words[j-1]+1)),'invalid cue indices');
   const ws=c.words.map(j=>plan.words[j]);
   check(ws.every(w=>w.start>=p.start&&w.end<=p.end&&w.end>w.start&&typeof w.word==='string'&&w.word.trim()&&!/[\r\n\t]/.test(w.word)),'invalid cue word timing');
   check(c.start===ws[0].start&&c.end===Math.max(...ws.map(w=>w.end))&&c.start>=end&&c.text===ws.map(w=>w.word).join(' ')&&eq(c.timing,ws.map(w=>w.timing)),'cue timing/text mismatch');
   check(Array.isArray(c.emphasis)&&new Set(c.emphasis).size===c.emphasis.length&&c.emphasis.every(j=>c.words.includes(j))&&entrances.includes(c.entrance)&&contrast(c.color)>=4.5,'invalid emphasis or entrance');
   const palette=c.word_colors??[];
   check(Array.isArray(palette)&&new Set(palette.map(x=>x.word)).size===palette.length&&palette.every(x=>c.emphasis.includes(x.word)&&contrast(x.color)>=4.5),'invalid word palette');
   all.push(...c.words);end=c.end;
  }
  const expected=plan.words.filter(w=>w.start>=p.start&&w.start<p.end).map(w=>w.index);
  check(eq(all,expected),'cue coverage mismatch');
  map.set(p.id,{id:p.id,start:p.start,end:p.end,settings:o,protectedIds,zone,cues,words:plan.words});
 }
 return map;
}
export function selectCue(shot,t){
 check(finite(t),'invalid sample time');
 const cueIndex=shot.cues.findIndex(c=>t>=c.start&&t<c.end);
 if(cueIndex===-1)return {cueIndex,active:[]};
 const cue=shot.cues[cueIndex],active=cue.words.filter(i=>t>=shot.words[i].start&&t<shot.words[i].end);
 return {cueIndex,cue,active};
}
export function resolveDirection(text,dir){
 if(dir!=='auto')return dir;
 // First strong letter, not digits or punctuation; full-line bidi shaping
 // is still delegated to Chromium, including embedded Latin/Arabic runs.
 for(const c of text)if(/\p{L}/u.test(c))return /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(c)?'rtl':'ltr';
 return 'ltr';
}
export function entranceState(kind,t,start,end){
 check(entrances.includes(kind)&&[t,start,end].every(finite)&&end>start,'invalid entrance');
 const p=smooth((t-start)/Math.min(.24,(end-start)*.32)),q=1-p;
 return {offset:kind==='right-to-left'?q:kind==='left-to-right'?-q:0,
  scale:kind==='pop'?.92+.08*p:1,alpha:kind==='fade'?.76+.24*p:1};
}
const intersects=(a,b)=>a.x<b.x+b.width-1e-6&&a.x+a.width>b.x+1e-6&&a.y<b.y+b.height-1e-6&&a.y+a.height>b.y+1e-6;
const goodBox=b=>b&&[b.x,b.y,b.width,b.height].every(finite)&&b.width>0&&b.height>0;
const inside=(b,z)=>b.x>=z.x-1e-6&&b.y>=z.y-1e-6&&b.x+b.width<=z.x+z.width+1e-6&&b.y+b.height<=z.y+z.height+1e-6;
export function protectedGeometry(shot,structural,W,H){
 const cameras=(structural?.cameras??[]).filter(c=>c.shot_id===shot.id),seen=new Set(),boxes=[];
 check(cameras.length>0,'missing applied camera '+shot.id);
 for(const c of cameras){
  check(c.viewport&&[c.viewport.width,c.viewport.height].every(v=>finite(v)&&v>0),'invalid camera viewport');
  for(const target of c.targets??[]){
   if(!shot.protectedIds.includes(target.id))continue;
   const b=target.screen;check(goodBox(b),'invalid protected ROI');
   boxes.push({id:target.id,x:b.x/c.viewport.width*W,y:b.y/c.viewport.height*H,width:b.width/c.viewport.width*W,height:b.height/c.viewport.height*H});
   seen.add(target.id);
  }
 }
 check(shot.protectedIds.every(id=>seen.has(id)),'missing applied subject ROI '+shot.id);
 return boxes;
}
export function safeBand(shot,W,H,bar=0){
 check([W,H,bar].every(finite)&&W>0&&H>0&&bar>=0,'invalid viewport/bars');
 const [x0,y0,x1,y1]=shot.zone,top=Math.max(y0*H,bar+4),bottom=Math.min(y1*H,H-bar-4);
 check(bottom>top,'cinematic bars consume caption safe band');
 return {x:x0*W,y:top,width:(x1-x0)*W,height:bottom-top};
}
export function validateCaptionBox(b,band,subjects){
 check(goodBox(b)&&inside(b,band),'caption outside reserved safe band');
 check(subjects.every(x=>!intersects(b,x)),'caption intersects protected subject');
}
const font=size=>'800 '+size+'px Nunito, "Noto Sans Arabic", Arial, sans-serif';
function lineText(words){return words.map(w=>w.word).join(' ')}
function measure(g,text,size,dir){
 g.font=font(size);g.direction=dir;g.textAlign='left';g.textBaseline='alphabetic';
 const m=g.measureText(text),ascent=Math.max(m.actualBoundingBoxAscent,size*.73),descent=Math.max(m.actualBoundingBoxDescent,size*.18);
 return {width:m.width,ascent,descent,left:Math.max(0,m.actualBoundingBoxLeft),right:Math.max(0,m.actualBoundingBoxRight-m.width)};
}
// Greedy whole-word wrapping; keep the logical order and use whole-line shaping.
// Never shrink below the readability floor or split a Unicode word.
function layout(g,words,band,settings,dir,vertical){
 const max=vertical?76:62,min=vertical?44:38;
 for(let size=max;size>=min;size-=2){
  const pad=size*.28,travel=size*.42,stroke=size*.06,limit=band.width-2*(pad+travel+stroke+size*.12);
  if(limit<=0)continue;
  const lines=[];let line=[];
  for(const w of words){
   const candidate=[...line,w],m=measure(g,lineText(candidate),size,dir);
   if(line.length&&m.width+m.left+m.right>limit){lines.push(line);line=[w];}else line=candidate;
  }
  if(line.length)lines.push(line);
  if(lines.length>settings.max_lines)continue;
  const metrics=lines.map(l=>measure(g,lineText(l),size,dir));
  if(metrics.some(m=>m.width+m.left+m.right>limit))continue;
  const lineH=Math.max(size*1.32,...metrics.map(m=>m.ascent+m.descent+size*.34));
  const width=Math.max(...metrics.map(m=>m.width+2*Math.max(m.left,m.right)))+2*(pad+stroke+size*.12);
  const height=lines.length*lineH+2*pad;
  if(width+2*travel<=band.width+1e-6&&height<=band.height)return {size,pad,travel,stroke,lineH,width,height,lines,metrics};
 }
 throw new Error('Kinetic typography: cue cannot fit readable safe band; split the phrase or change composition');
}
// Use a DOM Range to locate visual glyph runs in the same Chromium bidi/font
// engine used by canvas. Draw the ENTIRE line for every color pass, clipped to
// the range's visual rectangles; never draw individually reversed Arabic words.
const rangeCache=new Map();
function wordRanges(words,size,dir,width){
 const key=JSON.stringify([size,dir,lineText(words),words.map(w=>w.word)]);
 if(rangeCache.has(key))return rangeCache.get(key);
 check(typeof document!=='undefined','browser text shaping required');
 const el=document.createElement('span');el.dir=dir;
 Object.assign(el.style,{position:'absolute',left:'-100000px',top:'0',visibility:'hidden',display:'inline-block',
  whiteSpace:'pre',font:font(size),lineHeight:'1',textAlign:'left',letterSpacing:'0px',wordSpacing:'0px',padding:'0',margin:'0',border:'0'});
 el.textContent=lineText(words);document.body.appendChild(el);
 try{
  const bounds=el.getBoundingClientRect(),node=el.firstChild;
  check(bounds.width>0&&node,'font shaping failed');
  const ratio=width/bounds.width;check(ratio>.95&&ratio<1.05,'DOM/canvas text metrics mismatch');
  let offset=0;
  const result=words.map(w=>{
   const range=document.createRange();range.setStart(node,offset);range.setEnd(node,offset+w.word.length);offset+=w.word.length+1;
   const boxes=Array.from(range.getClientRects()).filter(r=>r.width>0).map(r=>({x:(r.left-bounds.left)*ratio,width:r.width*ratio}));
   check(boxes.length>0,'empty word glyph range '+w.index);
   return boxes;
  });
  if(rangeCache.size>=384)rangeCache.delete(rangeCache.keys().next().value);
  rangeCache.set(key,result);return result;
 }finally{el.remove()}
}
export function drawKineticCaption(g,shot,t,{W,H,bar=0,structural}){
 const selection=selectCue(shot,t),{cueIndex,cue,active}=selection;
 const base={shot_id:shot.id,time:t,cue_index:cueIndex,active_words:active};
 if(!cue)return {...base,status:'SILENCE',visible_words:[],colored_words:[]};
 const band=safeBand(shot,W,H,bar),subjects=protectedGeometry(shot,structural,W,H);
 const words=cue.words.map(i=>shot.words[i]),dir=resolveDirection(cue.text,shot.settings.direction);
 g.save();
 try{
  const l=layout(g,words,band,shot.settings,dir,H>W),anim=entranceState(cue.entrance,t,cue.start,cue.end);
  const cx=band.x+band.width/2+anim.offset*l.travel,cy=band.y+band.height/2;
  const bbox={x:cx-l.width*anim.scale/2,y:cy-l.height*anim.scale/2,width:l.width*anim.scale,height:l.height*anim.scale};
  validateCaptionBox(bbox,band,subjects);
  g.translate(cx,cy);g.scale(anim.scale,anim.scale);
  // Opaque dark backing gives contrast independent of the scene grade.
  g.fillStyle='#11131a';g.beginPath();g.roundRect(-l.width/2,-l.height/2,l.width,l.height,l.size*.26);g.fill();
  g.font=font(l.size);g.direction=dir;g.textAlign='left';g.textBaseline='alphabetic';
  g.lineJoin='round';g.lineWidth=l.stroke*2;g.strokeStyle='#11131a';
  const colors=new Map((cue.word_colors??[]).map(x=>[x.word,x.color])),colored=[];
  for(let row=0;row<l.lines.length;row++){
   const ws=l.lines[row],m=l.metrics[row],str=lineText(ws),x=-m.width/2;
   const lineCenter=-l.height/2+l.pad+l.lineH*(row+.5);
   const y=lineCenter+(m.ascent-m.descent)/2-l.size*.09;
   g.globalAlpha=1;g.strokeText(str,x,y);g.fillStyle='#ffffff';g.fillText(str,x,y);
   const ranges=wordRanges(ws,l.size,dir,m.width);
   for(let j=0;j<ws.length;j++){
    const w=ws[j],on=active.includes(w.index),em=cue.emphasis.includes(w.index)&&t>=w.start;
    if(!on&&!em)continue;
    const color=em?(colors.get(w.index)??cue.color):shot.settings.active_color;
    colored.push({word:w.index,color,active:on});
    g.save();g.beginPath();
    for(const r of ranges[j])g.rect(x+r.x-.3,y-m.ascent-l.stroke,r.width+.6,m.ascent+m.descent+2*l.stroke);
    g.clip();g.fillStyle=color;g.fillText(str,x,y);g.restore();
    if(on){
     const progress=clamp((t-w.start)/(w.end-w.start)),u=.24+.76*progress;
     g.globalAlpha=anim.alpha;g.fillStyle=color;
     for(const r of ranges[j])g.fillRect(x+r.x+(dir==='rtl'?r.width*(1-u):0),y+m.descent+l.size*.07,r.width*u,Math.max(3,l.size*.055));
     g.globalAlpha=1;
    }
   }
  }
  // Fade is a bounded graphic entrance: fade accent/underline via composited
  // decorative border, never make the synchronized spoken text unreadable.
  if(cue.entrance==='fade'&&anim.alpha<1){g.globalAlpha=anim.alpha;g.strokeStyle=shot.settings.active_color;g.lineWidth=2;g.beginPath();g.roundRect(-l.width/2+2,-l.height/2+2,l.width-4,l.height-4,l.size*.24);g.stroke();g.globalAlpha=1}
  return {...base,status:'DRAWN',direction:dir,entrance:cue.entrance,visible_words:[...cue.words],colored_words:colored,
   line_count:l.lines.length,font_size:l.size,box:bbox,band,protected:subjects,viewport:{width:W,height:H},animation:anim};
 }finally{g.restore()}
}
