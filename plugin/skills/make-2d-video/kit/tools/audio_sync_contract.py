"""M007 approved audio intent and evidence validation. Standard library only."""
import json
import math
import functools
from collections import Counter
from pathlib import Path

SCHEMA = 'aitrends.audio-visual-sync.v1'
MASTER = 'aitrends.audio-master.v1'

def need(ok, msg):
    if not ok:
        raise ValueError('Audio sync: '+msg)

def number(x):
    return type(x) in (int,float) and math.isfinite(x)

def bounded(x,a,b):
    return number(x) and a<=x<=b

def strict_plan(plan):
    return bool(plan and any('audio_sync' in s for s in plan['shots']))

@functools.lru_cache(maxsize=1)
def curated_catalog():
    path=Path(__file__).resolve().parents[1]/'audio/soundbank/curated-cc0.json'
    return json.loads(path.read_text(encoding='utf-8'))['clips']

def curated_asset(shot,rule):
    name=rule['name']
    if name.startswith(('cc0_','procedural:cc0_')):
        raise ValueError('Audio sync: curated asset requires sample:cc0_ prefix')
    if not name.startswith('sample:cc0_'):return None
    meta=curated_catalog().get(name.split(':',1)[1])
    need(meta is not None,'unknown curated asset '+name)
    need(rule['trigger'] in meta['triggers'],'curated asset incompatible with observed event '+name)
    if rule['trigger']=='caption-start':
        need(meta['material']=='ui','curated UI accent requires caption event')
    else:
        actions=shot['actions']
        need(0<=rule['index']<len(actions),'unknown curated action')
        need(actions[rule['index']].get('contact_material')==meta['material'],
             'curated asset requires explicitly matching contact material '+name)
    return {'asset_sha256':meta['sha256'],'contact_material':meta['material']}

def validate_audio_intent(plan):
    if not strict_plan(plan):return
    need(all('audio_sync' in s for s in plan['shots']),'all shots must opt in, including silent shots')
    for s in plan['shots']:
        a=s['audio_sync']; sid=s['id']
        need(s['route']['kind']=='native-director' and s.get('acting',{}).get('version')==2
             and 'adaptive' in s['camera'],sid+' requires native Acting V2 and adaptive camera')
        ids=set();pairs=set()
        for e in a['events']:
            k,i=e['trigger'],e['index']
            need(e['id'] not in ids and (k,i) not in pairs,sid+' duplicate event rule')
            ids.add(e['id']);pairs.add((k,i))
            need(bounded(e['gain_db'],-40,-6) and bounded(e['pan'],-1,1),sid+' invalid event gain/pan')
            if k=='cut':need(i==0,sid+' cut index must be zero')
            elif k=='caption-start':
                need('typography' in s and i<len(s['captions']),sid+' unknown kinetic caption')
            else:
                need(i<len(s['actions']),sid+' unknown action')
                action=s['actions'][i]['kind']
                allowed={'footfall':('walk','run'),'grip':('handle-prop',),'release':('handle-prop',),
                         'seat-contact':('sit',),'door-start':('open-door',)}
                need(k=='action-start' or action in allowed[k],sid+' event incompatible with action')
            curated_asset(s,e)
        if 'ambience' in a:
            m=a['ambience']
            need(bounded(m['gain_db'],-45,-12) and bounded(m['pan'],-1,1) and bounded(m['fade'],.02,1),
                 sid+' invalid ambience settings')

def report_events(plan, reports, shot_ids=None):
    """Only complete approved batch/preview frame observations can supply events."""
    if not strict_plan(plan):return []
    fps=plan['format']['fps']
    shots={s['id']:s for s in plan['shots'] if shot_ids is None or s['id'] in shot_ids}
    seen=set();events=[]
    for report in reports:
        need(report and report.get('schema')==SCHEMA and report.get('status')=='PASS'
             and report.get('fps')==fps and report.get('proposal_sha256')==plan['inputs']['proposal_sha256'],
             'missing, stale or incomplete frame evidence')
        rows=report.get('shots')
        need(isinstance(rows,list) and bool(rows),'no shot frame evidence')
        count=0
        for row in rows:
            sid=row['id'];need(sid in shots and sid not in seen,'duplicate/unassigned shot evidence '+sid);seen.add(sid)
            s=shots[sid];start=math.ceil(s['start']*fps);end=math.ceil(s['end']*fps)
            need(row.get('start_frame')==start and row.get('end_frame')==end
                 and row.get('observed_frames')==end-start,'incomplete frame coverage '+sid)
            count+=end-start
            rules={r['id']:r for r in s['audio_sync']['events']}
            hits=Counter();unique=set()
            for e in row['events']:
                r=rules.get(e['rule']);f=e['frame'];key=(e['rule'],f,e.get('part'))
                need(r is not None and type(f) is int and start<=f<end and key not in unique,'invalid event '+sid)
                unique.add(key);hits[r['id']]+=1
                need(e.get('trigger')==r['trigger'] and e.get('index')==r['index'],'event rule mismatch '+sid)
                if r['trigger']=='cut':need(f==start,'cut frame mismatch')
                elif r['trigger']=='caption-start':
                    c=s['captions'][r['index']]
                    need(f==math.ceil(c['start']*fps) and f/fps<c['end'],'caption start mismatch')
                else:
                    a=s['actions'][r['index']]
                    low=math.ceil((s['start']+a['start'])*fps)
                    high=math.ceil((s['start']+a['end'])*fps)
                    need(low<=f<=high,'action frame out of bounds')
                    if r['trigger']=='action-start':need(f==low,'action start mismatch')
                if r['trigger']=='footfall':need(e.get('part') in ('F','B'),'missing foot identity')
                else:need(e.get('part')=='','unexpected event part')
                events.append({'shot':sid,'rule':r['id'],'frame':f,'sample':round(f/fps*48000),
                               'trigger':r['trigger'],'index':r['index'],'part':e['part'],
                               'name':r['name'],'gain_db':r['gain_db'],'pan':r['pan'],**(curated_asset(s,r) or {})})
            for r in rules.values():
                need(hits[r['id']]>0 and (r['trigger']=='footfall' or hits[r['id']]==1),
                     'missing/duplicate observed event '+sid+'/'+r['id'])
        need(report.get('observed_frames')==count,'frame count mismatch')
    need(seen==set(shots),'approved batch coverage mismatch')
    return sorted(events,key=lambda e:(e['frame'],e['shot'],e['rule'],e['part']))

def load_reports(paths):
    return [json.loads(Path(p).read_text(encoding='utf-8')).get('audio_sync') for p in paths]

def validate_master(plan, ctx, report, state, files, digest, target=-14):
    if not strict_plan(plan):return
    m=report.get('audio_sync_master',{})
    need(m.get('schema')==MASTER and m.get('status')=='PASS','missing verified mastering report')
    expected=report_events(plan,load_reports(ctx['approved_batch_qc']))
    need(m.get('events')==expected and len(expected)==report['placed_count'] and not report['skipped_count'],
         'master events differ from approved batch evidence')
    # Bind the resolved asset, declared material and measured onset trim to
    # every imported-sample placement. Old reports retain their original shape.
    if any('asset_sha256' in e for e in expected):
        placements=m.get('placement',[]);cues=report.get('placed_cues',[])
        need(len(placements)==len(cues)==len(expected),'curated placement evidence incomplete')
        for event,placement,cue in zip(expected,placements,cues):
            if 'asset_sha256' not in event:continue
            need(all(placement.get(k)==cue.get(k)==event[k] for k in ('asset_sha256','contact_material')) and
                 placement.get('sample')==cue.get('sample')==event['sample'] and
                 type(placement.get('source_trim_samples')) is int and
                 0<=placement['source_trim_samples']<=12000 and
                 placement['source_trim_samples']==cue.get('source_trim_samples'),
                 'curated placement identity/onset mismatch')
    need(m.get('samples')==state['mix_samples'] and m.get('voice_samples')==state['voice']['samples']
         and m.get('voice_sha256')==state['voice']['sha256']
         and m.get('stem_sha256')==digest(files['build/voice_full.wav'])
         and m.get('master_sha256')==digest(files['build/mix.wav']),'master/narration integrity mismatch')
    need(bounded(target,-24,-10) and m.get('target_lufs')==target
         and bounded(m.get('measured_lufs'),target-2,target+2)
         and bounded(m.get('true_peak_dbtp'),-120,-1.0),'master outside loudness/peak limits')
    need(number(m.get('speech_margin_db')) and m['speech_margin_db']>=6,'speech/accompaniment margin below 6 dB')
    mode=m.get('mastering_mode')
    need(mode in ('linear','bounded-true-peak') and bounded(m.get('requested_peak_reduction_db'),0,4.50000001)
         and bounded(m.get('mastering_loudness_loss_lu'),0,1.25),'missing or excessive mastering dynamics evidence')
    if mode=='linear':
        need(m['requested_peak_reduction_db']==0 and m['mastering_loudness_loss_lu']==0,'invalid linear mastering evidence')
