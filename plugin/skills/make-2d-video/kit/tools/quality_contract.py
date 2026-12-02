"""M008: approval-bound frame reports and independent decoded audio checks."""
import argparse
import hashlib
import json
import math
import re
import subprocess
import tempfile
from pathlib import Path
from audio_sync_contract import strict_plan

def need(ok,msg):
    if not ok:raise ValueError('Unified QC: '+msg)

def digest(path):
    with open(path,'rb') as f:
        h=hashlib.sha256()
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
        return h.hexdigest()

def fingerprint(data):
    return hashlib.sha256(json.dumps(data,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()

def quality_enabled(plan):
    return bool(plan and any(s.get('acting') or s.get('typography') or s.get('audio_sync') or (s.get('camera') or {}).get('adaptive') for s in plan['shots']))

def load_plan(project):
    p=Path(project)/'story/production-plan.json'
    return json.loads(p.read_text(encoding='utf-8')) if p.is_file() else None

def verify_motion_quality(project,qc,plan,story,fps,shot_ids=None,run_id=None):
    if not quality_enabled(plan):return None
    need(qc.get('status') in ('REVIEW','PARTIALLY_TESTED') and not qc.get('error')
         and type(qc.get('planned_samples')) is int and qc['planned_samples']>0
         and qc.get('reviewed_samples')==qc['planned_samples'],'visual sampling incomplete')
    selected=[s for s in story['shots'] if shot_ids is None or s['id'] in shot_ids]
    need(bool(selected) and (shot_ids is None or {s['id'] for s in selected}==set(shot_ids)),'invalid shot selection')
    lo,hi=math.ceil(selected[0]['start']*fps),math.ceil(selected[-1]['end']*fps)
    by_id={s['id']:s for s in plan['shots']};q=qc.get('quality_contract',{})
    need(q.get('schema')=='aitrends.unified-quality.v1' and q.get('status')=='PASS'
         and q.get('plan_sha256')==digest(Path(project)/'story/production-plan.json')
         and q.get('fps')==fps and q.get('frame_range')==[lo,hi]
         and q.get('observed_frames')==hi-lo and q.get('artistic_review_required') is True,
         'missing, stale or incomplete unified frame evidence; reopen and regenerate affected review')
    if run_id is not None:need(q.get('run_id')==run_id,'frame evidence belongs to another render attempt')
    rows=q.get('shots')
    need(isinstance(rows,list) and [x.get('id') for x in rows]==[s['id'] for s in selected],'wrong shot coverage/order')
    typography_frames=0;audio_frames=0;cursor=lo
    for s,row in zip(selected,rows):
        p=by_id[s['id']];start,end=math.ceil(s['start']*fps),math.ceil(s['end']*fps);n=end-start
        need(start==cursor and row.get('start_frame')==start and row.get('end_frame')==end and row.get('observed_frames')==n,'missing frame interval '+s['id'])
        cursor=end
        cam=s.get('camera')
        required={'camera':isinstance(cam,dict) and cam.get('version')==2,'acting':p.get('acting',{}).get('version')==2,
                  'typography':bool(p.get('typography')),'audio':bool(p.get('audio_sync'))}
        need(row.get('required')==required and row.get('counts')=={k:n if v else 0 for k,v in required.items()},'required subsystem evidence missing '+s['id'])
        h=row.get('motion_sha256')
        need((isinstance(h,str) and re.fullmatch('[0-9a-f]{64}',h)) if required['acting'] else h is None,'missing/invalid motion digest')
        typography_frames+=n*required['typography'];audio_frames+=n*required['audio']
    need(cursor==hi,'frame interval gap')
    if typography_frames:
        t=qc.get('kinetic_typography',{})
        need(t.get('schema')=='aitrends.kinetic-typography.v1' and t.get('status')=='PASS'
             and t.get('planned_frames')==t.get('observed_frames')==typography_frames
             and t.get('caption_frames',-1)+t.get('silence_frames',-1)==typography_frames
             and type(t.get('frame_addressable_words')) is int and t['frame_addressable_words']>=0
             and t.get('observed_active_words')==t['frame_addressable_words'],'kinetic typography coverage mismatch')
    if audio_frames:
        from audio_sync_contract import report_events
        report_events(plan,[qc.get('audio_sync')],{s['id'] for s in selected})
    return q

def verify_approved_batches(project,plan,story,fps,paths,current=None):
    if not quality_enabled(plan):return
    rows=[]
    for path in paths:
        qc=json.loads(Path(path).read_text(encoding='utf-8'))
        ids=[r['id'] for r in qc.get('quality_contract',{}).get('shots',[])]
        q=verify_motion_quality(project,qc,plan,story,fps,set(ids))
        rows.extend(q['shots'])
    need([r['id'] for r in rows]==[s['id'] for s in story['shots']],'approved batch frame coverage/order mismatch')
    if current is not None:
        need([(r['id'],r['motion_sha256']) for r in rows]==[(r['id'],r['motion_sha256']) for r in current['shots']],
             'native motion changed since batch approval')

def decode(path,dest):
    with open(dest,'wb') as f:
        subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(path),'-map','0:a:0','-ac','2','-ar','48000','-f','f32le','-'],stdout=f,check=True)
    n=Path(dest).stat().st_size
    need(n>0 and n%8==0,'invalid decoded PCM')
    return n//8

def measure(path,target):
    r=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-i',str(path),'-map','0:a:0','-af',
        f'loudnorm=I={target}:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True,check=True)
    results=re.findall(r'\{\s*"input_i"[\s\S]*?\}',r.stderr)
    need(bool(results),'loudness measurement missing')
    m=json.loads(results[-1]);i,tp=float(m['input_i']),float(m['input_tp'])
    need(math.isfinite(i) and math.isfinite(tp) and abs(i-target)<=2 and tp<=-1,'decoded audio outside loudness/true-peak limits')
    return {'measured_lufs':i,'true_peak_dbtp':tp}

def verify_sound_files(plan,state,files,report,target):
    if not strict_plan(plan):return
    master=files['build/mix.wav'];stem=files['build/voice_full.wav']
    with tempfile.TemporaryDirectory() as d:
        a,b=Path(d)/'source.pcm',Path(d)/'stem.pcm'
        n=decode(state['voice']['path'],a);m=decode(stem,b)
        need(n==m==state['voice']['samples'] and digest(a)==digest(b),'decoded narration stem differs from original')
    measured=measure(master,target);r=report['audio_sync_master']
    need(all(abs(measured[k]-r[k])<=.05 for k in measured),'master measurement differs from report')
    events=r['events'];placement=r.get('placement',[]);cues=report.get('placed_cues',[])
    need(len(events)==len(placement)==len(cues),'event placement evidence incomplete')
    for e,p,c in zip(events,placement,cues):
        need(e['sample']==p.get('sample')==c.get('sample') and e['frame']==c.get('frame')
             and e['rule']==c.get('rule') and e['shot']==c.get('shot') and e['part']==c.get('part')
             and e['name']==c.get('name') and p.get('samples_written')==c.get('samples_written')
             and type(p.get('samples_written')) is int and 0<p['samples_written']<=p.get('asset_samples',0)
             and e['sample']+p['samples_written']<=state['mix_samples'],'event placement mismatch')
    return {**measured,'decoded_narration_equal':True,'events_checked':len(events)}

def verify_mux(video,master,target):
    """Compare decoded PCM at zero lag. Lossy AAC is not byte identical."""
    import numpy as np
    with tempfile.TemporaryDirectory() as d:
        a,b=Path(d)/'master.pcm',Path(d)/'mux.pcm'
        n,m=decode(master,a),decode(video,b)
        need(abs(n-m)<=1024,'mux sample coverage mismatch')
        min_corr=1.;max_error=0.;active=0
        with open(a,'rb') as x,open(b,'rb') as y:
            for at in range(0,max(n,m),48000):
                u=np.frombuffer(x.read(48000*8),dtype='<f4').astype(np.float64)
                v=np.frombuffer(y.read(48000*8),dtype='<f4').astype(np.float64)
                size=max(len(u),len(v));u=np.pad(u,(0,size-len(u)));v=np.pad(v,(0,size-len(v)))
                need(np.isfinite(u).all() and np.isfinite(v).all(),'non-finite mux audio')
                rms=float(np.sqrt(np.mean(u*u)));vrms=float(np.sqrt(np.mean(v*v)))
                if rms<10**(-55/20):
                    need(vrms<10**(-50/20),'unexpected sound in silent master window')
                    continue
                corr=float(np.dot(u,v)/(np.linalg.norm(u)*np.linalg.norm(v)+1e-30))
                err=float(np.sqrt(np.mean((u-v)**2))/rms)
                need(corr>=.95 and err<=.32,'mux differs from approved master at zero lag, second '+str(at//48000))
                min_corr=min(min_corr,corr);max_error=max(max_error,err);active+=1
        need(active>0,'no audible master windows')
    return {'schema':'aitrends.mux-quality.v1','status':'PASS','master_sha256':digest(master),'video_sha256':digest(video),
            'master_samples':n,'decoded_samples':m,'active_windows':active,
            'minimum_zero_lag_correlation':round(min_corr,6),'maximum_relative_rms_error':round(max_error,6),**measure(video,target),
            'artistic_review_required':True}

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--video',required=True);ap.add_argument('--master',required=True);ap.add_argument('--target',type=float,required=True)
    a=ap.parse_args()
    try:print(json.dumps(verify_mux(a.video,a.master,a.target),allow_nan=False))
    except Exception as e:raise SystemExit(str(e))
