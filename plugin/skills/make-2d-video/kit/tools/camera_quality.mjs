// Structural camera evidence from applied transforms. This does not recognize
// objects in pixels or certify the accuracy of author-declared target bounds.
import fs from 'node:fs';
import path from 'node:path';

export function cameraFrameIssues(structural={}){
  const cameras=structural.cameras||[];
  const issues=cameras.flatMap(c=>(c.issues||[]).map(i=>({...i,shot_id:c.shot_id})));
  for(const id of structural.cameraExpected||[]){
    if(!cameras.some(c=>c.shot_id===id))issues.push({shot_id:id,code:'camera-v2-not-observed',severity:'error',message:'Storyboard requires Camera V2, but no main camera transform was applied.'});
  }
  return issues;
}

export function createCameraAudit(){
  const observations=new Map();
  return {
    record(frame,structural={}){
      if(!Number.isInteger(frame)||frame<0)throw new TypeError('Camera observation needs an output frame index');
      // Several workers/passes may sample one frame. Merge by shot so a later
      // sample cannot erase a previously observed geometric failure.
      let entry=observations.get(frame);
      if(!entry){entry={shots:new Set(),expected:new Set(),issues:new Map()};observations.set(frame,entry);}
      for(const c of structural.cameras||[])entry.shots.add(c.shot_id);
      for(const id of structural.cameraExpected||[])entry.expected.add(id);
      const issues=cameraFrameIssues(structural);
      for(const issue of issues)entry.issues.set(JSON.stringify([issue.shot_id,issue.code,issue.targetId,issue.severity]),issue);
      return issues;
    },
    report({shots=[],fps=24,scope='sampled',range=null}={}){
      if(!Number.isFinite(fps)||fps<=0||!['sampled','motion'].includes(scope))throw new TypeError('Invalid camera audit scope/fps');
      const detail=shots.map(s=>{
        const first=Math.max(Math.ceil(s.start*fps),range?.[0]??0),last=Math.min(Math.ceil(s.end*fps),range?.[1]??Infinity),required=s.camera?.version===2;
        let checked=0,observed=0;
        for(const [frame,entry] of observations){if(frame>=first&&frame<last){checked++;if(entry.shots.has(s.id))observed++;}}
        return {shot_id:s.id,required,planned_frames:Math.max(0,last-first),checked_frames:checked,observed_frames:observed,
          status:!observed?(required&&checked?'BLOCKED':'NOT_TESTED'):scope==='motion'&&required&&observed<last-first?'INCOMPLETE':'PASS'};
      });
      const groups=new Map();
      for(const [frame,entry] of [...observations].sort((a,b)=>a[0]-b[0]))for(const issue of entry.issues.values()){
        const key=JSON.stringify([issue.shot_id,issue.code,issue.targetId,issue.severity]);
        if(!groups.has(key))groups.set(key,{...issue,first_frame:frame,last_frame:frame,frame_count:0});
        const group=groups.get(key);group.last_frame=frame;group.frame_count++;
      }
      const issues=[...groups.values()];
      for(const shot of detail){
        const relevant=issues.filter(i=>i.shot_id===shot.shot_id);
        if(relevant.some(i=>i.severity==='error'))shot.status='BLOCKED';
        else if(shot.status==='PASS'&&relevant.some(i=>i.severity==='warning'))shot.status='REVIEW';
      }
      const hasEvidence=detail.some(s=>s.observed_frames>0);
      const incomplete=scope==='motion'&&detail.some(s=>s.required&&s.observed_frames!==s.planned_frames);
      const blocked=issues.some(i=>i.severity==='error')||detail.some(s=>s.status==='BLOCKED');
      return {schema:'aitrends.camera-quality.v1',scope,frame_range:range,
        status:blocked?'BLOCKED':incomplete?'INCOMPLETE':!hasEvidence?'NOT_TESTED':issues.some(i=>i.severity==='warning')?'REVIEW':'PASS',
        checked_frames:observations.size,observed_frames:[...observations.values()].filter(e=>e.shots.size).length,
        required_shots:detail.filter(s=>s.required).length,
        untested_shots:detail.filter(s=>s.planned_frames>0&&!s.observed_frames).length,shots:detail,issues,
        limitations:['Checks declared target rectangles and the main Camera V2 transform, not semantic image content.',
          'Legacy cameras, arbitrary custom transforms, occlusion and decorative parallax coverage remain unverified.',
          'Safe areas must reserve the actual captions/bars; incorrect or incomplete subject bounds cannot be inferred.',
          'Composition warnings require visual review; mathematical framing does not certify artistic quality.']};
    }
  };
}

export function writeCameraQualityReport(build,delivery,report){
  const esc=s=>String(s??'').replace(/\|/g,'\\|').replace(/\r?\n/g,' ');
  const lines=['# Cinematic Camera V2 — structural review','',`Status: **${report.status}** | Scope: **${report.scope}**`,
    `Checked frames: ${report.checked_frames}; frames with Camera V2: ${report.observed_frames}; shots without Camera V2 evidence: ${report.untested_shots}.`,'',
    '| Shot | Required | Observed / planned frames | Result |','|---|---|---:|---|',
    ...report.shots.map(s=>`| ${esc(s.shot_id)} | ${s.required} | ${s.observed_frames} / ${s.planned_frames} | ${s.status} |`),''];
  if(report.issues.length)lines.push('| Shot | Severity | Issue | First–last frame | Frames |','|---|---|---|---:|---:|',
    ...report.issues.map(i=>`| ${esc(i.shot_id)} | ${i.severity} | ${esc(i.code)}: ${esc(i.message)} | ${i.first_frame}–${i.last_frame} | ${i.frame_count} |`),'');
  lines.push('## Limits','',...report.limitations.map(x=>'- '+x));
  for(const dir of new Set([build,delivery])){
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(path.join(dir,'camera_quality.json'),JSON.stringify(report,null,2)+'\n');
    fs.writeFileSync(path.join(dir,'camera_quality.md'),lines.join('\n')+'\n');
  }
}
