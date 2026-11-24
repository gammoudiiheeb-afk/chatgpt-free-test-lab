// 2D/2.5D visual-library gap log. Does not draw overlays or change scenes.
// A reusable asset request may be fulfilled by scene-specific code; in that case
// do not report it as unavailable. Use noteMissingVisual only for actual gaps.
const records = new Map();
let context = {shot_id:null, time_seconds:null};
const clean = (v, max=240) => String(v ?? '').trim().slice(0,max);
const number = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
export function setVisualShotContext(shot_id=null, time_seconds=null) {
  context={shot_id:clean(shot_id,100)||null,time_seconds:number(time_seconds)};
}
export function noteMissingVisual({type='other',name,fallback='',reason='',suggestion='',shot_id,time_seconds,source='runtime'}={}) {
  const requested=clean(name,160),kind=clean(type,40).toLowerCase()||'other';
  if(!requested) throw new TypeError('Missing visual asset note needs a non-empty name');
  const sid=clean(shot_id??context.shot_id,100)||null;
  const time=number(time_seconds??context.time_seconds);
  const key=[kind,requested.toLowerCase(),clean(fallback,160).toLowerCase()].join('|');
  if(!records.has(key)) records.set(key,{
    type:kind,name:requested,fallback:clean(fallback,160)||null,
    reason:clean(reason,400)||null,suggestion:clean(suggestion,400)||null,
    shot_ids:[],first_time_seconds:null,last_time_seconds:null,sources:[],occurrences:0,
  });
  const row=records.get(key);
  if(sid && !row.shot_ids.includes(sid)) row.shot_ids.push(sid);
  if(time!==null){row.first_time_seconds=row.first_time_seconds===null?time:Math.min(time,row.first_time_seconds);
    row.last_time_seconds=row.last_time_seconds===null?time:Math.max(time,row.last_time_seconds);}
  if(!row.sources.includes(source)) row.sources.push(source);
  row.occurrences+=1;
  return row;
}
export function getVisualGapNotes() {return [...records.values()].map(x=>({...x,shot_ids:[...x.shot_ids],sources:[...x.sources]}));}
export function resetVisualGapNotes() {records.clear();context={shot_id:null,time_seconds:null};}
