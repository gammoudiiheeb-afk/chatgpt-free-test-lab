// M008: actual output frame coverage, not diagnostic stills.
import {createHash} from 'node:crypto';
import {validateActingFrame} from '../engine/acting-v2.js';
const check=(ok,msg)=>{if(!ok)throw new Error('Unified QC: '+msg)};
const hash=x=>createHash('sha256').update(x).digest('hex');
export const qualityEnabled=plan=>!!plan?.shots?.some(s=>s.acting||s.typography||s.audio_sync||s.camera?.adaptive);
const required=(s,story)=>({camera:story.camera?.version===2,acting:s.acting?.version===2,typography:!!s.typography,audio:!!s.audio_sync});
export function createUnifiedQualityAudit(plan,story,fps,planHash,runId){
 const enabled=qualityEnabled(plan),frames=new Map(),byId=new Map((plan?.shots??[]).map(s=>[s.id,s]));
 function record(frame,e){
  if(!enabled)return;
  check(Number.isInteger(frame)&&frame>=0&&!frames.has(frame),'duplicate/invalid output frame '+frame);
  const st=story.shots.find(s=>frame>=Math.ceil(s.start*fps)&&frame<Math.ceil(s.end*fps)),s=byId.get(st?.id);
  check(s&&s.start===st.start&&s.end===st.end,'unbound frame '+frame);
  const r=required(s,st),m=e.actingFrame,c=e.kineticCaption,a=e.audioMotion;
  check(!r.camera||(e.cameras??[]).some(x=>x.shot_id===s.id),'missing applied camera '+frame);
  check(!r.typography||c?.shot_id===s.id,'missing typography '+frame);
  check(!r.audio||a?.shot_id===s.id,'missing audio motion '+frame);
  let motion=null;
  if(r.acting){
   const t=frame/fps-s.start;
   check(m?.shot_id===s.id&&m.proposal_sha256===plan.inputs.proposal_sha256&&m.actor_id===s.cast[0]&&Math.abs(m.time-t)<1e-7,'missing/stale native acting observation '+frame);
   const action=s.actions[m.action];
   check(action&&action.kind===m.kind&&t>=action.start-1e-7&&t<action.end+1e-7,'wrong acting action '+frame);
   check(typeof m.contacts?.F==='boolean'&&typeof m.contacts?.B==='boolean'&&m.moved&&m.door,'invalid acting contacts');
   validateActingFrame(m.actor,{contacts:m.contacts});
   if(r.audio)check(a.action===m.action&&a.kind===m.kind&&JSON.stringify(a.contacts)===JSON.stringify(m.contacts)&&JSON.stringify(a.held)===JSON.stringify(Object.keys(m.moved).sort())&&JSON.stringify(a.door)===JSON.stringify(m.door),'audio/acting mismatch');
   motion=hash(JSON.stringify([frame,m.actor_id,m.action,m.actor,m.contacts,m.moved,m.door]));
  }else check(!m,'unplanned acting observation '+frame);
  frames.set(frame,{shot:s.id,required:r,motion});
 }
 function report(range){
  if(!enabled)return null;
  if(!range)return {schema:'aitrends.unified-quality.v1',status:'SAMPLED_ONLY'};
  const [lo,hi]=range,rows=[];let complete=frames.size===hi-lo;
  for(const st of story.shots){
   const s=byId.get(st.id),start=Math.ceil(st.start*fps),end=Math.ceil(st.end*fps);
   if(start>=hi||end<=lo)continue;
   if(start<lo||end>hi)complete=false;
   const r=required(s,st);
   const records=Array.from({length:end-start},(_,i)=>frames.get(start+i)).filter(x=>x?.shot===st.id);
   const counts=Object.fromEntries(Object.keys(r).map(k=>[k,records.filter(x=>x.required[k]).length]));
   if(records.length!==end-start||Object.keys(r).some(k=>counts[k]!== (r[k]?end-start:0)))complete=false;
   rows.push({id:st.id,start_frame:start,end_frame:end,observed_frames:records.length,required:r,counts,
    motion_sha256:r.acting?hash(records.map(x=>x.motion).join('\n')):null});
  }
  return {schema:'aitrends.unified-quality.v1',status:complete?'PASS':'INCOMPLETE',plan_sha256:planHash,run_id:runId,
   fps,frame_range:range,observed_frames:frames.size,shots:rows,artistic_review_required:true};
 }
 return {record,report};
}
