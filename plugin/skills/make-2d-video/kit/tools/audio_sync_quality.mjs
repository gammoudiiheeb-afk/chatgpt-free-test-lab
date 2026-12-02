// Collect exact motion-frame observations, independent of worker execution order.
const check=(x,m)=>{if(!x)throw new Error('Audio sync: '+m)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createAudioSyncAudit(plan,story,fps){
 const enabled=!!plan?.shots?.some(s=>s.audio_sync),shots=new Map((plan?.shots??[]).map(s=>[s.id,s])),frames=new Map();
 if(enabled)check(plan.shots.every(s=>s.audio_sync?.version===1)&&plan.format.fps===fps,'invalid plan/format');
 const at=t=>story.shots.find(s=>t<s.end)??story.shots.at(-1);
 function record(frame,evidence){
  if(!enabled)return;
  const t=frame/fps,s=shots.get(at(t).id),m=evidence.audioMotion;
  check(s&&m&&m.shot_id===s.id&&Math.abs(m.time-(t-s.start))<1e-7,'missing exact native motion frame '+frame);
  const a=s.actions[m.action];
  check(a&&a.kind===m.kind&&t-s.start>=a.start-1e-7&&t-s.start<a.end+1e-7,'wrong action observation '+frame);
  check(m.contacts&&typeof m.contacts.F==='boolean'&&typeof m.contacts.B==='boolean'&&Array.isArray(m.held)&&m.door&&typeof m.door==='object','invalid contact state');
  const c=evidence.kineticCaption;
  if(s.typography)check(c&&c.shot_id===s.id,'missing caption observation');
  const v={action:m.action,contacts:m.contacts,held:m.held,door:m.door,cue:c?.cue_index??-1};
  if(frames.has(frame))check(same(frames.get(frame),v),'non-deterministic motion evidence');
  frames.set(frame,v);
 }
 function report(range){
  if(!enabled)return null;
  if(!range)return {schema:'aitrends.audio-visual-sync.v1',status:'SAMPLED_ONLY'};
  const [lo,hi]=range,rows=[];
  let count=0,complete=true;
  for(const s of plan.shots){
   const start=Math.ceil(s.start*fps),end=Math.ceil(s.end*fps);
   if(start>=hi||end<=lo)continue;
   const events=[];let prev=null,observed=0;
   if(start<lo||end>hi)complete=false;
   for(let f=start;f<end;f++){
    const cur=frames.get(f);if(!cur){complete=false;prev=null;continue}
    observed++;
    const hits=[];
    if(f===start)hits.push(['cut',0,'']);
    if(!prev||prev.action!==cur.action)hits.push(['action-start',cur.action,'']);
    if(cur.cue>=0&&cur.cue!==prev?.cue)hits.push(['caption-start',cur.cue,'']);
    if(prev){
     for(const part of ['F','B'])if(!prev.contacts[part]&&cur.contacts[part])hits.push(['footfall',prev.action,part]);
     const a=s.actions[cur.action],p=s.actions[prev.action];
     if(a.kind==='handle-prop'&&cur.held.includes(a.target)&&!prev.held.includes(a.target))hits.push(['grip',cur.action,'']);
     if(p.kind==='handle-prop'&&prev.held.includes(p.target)&&!cur.held.includes(p.target))hits.push(['release',prev.action,'']);
     if(p.kind==='sit'&&cur.action!==prev.action)hits.push(['seat-contact',prev.action,'']);
     if(a.kind==='open-door'&&(cur.door[a.target]??0)>0&&(prev.door[a.target]??0)===0)hits.push(['door-start',cur.action,'']);
    }
    for(const [trigger,index,part] of hits)for(const r of s.audio_sync.events)
      if(r.trigger===trigger&&r.index===index)events.push({rule:r.id,frame:f,trigger,index,part});
    prev=cur;
   }
   for(const r of s.audio_sync.events){const n=events.filter(e=>e.rule===r.id).length;if(!n||(r.trigger!=='footfall'&&n!==1))complete=false;}
   count+=observed;rows.push({id:s.id,start_frame:start,end_frame:end,observed_frames:observed,events});
  }
  return {schema:'aitrends.audio-visual-sync.v1',status:complete&&count===hi-lo?'PASS':'INCOMPLETE',
   proposal_sha256:plan.inputs.proposal_sha256,fps,observed_frames:count,shots:rows};
 }
 return {record,report};
}
// Comparing all approved shot evidence (not mutable build files) protects
// against a different visual event schedule in the A/V preview and final.
export function compareAudioSyncReports(current,approved){
 if(!current)return;
 check(current.status==='PASS','incomplete current motion evidence');
 const rows=approved.flatMap(x=>{check(x?.status==='PASS'&&x.fps===current.fps&&x.proposal_sha256===current.proposal_sha256,'stale batch evidence');return x.shots});
 check(rows.length===current.shots.length&&same(rows,current.shots),'motion event schedule changed after batch approval');
}
