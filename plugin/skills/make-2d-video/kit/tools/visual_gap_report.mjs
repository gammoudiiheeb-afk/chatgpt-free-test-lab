// Project-level inventory audit and post-render visual-gap report. Node-only.
// A note is a DEVELOPMENT REQUEST, not a claim that a visible shot was wrong.
import fs from 'node:fs';
import path from 'node:path';
import {LOCATION_IDS} from '../engine/location-library.js';
import {STYLES,BASE_MOODS} from '../engine/styles.js';
import {BLUEPRINT_KINDS} from '../engine/blueprint-kit.js';
import {ASSET_IDS} from '../engine/transport-assets.js';
import {EXPANDED_ASSET_IDS} from '../engine/expanded-assets.js';

export const BUILTIN_CATALOG = Object.freeze({
  location:LOCATION_IDS,
  asset:Object.freeze([...ASSET_IDS,...EXPANDED_ASSET_IDS]),
  style:Object.keys(STYLES),
  blueprint:BLUEPRINT_KINDS,
  'lighting-mood':Object.keys(BASE_MOODS),
  // These are the built-in drawFigure prop cases, not arbitrary scene objects.
  prop:['phone','ball','paper','cup','paddle','pointer','tablet','flashlight'],
});
const tidy=(x,n=200)=>String(x??'').trim().slice(0,n);
const note=(type,name,shot_id=null,fallback=null,reason=null,suggestion=null,source='storyboard')=>({
  type:tidy(type,40),name:tidy(name,160),fallback:tidy(fallback,160)||null,
  reason:tidy(reason,400)||null,suggestion:tidy(suggestion,400)||null,
  shot_ids:shot_id?[tidy(shot_id,100)]:[], first_time_seconds:null,last_time_seconds:null,
  sources:[source],occurrences:1,
});
export function auditVisualRequirements(cfg,story, shotStatus=[]) {
  const issues=[];
  if(cfg.style && !BUILTIN_CATALOG.style.includes(cfg.style)) {
    issues.push(note('style',cfg.style,null,'dusk','Color style not in catalog.','Add a new palette in engine/styles.js.'));
  }
  for(const entry of shotStatus) if(entry.ok===false)issues.push(note('shot',entry.id,entry.id,null,
    'Storyboard shot has no registered implementation.','Implement 2D draw() module for the shot.','renderer'));
  for(const shot of story.shots||[]){
    const sid=shot.id;
    const specified=shot.requiredVisuals??shot.visualRequirements??[];
    if(!Array.isArray(specified)) continue;
    for(const req of specified){
      if(!req||typeof req!=='object'||!tidy(req.name))continue;
      const type=tidy(req.type||req.kind||'other',40).toLowerCase();
      const name=tidy(req.name,160);
      const list=BUILTIN_CATALOG[type];
      // A scene-specific implementation is legitimate: this report covers reusable-library gaps.
      if(req.available===true || (req.implementedInScene===true && req.needsReusableAsset!==true))continue;
      if(req.available===false || (list && !list.includes(name)) || (!list && req.needsReusableAsset===true)){
        issues.push(note(type,name,sid,req.fallback||null,
          req.reason||'Reusable component not found in the built-in 2D library.',
          req.suggestion||'Create a reusable 2D component after reviewing this note.'));
      }
    }
  }
  return issues;
}
export function mergeVisualGaps(...groups){
  const map=new Map();
  for(const group of groups)for(const item of group??[]){
    if(!item||!tidy(item.name))continue;
    const k=[tidy(item.type).toLowerCase(),tidy(item.name).toLowerCase(),tidy(item.fallback).toLowerCase()].join('|');
    if(!map.has(k))map.set(k,{...item,shot_ids:[],sources:[],occurrences:0});
    const dst=map.get(k);
    for(const sid of item.shot_ids??[])if(sid&&!dst.shot_ids.includes(sid))dst.shot_ids.push(sid);
    for(const src of item.sources??[])if(src&&!dst.sources.includes(src))dst.sources.push(src);
    for(const k2 of ['first_time_seconds','last_time_seconds']){
      const value=typeof item[k2]==='number'&&Number.isFinite(item[k2])?item[k2]:null;
      if(value===null)continue;
      dst[k2]=dst[k2]===null||dst[k2]===undefined?value:(k2==='first_time_seconds'?Math.min(dst[k2],value):Math.max(dst[k2],value));
    }
    dst.occurrences+=(Number.isFinite(item.occurrences)?item.occurrences:1);
    if(!dst.reason&&item.reason)dst.reason=item.reason;
    if(!dst.suggestion&&item.suggestion)dst.suggestion=item.suggestion;
  }
  return [...map.values()].sort((a,b)=>b.shot_ids.length-a.shot_ids.length||a.type.localeCompare(b.type)||a.name.localeCompare(b.name));
}
function mdEscape(s){return String(s??'').replace(/\|/g,'\\|').replace(/\r?\n/g,' ');}
export function writeVisualGapReport(project,build,{mode='render',cfg,story,shotStatus=[],runtime=[]}={}){
  const gaps=mergeVisualGaps(auditVisualRequirements(cfg||{},story||{},shotStatus),runtime);
  const result={schema:'aitrends.visual-gaps.v1',project:path.basename(project),mode,
    generated_at:new Date().toISOString(),scope:'2D/2.5D reusable visual-library gaps',
    total_missing:gaps.length,found_by:['storyboard visual requirements','runtime fallback logger','missing registered shot'],
    caveat:'Only declared requirements and executed scene code are checked; arbitrary prompt text is not automatically understood.',
    gaps};
  fs.mkdirSync(build,{recursive:true});
  const json=path.join(build,'missing_visual_assets.json'),md=path.join(build,'missing_visual_assets.md');
  fs.writeFileSync(json,JSON.stringify(result,null,2)+'\n','utf8');
  const lines=[
    '# تقرير العناصر البصرية الناقصة — 2D / 2.5D',
    '',
    `المشروع: **${mdEscape(result.project)}** | العملية: **${mode}** | عدد النواقص المرصودة: **${gaps.length}**`,
    '',
    'هذا تقرير خارج الفيديو، لا يضيف ملاحظات فوق الصورة ولا يغيّر الـMP4.',
    'يكتشف العناصر المصرّح بها في الـStoryboard أو التي طلبها كود الرسم أثناء التنفيذ. لا يستطيع استنتاج كل مكوّن ناقص من وصف حرّ وحده.',
    '',
  ];
  if(!gaps.length)lines.push('**لم يُرصد نقص من خلال الفحوص المتاحة.** هذا لا يضمن أن جميع طلبات النص نُفّذت بصريًا.');
  else{
    lines.push('| العنصر المطلوب | النوع | اللقطات | البديل المستخدم | ما يلزم تطويره |','|---|---|---|---|---|');
    for(const x of gaps){lines.push(`| ${mdEscape(x.name)} | ${mdEscape(x.type)} | ${mdEscape(x.shot_ids.join(', ')||'عام')} | ${mdEscape(x.fallback||'لا يوجد')} | ${mdEscape(x.suggestion||x.reason||'يحتاج مراجعة')} |`);}
    lines.push('','**مراجعة الإصدار القادم:** رتّب العناصر حسب عدد اللقطات وكرّر تصميم العناصر الناقصة فقط بعد موافقة صاحب المشروع.');
  }
  fs.writeFileSync(md,lines.join('\n')+'\n','utf8');
  return {json,md,total:gaps.length,data:result};
}
