// Independent render-side evidence accounting. The browser paints first;
// actual frame evidence is checked against approved cue times and geometry.
import {selectCue,resolveDirection,validateCaptionBox,protectedGeometry,safeBand} from '../engine/kinetic-typography.js';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const check=(ok,msg)=>{if(!ok)throw new Error('Caption audit: '+msg)};
export function createTypographyAudit(plan,story,fps){
 const observed=new Map(), examples=new Map(), activeWords=new Set();
 const at=t=>story.shots.find(s=>t<s.end)??story.shots.at(-1);
 function record(frame,structural){
  const t=frame/fps,s=plan.get(at(t)?.id),e=structural.kineticCaption;
  if(!s){check(!e,'unplanned kinetic caption');return}
  const expected=selectCue(s,t);
  check(e&&e.shot_id===s.id&&Math.abs(e.time-t)<1e-8&&e.cue_index===expected.cueIndex&&same(e.active_words,expected.active),'missing or wrong frame/word timing '+frame);
  if(!expected.cue)check(e.status==='SILENCE'&&e.visible_words.length===0&&e.colored_words.length===0,'caption in silence');
  else{
   const c=expected.cue;
   check(e.status==='DRAWN'&&same(e.visible_words,c.words)&&e.direction===resolveDirection(c.text,s.settings.direction)&&e.entrance===c.entrance,'wrong rendered cue '+frame);
   check(Number.isFinite(e.font_size)&&e.font_size>=(s.zone[1]<.5?44:38)&&e.line_count>=1&&e.line_count<=s.settings.max_lines,'unreadable layout');
   const colored=new Map(e.colored_words.map(x=>[x.word,x]));
   const palette=new Map((c.word_colors??[]).map(x=>[x.word,x.color]));
   for(const i of c.words){
    const active=expected.active.includes(i),em=c.emphasis.includes(i)&&t>=s.words[i].start;
    if(active||em)check(colored.get(i)?.color===(em?(palette.get(i)??c.color):s.settings.active_color)&&colored.get(i).active===active,'word emphasis mismatch '+i);
    else check(!colored.has(i),'premature emphasis '+i);
   }
   check(colored.size===e.colored_words.length&&[...colored.keys()].every(i=>c.words.includes(i)),'invalid colored word IDs');
   const {width:W,height:H}=e.viewport,band=safeBand(s,W,H,0),subjects=protectedGeometry(s,structural,W,H);
   validateCaptionBox(e.box,band,subjects);
   for(const j of expected.active)activeWords.add(j);
   const k=s.id+':'+e.cue_index+':'+expected.active.join(',');
   if(examples.size<256&&!examples.has(k))examples.set(k,{frame,...e});
  }
  const stable=JSON.stringify({status:e.status,cue:e.cue_index,active:e.active_words,visible:e.visible_words,box:e.box??null});
  if(observed.has(frame))check(observed.get(frame).stable===stable,'non-deterministic frame evidence '+frame);
  observed.set(frame,{stable,shot:s.id,drawn:!!expected.cue});
 }
 function report(range){
  if(!plan.size)return null;
  if(!range)return {schema:'aitrends.kinetic-typography.v1',status:'SAMPLED_ONLY',observed_frames:observed.size,examples:[...examples.values()]};
  let planned=0,checked=0,drawn=0;const expectedWords=new Set(),seenWords=new Set();
  for(let f=range[0];f<range[1];f++){
   const s=plan.get(at(f/fps)?.id);if(!s)continue;
   planned++;const sample=observed.get(f);if(sample){checked++;if(sample.drawn)drawn++}
   for(const j of selectCue(s,f/fps).active)expectedWords.add(j);
  }
  for(const j of expectedWords)if(activeWords.has(j))seenWords.add(j);
  return {schema:'aitrends.kinetic-typography.v1',status:planned===0?'NOT_APPLICABLE':checked===planned&&seenWords.size===expectedWords.size?'PASS':'INCOMPLETE',
   planned_frames:planned,observed_frames:checked,caption_frames:drawn,silence_frames:checked-drawn,
   frame_addressable_words:expectedWords.size,observed_active_words:seenWords.size,examples:[...examples.values()]};
 }
 return {record,report};
}
