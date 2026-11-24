// Evidence-based visual-quality checks. No external dependencies or ML claims.
// General pixels can flag contrast/blankness, not identify characters, windows
// or semantic objects. Regions require explicit shot.qc.regions annotations.
import fs from 'node:fs';
import path from 'node:path';

const finite=n=>typeof n==='number'&&Number.isFinite(n);
const round=(n,d=2)=>Number(n.toFixed(d));
const average=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
const percentile=(sorted,p)=>sorted[Math.max(0,Math.min(sorted.length-1,Math.floor((sorted.length-1)*p)))];
const md=s=>String(s??'').replace(/\|/g,'\\|').replace(/\r?\n/g,' ');
const normBox=(b)=>Array.isArray(b)&&b.length===4&&b.every(finite)&&b[0]>=0&&b[1]>=0&&b[2]>0&&b[3]>0&&b[0]+b[2]<=1.00001&&b[1]+b[3]<=1.00001;

export function sampleFramePlan(story,fps=24,maxSamples=90){
  const out=[];if(!finite(fps)||fps<=0)throw new RangeError('fps must be positive');
  const shots=story?.shots||[];if(!Array.isArray(shots))throw new TypeError('shots must be array');
  for(const shot of shots){
    const len=Number(shot.end)-Number(shot.start);
    if(!finite(len)||len<=0)continue;
    const margin=Math.min(.45,len*.23);
    const ts=[Number(shot.start)+margin,(Number(shot.start)+Number(shot.end))*.5,Number(shot.end)-margin];
    const first=Math.ceil(Number(shot.start)*fps),last=Math.ceil(Number(shot.end)*fps)-1;
    if(last<first)continue;
    for(const t of ts){const frame=Math.max(first,Math.min(last,Math.round(t*fps))); if(!out.some(s=>s.frame===frame&&s.shot_id===shot.id))out.push({shot_id:shot.id,frame,time_s:round(frame/fps,4)});}
  }
  if(out.length<=maxSamples)return out;
  // Round-robin allocation prevents early shots dominating lengthy videos.
  const byShot=new Map();for(const s of out){if(!byShot.has(s.shot_id))byShot.set(s.shot_id,[]);byShot.get(s.shot_id).push(s);}
  const selected=[];for(let index=0;selected.length<maxSamples&&index<3;index++)for(const group of byShot.values()){
    if(group[index]&&selected.length<maxSamples)selected.push(group[index]);
  }
  return selected.sort((a,b)=>a.frame-b.frame);
}

function sampleRegion(data,width,height,box,step=1){
  const x0=Math.floor(box[0]*width),y0=Math.floor(box[1]*height);
  const x1=Math.min(width,Math.ceil((box[0]+box[2])*width)),y1=Math.min(height,Math.ceil((box[1]+box[3])*height));
  const lumas=[],rgb=[0,0,0];let nearBlack=0,nearWhite=0;
  for(let y=y0;y<y1;y+=step)for(let x=x0;x<x1;x+=step){
    const j=(y*width+x)*4,r=data[j],g=data[j+1],b=data[j+2];
    const l=.2126*r+.7152*g+.0722*b;lumas.push(l);rgb[0]+=r;rgb[1]+=g;rgb[2]+=b;
    if(l<11)nearBlack++;if(l>246)nearWhite++;
  }
  if(!lumas.length)return null;
  const mean=average(lumas),sd=Math.sqrt(average(lumas.map(v=>(v-mean)**2)));
  const sorted=lumas.slice().sort((a,b)=>a-b);
  const n=lumas.length;
  return {mean_luma:round(mean),std_luma:round(sd),p10_luma:round(percentile(sorted,.1)),
    p90_luma:round(percentile(sorted,.9)),dynamic_range:round(percentile(sorted,.9)-percentile(sorted,.1)),
    dark_fraction:round(nearBlack/n,4),bright_fraction:round(nearWhite/n,4),
    mean_rgb:rgb.map(v=>round(v/n)),pixel_count:n};
}

export function inspectVisualFrame({width,height,pixels,shot={},frame=0,time_s=0,structural={}}){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<8||height<8||!pixels||pixels.length!==width*height*4)
    throw new TypeError('inspectVisualFrame expects RGBA pixels for a known canvas');
  const full=sampleRegion(pixels,width,height,[0.06,0.12,.88,.74]);
  const risks=[];
  // Conservative heuristic: no auto color correction from a single histogram.
  // Letterboxing/fades/night can intentionally lower brightness; human review.
  if(full.dynamic_range<24&&full.std_luma<12)risks.push({kind:'low-overall-contrast',severity:'review',
    evidence:`P90-P10=${full.dynamic_range}; luminance std=${full.std_luma}`});
  if(full.dark_fraction>.975&&full.std_luma<7)risks.push({kind:'near-black-frame',severity:'review',
    evidence:`Dark fraction=${full.dark_fraction}`});
  const regions=[];
  for(const region of shot?.qc?.regions||[]){
    if(!normBox(region?.box)){risks.push({kind:'invalid-annotated-region',severity:'review',
      evidence:`Region ${String(region?.id||'?')} has no valid normalized [x,y,w,h] box`});continue;}
    const stats=sampleRegion(pixels,width,height,region.box);
    regions.push({id:String(region.id||region.role||'?'),role:String(region.role||'unknown'),box:region.box,...stats});
  }
  // Only explicitly labeled wall/furniture regions support this comparison.
  const wall=regions.find(r=>r.role==='wall'), furniture=regions.find(r=>r.role==='furniture');
  let materialContrast=null;
  if(wall&&furniture){
    const lum=Math.abs(wall.mean_luma-furniture.mean_luma);
    const rgb=Math.sqrt(wall.mean_rgb.reduce((s,c,i)=>s+(c-furniture.mean_rgb[i])**2,0));
    materialContrast={wall:wall.id,furniture:furniture.id,luma_delta:round(lum),rgb_distance:round(rgb),
      status:lum<17&&rgb<34?'REVIEW':'PASS'};
    if(materialContrast.status==='REVIEW')risks.push({kind:'low-wall-furniture-separation',severity:'review',
      evidence:`Annotated ${wall.id} versus ${furniture.id}: luminance delta=${round(lum)}, RGB distance=${round(rgb)}`});
  }
  const clipped=Number(structural.clippedWindows)||0;
  if(shot?.qc?.windowsExpected===true&&clipped===0)risks.push({kind:'expected-window-helper-not-used',severity:'review',
    evidence:'The shot declares a window but the shared clipped-window helper was not observed.'});
  return {shot_id:shot.id??null,frame,time_s,stats:full,regions,material_contrast:materialContrast,
    window_helper_calls:clipped,risks};
}

const CHECKS=[
  {id:'sampled_frame_readability',method:'pixel statistics on sampled rendered frames'},
  {id:'wall_furniture_separation',method:'pixel statistics in author-annotated rectangular regions'},
  {id:'shared_window_clipping',method:'invocations of shared clipped-window helper; custom drawing not verified'},
  {id:'camera_v2_framing',method:'declared target geometry and applied Camera V2 transforms; all motion frames when scope=motion'},
  {id:'character_pose_and_occlusion',method:'requires visual review or explicit pose geometry data'},
  {id:'unregistered_custom_scene_geometry',method:'cannot infer geometry from arbitrary scene JavaScript'},
];
export function buildVisualQualityReport({project='unknown',mode='video',frames=[],planned=[],error=null,shots=[],camera=null}={}){
  const reviewed=frames.filter(Boolean),risks=reviewed.flatMap(f=>f.risks.map(r=>({...r,shot_id:f.shot_id,frame:f.frame,time_s:f.time_s})));
  const hasAnnotations=reviewed.some(f=>f.material_contrast);
  const windowEvidence=reviewed.some(f=>f.window_helper_calls>0);
  const windowExpected=shots.some(s=>s.qc?.windowsExpected===true);
  const statuses={
    sampled_frame_readability:!reviewed.length?'NOT_TESTED':risks.some(r=>['low-overall-contrast','near-black-frame'].includes(r.kind))?'REVIEW':'PASS',
    wall_furniture_separation:!hasAnnotations?'NOT_TESTED':risks.some(r=>r.kind==='low-wall-furniture-separation')?'REVIEW':'PASS',
    shared_window_clipping:!reviewed.length?'NOT_TESTED':windowExpected&&!windowEvidence?'REVIEW':windowEvidence?'PASS':'NOT_TESTED',
    camera_v2_framing:camera?.status||'NOT_TESTED',
    character_pose_and_occlusion:'NOT_TESTED',
    unregistered_custom_scene_geometry:'NOT_TESTED',
  };
  const checks=CHECKS.map(c=>({...c,status:statuses[c.id]}));
  const summary={PASS:checks.filter(x=>x.status==='PASS').length,REVIEW:checks.filter(x=>x.status==='REVIEW').length,
    NOT_TESTED:checks.filter(x=>x.status==='NOT_TESTED').length};
  return {schema:'aitrends.visual-quality.v1',project,mode,generated_at:new Date().toISOString(),
    status:camera?.status==='BLOCKED'?'BLOCKED':error||camera?.status==='INCOMPLETE'?'INCOMPLETE':!reviewed.length?'NOT_TESTED':summary.REVIEW?'REVIEW':'PARTIALLY_TESTED',
    error:error?String(error):null,planned_samples:planned.length,reviewed_samples:reviewed.length,
    sampled_shots:[...new Set(reviewed.map(f=>f.shot_id))],checks,summary,risks,frames:reviewed,camera,
    caveats:['Pixel statistics only flag possible issues; do not prove acceptable composition.',
      'PASS for shared-window clipping means that helper ran, not that arbitrary custom drawn city layers are correctly clipped.',
      'Unannotated wall/furniture separation, pose validity, and object overlaps remain NOT_TESTED.',
      'Camera V2 geometry evidence is included in this approval-bound JSON and detailed in camera_quality.md; legacy/custom cameras are not inferred.',
      'All QC notes are separate files; no debug text is painted onto video.']};
}

export function writeVisualQualityReport(build,delivery,report){
  fs.mkdirSync(build,{recursive:true});fs.mkdirSync(delivery,{recursive:true});
  const json=path.join(build,'visual_quality.json'),txt=path.join(build,'visual_quality.md');
  fs.writeFileSync(json,JSON.stringify(report,null,2)+'\n');
  const lines=['# Smart Visual Quality — external report','',
    `Project: **${md(report.project)}** | Mode: **${md(report.mode)}** | Status: **${report.status}**`,
    `Samples: **${report.reviewed_samples}/${report.planned_samples}** | Review flags: **${report.risks.length}**`,
    '', '| Check | Status | Method |','|---|---|---|',
    ...report.checks.map(c=>`| ${c.id} | ${c.status} | ${md(c.method)} |`),
    '',`PASS=${report.summary.PASS}; REVIEW=${report.summary.REVIEW}; NOT_TESTED=${report.summary.NOT_TESTED}`, ''];
  if(report.error)lines.push(`ERROR: ${md(report.error)}`,'');
  if(report.risks.length){lines.push('| Shot | Time | Possible issue | Evidence |','|---|---:|---|---|');
    for(const r of report.risks.slice(0,100))lines.push(`| ${md(r.shot_id)} | ${r.time_s}s | ${md(r.kind)} | ${md(r.evidence)} |`);
    lines.push('');}
  lines.push('## Limitations','',...report.caveats.map(c=>`- ${c}`),'',
    'Use screenshots and human vision to review flags. This system does NOT automatically claim semantic object recognition or fix poses.');
  fs.writeFileSync(txt,lines.join('\n')+'\n');
  for(const f of [json,txt])fs.copyFileSync(f,path.join(delivery,path.basename(f)));
  return {json,md:txt};
}
