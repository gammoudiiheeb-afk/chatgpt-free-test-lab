// Renderer-side evidence: a layout must actually be painted in every required frame.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
export function layoutFrameIssues(structural={}){
 const layouts=structural.layouts??[],issues=layouts.flatMap(l=>(l.issues??[]).map(i=>({...i,shot_id:l.shot_id})));
 for(const id of structural.layoutExpected??[]){
  const found=layouts.filter(l=>l.shot_id===id);
  if(found.length!==1||found[0]?.status!=='PASS'||!Number.isInteger(found[0]?.itemCount)||found[0].itemCount<1)
   issues.push({shot_id:id,code:'REQUIRED_LAYOUT_NOT_VALIDATED',severity:'error',message:'Expected exactly one successfully drawn nonempty scene layout'});
 }
 for(const id of structural.compositionExpected??[]){
  const found=layouts.filter(l=>l.shot_id===id);
  const c=found[0]?.composition;
  if(found.length!==1||c?.status!=='PASS'||!Array.isArray(c.metrics)||!c.metrics.length||!Array.isArray(c.choices)||c.choices.length!==c.metrics.length||c.issues?.length||JSON.stringify(c.drawOrder)!==JSON.stringify(found[0].drawOrder))
   issues.push({shot_id:id,code:'REQUIRED_COMPOSITION_NOT_VALIDATED',severity:'error',message:'Expected actual solved composition paint evidence'});
 }
 for(const id of structural.interactionExpected??[]){
  const found=layouts.filter(l=>l.shot_id===id),e=found[0]?.interaction;
  if(found.length!==1||e?.status!=='PASS'||e?.actorDraws!==1||!e.phase||e.issues?.length||JSON.stringify(e.drawOrder)!==JSON.stringify(found[0].drawOrder))
   issues.push({shot_id:id,code:'REQUIRED_INTERACTION_NOT_VALIDATED',severity:'error',message:'Expected one validated interaction and actual actor paint'});
 }
 for(const [id,slots] of Object.entries(structural.selectionExpected??{})){
  const found=layouts.filter(l=>l.shot_id===id),s=found[0]?.selection;
  const norm=rows=>JSON.stringify([...rows].sort((a,b)=>a.slot.localeCompare(b.slot)));
  if(found.length!==1||s?.status!=='PASS'||!Array.isArray(s.selected)||!Array.isArray(s.painted)||s.selected.length!==slots.length||JSON.stringify(s.selected.map(x=>x.slot).sort())!==JSON.stringify([...slots].sort())||norm(s.selected)!==norm(s.painted)||s.issues?.length||JSON.stringify(s.drawOrder)!==JSON.stringify(found[0].drawOrder))
   issues.push({shot_id:id,code:'REQUIRED_SELECTION_NOT_PAINTED',severity:'error',message:'Selected assets must all be painted through native adapters'});
 }
 return issues;
}
export function createLayoutAudit(){
 const observations=new Map();
 return {
  record(frame,structural={}){
   const issues=layoutFrameIssues(structural),layouts=structural.layouts??[];
   if(!layouts.length&&!issues.length)return issues;
   if(!Number.isInteger(frame)||frame<0)throw new TypeError('Invalid layout frame index');
   let entry=observations.get(frame);if(!entry){entry=new Map();observations.set(frame,entry);}
   for(const l of layouts){
    const previous=entry.get(l.shot_id);
    const evidence={...l,issues:[...(previous?.issues??[]),...(l.issues??[])]};
    if(previous&&JSON.stringify(previous.drawOrder)!==JSON.stringify(l.drawOrder))evidence.issues.push({code:'NONDETERMINISTIC_ORDER',severity:'error',message:'Draw order changed when the same frame was rendered again'});
    if(previous&&JSON.stringify(previous.composition)!==JSON.stringify(l.composition))evidence.issues.push({code:'NONDETERMINISTIC_COMPOSITION',severity:'error',message:'Composition evidence changed when same frame was rendered again'});
    if(previous&&JSON.stringify(previous.interaction)!==JSON.stringify(l.interaction))evidence.issues.push({code:'NONDETERMINISTIC_INTERACTION',severity:'error',message:'Interaction evidence changed when same frame was rendered again'});
    if(previous&&JSON.stringify(previous.selection)!==JSON.stringify(l.selection))evidence.issues.push({code:'NONDETERMINISTIC_SELECTION',severity:'error',message:'Selected asset receipt changed when frame rendered again'});
    entry.set(l.shot_id,evidence);
   }
   for(const i of issues){const e=entry.get(i.shot_id)??{shot_id:i.shot_id,status:'FAIL',issues:[],itemCount:0,pairs:0};e.issues.push(i);entry.set(i.shot_id,e);}
   return issues;
  },
  report({shots=[],fps=24,scope='sampled',range=null}={}){
   const required=shots.filter(s=>s.layout?.version===1);
   if(!required.length)return null;
   const detail=required.map(s=>{
    const first=Math.max(Math.ceil(s.start*fps),range?.[0]??0),last=Math.min(Math.ceil(s.end*fps),range?.[1]??Infinity);
    const records=[...observations].sort((a,b)=>a[0]-b[0]).filter(([f,e])=>f>=first&&f<last&&e.has(s.id)).map(([frame,e])=>({frame,...e.get(s.id)}));
    const expected=Math.max(0,last-first),observed=records.length,errors=records.flatMap(r=>(r.issues??[]).map(i=>({...i,frame:r.frame})));
    const compositionRequired=s.composition?.version===1;
    const compositionRecords=records.filter(r=>r.composition?.status==='PASS');
    const compositionKeys=new Set(compositionRecords.map(r=>JSON.stringify([r.composition.plan,r.composition.choices,r.composition.viewport,r.composition.cameraHeight])));
    if(compositionRequired&&compositionKeys.size>1)errors.push({code:'COMPOSITION_CHANGED_DURING_SHOT',severity:'error'});
    const interactionRequired=s.interaction?.version===1,interactions=records.filter(r=>r.interaction?.status==='PASS'&&r.interaction.actorDraws===1);
    const phases={};for(const r of interactions)phases[r.interaction.phase]=(phases[r.interaction.phase]??0)+1;
    const selectionRequired=s.assetSelection?.version===1,selectedFrames=records.filter(r=>r.selection?.status==='PASS');
    const selectedKeys=new Set(selectedFrames.map(r=>JSON.stringify(r.selection.selected)));
    if(selectionRequired&&selectedKeys.size>1)errors.push({code:'SELECTION_CHANGED_DURING_SHOT',severity:'error'});
    const valid=records.filter(r=>r.status==='PASS'&&!r.issues?.length&&(!compositionRequired||r.composition?.status==='PASS')&&(!interactionRequired||(r.interaction?.status==='PASS'&&r.interaction.actorDraws===1))&&(!selectionRequired||r.selection?.status==='PASS')).length;
    const gaps=records.map(r=>r.minimumSamePlaneGap).filter(Number.isFinite);
    return {id:s.id,expected_frames:expected,observed_frames:observed,valid_frames:valid,...(compositionRequired?{composition_frames:compositionRecords.length,composition_plan_count:compositionKeys.size,composition_sha256:createHash('sha256').update(JSON.stringify(compositionRecords.map(r=>[r.frame,r.composition]))).digest('hex'),composition_choices:compositionRecords[0]?.composition.choices??[]}:{}),...(interactionRequired?{interaction_frames:interactions.length,interaction_phases:phases,interaction_grip_frames:interactions.filter(r=>r.interaction.gripError!==null).length,interaction_seat_frames:interactions.filter(r=>r.interaction.seatError!==null).length,interaction_mask_frames:interactions.filter(r=>r.interaction.masked).length,interaction_moving_frames:interactions.filter(r=>r.interaction.moving).length,interaction_max_grip_error:Math.max(0,...interactions.map(r=>r.interaction.gripError??0)),interaction_max_seat_error:Math.max(0,...interactions.map(r=>r.interaction.seatError??0)),interaction_sha256:createHash('sha256').update(JSON.stringify(interactions.map(r=>[r.frame,r.interaction]))).digest('hex'),interaction_receipts:interactions.map(r=>({frame:r.frame,...r.interaction}))}:{}),...(selectionRequired?{selection_frames:selectedFrames.length,selection_count:selectedKeys.size,selected_assets:selectedFrames[0]?.selection.selected??[],selection_sha256:createHash('sha256').update(JSON.stringify(selectedFrames.map(r=>[r.frame,r.selection]))).digest('hex')}:{}),issues:errors,checked_pairs:records.reduce((n,r)=>n+(r.pairs??0),0),minimum_same_plane_gap:gaps.length?Math.min(...gaps):null,approved_occlusions:records.reduce((n,r)=>n+(r.approvedOcclusions?.length??0),0),background_overlaps:records.reduce((n,r)=>n+(r.backgroundOverlaps??0),0),order_sha256:createHash('sha256').update(JSON.stringify(records.map(r=>[r.frame,r.drawOrder]))).digest('hex'),status:errors.length||valid!==observed?'FAIL':expected===0?'NOT_APPLICABLE':scope==='motion'&&observed!==expected?'INCOMPLETE':observed?'PASS':'NOT_TESTED'};
   });
   const active=detail.filter(s=>s.expected_frames>0);
   return {schema:'aitrends.layout-quality.v1',scope,range,status:active.some(s=>s.status==='FAIL')?'FAIL':active.some(s=>s.status==='INCOMPLETE')?'INCOMPLETE':active.length&&active.every(s=>s.status==='PASS')?'PASS':'NOT_TESTED',expected_frames:active.reduce((n,s)=>n+s.expected_frames,0),observed_frames:active.reduce((n,s)=>n+s.observed_frames,0),valid_frames:active.reduce((n,s)=>n+s.valid_frames,0),checked_pairs:active.reduce((n,s)=>n+s.checked_pairs,0),shots:detail,limitations:['Conservative registered bounds and declared supports, not pixel-level segmentation or 3D collisions.','Unregistered decorative passes are outside the layout contract.','Intentional background occlusion is allowed. Artistic staging still requires review.']};
  }
 };
}
export function writeLayoutQualityReport(build,out,report){
 if(!report)return;
 for(const dir of new Set([build,out])){fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'layout_quality.json'),JSON.stringify(report,null,2)+'\n');}
}
