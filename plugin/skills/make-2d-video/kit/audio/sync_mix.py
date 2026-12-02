"""M007: render approved frame events at exact 48 kHz sample positions.
Strict opt-in path: preserve full decoded voice; bounded master-bus peak control only if necessary.
"""
import json
import math
from pathlib import Path
import re
import subprocess
import os
import tempfile
import numpy as np
from scipy.io import wavfile
from dsp import SR,db,rms_db,as_stereo,secs
import soundbank as BANK
import sfx as SFX
import music as MUSIC
from production_safety import digest,audio_samples
from audio_sync_contract import MASTER,need,strict_plan,report_events,load_reports,bounded

def write_float(path,x):
    need(x.ndim==2 and x.shape[1]==2 and np.isfinite(x).all(),'invalid stereo data')
    wavfile.write(path,SR,x.astype(np.float32))

def level(x):
    return float(rms_db(x))

def gain_to(x,target):
    need(len(x)>0 and np.isfinite(x).all() and level(x)>-100,'silent or invalid asset')
    return x*db(target-level(x))

def spatial(x,pan):
    # Equal-power stereo balance; preserve authored stereo detail at center.
    y=as_stereo(x).copy()
    y[:,0]*=math.sqrt(2)*math.cos((pan+1)*math.pi/4)
    y[:,1]*=math.sqrt(2)*math.sin((pan+1)*math.pi/4)
    return y

def fades(x,seconds):
    n=min(secs(seconds),len(x)//2)
    if n:
        ramp=np.sin(np.linspace(0,math.pi/2,n))**2
        x[:n]*=ramp[:,None];x[-n:]*=ramp[::-1,None]
    return x

def loop_crossfade(x,n):
    x=as_stereo(x)
    need(len(x)>0 and n>0,'empty loop')
    if len(x)>=n:return x[:n].copy()
    k=min(secs(.10),len(x)//4)
    need(k>1,'asset too short to loop')
    step=len(x)-k;out=np.zeros((n,2),np.float32)
    ramp=np.sin(np.linspace(0,math.pi/2,k))**2
    for start in range(0,n,step):
        size=min(len(x),n-start);part=x[:size].copy()
        if start:part[:min(k,size)]*=ramp[:min(k,size),None]
        if start+size<n:part[-k:]*=ramp[::-1,None]
        out[start:start+size]+=part
    return out

def ducking(voice):
    """Voice-relative detection, soft attack/release, short anticipation."""
    hop=480;mono=np.mean(voice.astype(np.float64)**2,axis=1)
    rms=np.array([np.sqrt(np.mean(mono[i:i+hop])) for i in range(0,len(mono),hop)])
    levels=20*np.log10(rms+1e-12)
    active=levels>max(-60,float(np.max(levels))-30)
    need(np.any(active),'strict audio sync requires non-silent narration')
    reference=float(np.percentile(levels[active],65))
    target=np.clip((levels-(reference-24))/18,0,1)
    # 50 ms lookahead controls only beds, not narration.
    anticip=np.array([np.max(target[i:min(i+6,len(target))]) for i in range(len(target))])
    env=[];v=0.
    for x in anticip:
        a=math.exp(-.01/(.025 if x>v else .32));v=a*v+(1-a)*x;env.append(v)
    envelope=np.interp(np.arange(len(voice)),np.arange(len(env))*hop,env)
    return envelope,reference

def measure(path,target):
    cmd=['ffmpeg','-nostdin','-hide_banner','-i',str(path),'-af',
         f'loudnorm=I={target}:TP=-1.5:LRA=11:print_format=json','-f','null','-']
    r=subprocess.run(cmd,capture_output=True,text=True,check=True)
    matches=re.findall(r'\{\s*"input_i"[\s\S]*?\}',r.stderr)
    need(bool(matches),'loudness measurement missing')
    m=json.loads(matches[-1]);i,tp=float(m['input_i']),float(m['input_tp'])
    need(math.isfinite(i) and math.isfinite(tp),'non-finite loudness measurement')
    return i,tp

# The original narration and lossless stem are never passed through this
# processor in isolation. It operates on the completed stereo sum only.
PEAK_CEILING_DBTP=-1.7
MAX_REQUESTED_REDUCTION_DB=4.5
MAX_LOUDNESS_LOSS_DB=1.25

def master_linear(raw,out,mix,target):
    """Prefer uniform gain. If infeasible, use bounded oversampled peak relief.
    The quality gate is unchanged: +/-2 LU and <= -1 dBTP. A conservative
    -1.7 dBTP processing ceiling leaves margin for resampling/AAC. Never publish
    a failed candidate. A high-crest mix needing more relief remains blocked.
    """
    need(bounded(target,-24,-10),'unsupported mastering target')
    raw,out=Path(raw),Path(out)
    write_float(raw,mix)
    i,tp=measure(raw,target)
    gain=min(target-i,-1.5-tp)
    mode='linear';requested=0.;loss=0.
    with tempfile.TemporaryDirectory(prefix='.master-',dir=out.parent) as d:
        candidate=Path(d)/'candidate.wav'
        write_float(candidate,mix*db(gain))
        measured,peak=measure(candidate,target)
        print(f'Master linear: input {i:.2f} LUFS, {tp:.2f} dBTP; gain {gain:.2f} dB; output {measured:.2f} LUFS, {peak:.2f} dBTP',flush=True)
        if not (abs(measured-target)<=2 and peak<=-1.0):
            gain=min(target-i,PEAK_CEILING_DBTP-tp+MAX_REQUESTED_REDUCTION_DB)
            requested=max(0.,tp+gain-PEAK_CEILING_DBTP)
            need(i+gain>=target-2,'crest factor exceeds bounded master-bus peak relief; revise mix')
            # FFmpeg's latency compensation preserves the timeline. Disable
            # automatic makeup gain; no normalization or processing of the stem.
            chain=(f'volume={gain:.9f}dB,aresample=192000,'
                   f'alimiter=limit={db(PEAK_CEILING_DBTP):.12f}:attack=5:release=50:level=false:latency=true,aresample=48000')
            subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-xerror','-i',str(raw),
                            '-af',chain,'-c:a','pcm_f32le',str(candidate)],check=True)
            measured,peak=measure(candidate,target)
            loss=max(0.,i+gain-measured)
            mode='bounded-true-peak'
            print(f'Master peak relief: gain {gain:.2f} dB, requested reduction {requested:.2f} dB, loudness loss {loss:.2f} LU; output {measured:.2f} LUFS, {peak:.2f} dBTP',flush=True)
            need(requested<=MAX_REQUESTED_REDUCTION_DB+1e-8 and loss<=MAX_LOUDNESS_LOSS_DB,
                 'bounded master-bus dynamics limit exceeded; revise mix')
        need(abs(measured-target)<=2 and peak<=-1.0,
             f'cannot meet loudness/true peak: {measured:.2f} LUFS, {peak:.2f} dBTP; revise mix')
        need(audio_samples(candidate)==len(mix),'master processing changed sample coverage')
        os.replace(candidate,out)
    return {'target_lufs':target,'measured_lufs':measured,'true_peak_dbtp':peak,
            'linear_gain_db':gain,'mastering_mode':mode,'raw_lufs':i,'raw_true_peak_dbtp':tp,
            'requested_peak_reduction_db':requested,'mastering_loudness_loss_lu':loss}

def mix_sync(project,cfg,story,state,ctx,plan,voice,voice_stem,load_any,local_audio):
    p=Path(project);n=state['mix_samples'];fps=state['fps']
    events=report_events(plan,load_reports(ctx['approved_batch_qc']))
    scfg=cfg.get('sfx',{}) or {};mcfg=cfg.get('music',{}) or {}
    need(not story.get('sfx') and all(not s.get('sfx') and not s.get('amb') and not s.get('actions') for s in story['shots']),
         'strict audio events cannot mix with legacy sfx/amb/actions')
    need(scfg.get('enabled',True) or not (events or any(s['audio_sync'].get('ambience') for s in plan['shots'])),
         'approved sound effects/ambience disabled')
    source=load_any(state['voice']['path']);stem=load_any(voice_stem)
    need(np.array_equal(source,stem) and np.array_equal(source,voice[:len(source)]) and len(source)==state['voice']['samples'],
         'decoded voice stem differs from original')
    env,ref=ducking(voice);hits=np.zeros_like(voice);bed=np.zeros_like(voice);music=np.zeros_like(voice)
    placed=[];records=[]
    for i,e in enumerate(events):
        name=e['name']
        extra={}
        if 'asset_sha256' in e:
            x,trim=BANK.curated_sample(name)
            extra={k:e[k] for k in ('asset_sha256','contact_material')}
            extra['source_trim_samples']=trim
        elif re.search(r'\.(wav|mp3|ogg|flac|m4a)
        x=spatial(gain_to(x,ref+e['gain_db']),e['pan'])
        start=e['sample'];size=min(len(x),n-start)
        need(size>0,'event outside audio master')
        # Clip only effect tails at project end, smoothly. Never clip voice.
        y=x[:size].copy()
        if size<len(x):
            k=min(secs(.015),size);y[-k:]*=np.linspace(1,0,k)[:,None]
        hits[start:start+size]+=y
        placed.append({'name':name,'t':e['frame']/fps,'shot':e['shot'],'source':'observed-frame','gain_db':e['gain_db'],
                       'frame':e['frame'],'sample':start,'samples_written':size,'rule':e['rule'],'part':e['part'],**extra})
        records.append({'sample':start,'samples_written':size,'asset_samples':len(x),**extra})
    # Merge equal consecutive ambience specifications, then fade each world
    # bed at its boundaries. Loop joins overlap smoothly, not hard repeats.
    regions=[]
    for s in plan['shots']:
        a=s['audio_sync'].get('ambience')
        if not a:continue
        lo=round(math.ceil(s['start']*fps)/fps*SR);hi=min(n,round(math.ceil(s['end']*fps)/fps*SR))
        if regions and regions[-1][1]==lo and regions[-1][2]==a:regions[-1]=(regions[-1][0],hi,a)
        else:regions.append((lo,hi,a))
    for i,(lo,hi,a) in enumerate(regions):
        x=SFX.make(a['name'],dur=6,seed=i+301)
        x=spatial(gain_to(loop_crossfade(x,hi-lo),ref+a['gain_db']),a['pan'])
        bed[lo:hi]+=fades(x,a['fade'])
    if mcfg.get('enabled',True):
        if mcfg.get('file'):
            music=loop_crossfade(load_any(local_audio(project,mcfg['file'])),n)
        else:
            score=story.get('music') or MUSIC.default_plan(state['encoded_duration'])
            cursor=0.
            for section in score:
                need(abs(section['start']-cursor)<1e-6 and section['end']-section['start']>=.5
                     and section['mood'] in MUSIC.MOODS and bounded(section.get('intensity',.5),0,1),'invalid contiguous music sections')
                cursor=section['end']
            need(abs(cursor-state['duration'])<=1/fps+1e-6,'music coverage mismatch')
            music=MUSIC.render_score(score,state['encoded_duration'],mcfg.get('seed',1),mcfg.get('key'))[:n]
            music=np.pad(music,((0,n-len(music)),(0,0)))
        mg=mcfg.get('gainDb',-17)
        need(bounded(mg,-35,-10),'music gain outside dialogue-safe range')
        music=fades(gain_to(music,ref+mg),.35)
    # Voice amplitude is not ducked. More speech energy -> deeper bed duck.
    music_gain=db(-12*env);ambience_gain=db(-7*env);sfx_gain=db(-3*env)
    mixed=voice+music*music_gain[:,None]+bed*ambience_gain[:,None]+hits*sfx_gain[:,None]
    raw=p/'build/mix_raw.wav';out=p/'build/mix.wav'
    metrics=master_linear(raw,out,mixed,cfg.get('loudness',-14))
    need(audio_samples(out)==n and digest(state['voice']['path'])==state['voice']['sha256'],'master or voice coverage changed')
    # Explicit speech-band dominance metric: compare simultaneous voice and
    # aggregate accompaniment, rather than assume target gain equals intelligibility.
    active=np.mean(voice**2,axis=1)>db(ref-18)**2
    accompaniment=mixed-voice
    margin=level(voice[active])-level(accompaniment[active])
    need(margin>=6,'speech/accompaniment margin below 6 dB')
    report={'schema':MASTER,'status':'PASS','events':events,'placement':records,
            'samples':n,'voice_samples':len(source),'voice_sha256':state['voice']['sha256'],
            'stem_sha256':digest(voice_stem),'master_sha256':digest(out),
            'ambience_regions':len(regions),'music_enabled':bool(mcfg.get('enabled',True)),
            'duck_music_min_db':float(-12*np.max(env)),'duck_ambience_min_db':float(-7*np.max(env)),
            'speech_margin_db':margin,**metrics}
    print('Audio sync PASS: '+str(len(events))+' observed frame events; '+str(metrics))
    return placed,report
,name,re.I):x=load_any(local_audio(project,name))
        else:x=BANK.make(name,seed=i+1,mode=scfg.get('mode','hybrid'))
        x=spatial(gain_to(x,ref+e['gain_db']),e['pan'])
        start=e['sample'];size=min(len(x),n-start)
        need(size>0,'event outside audio master')
        # Clip only effect tails at project end, smoothly. Never clip voice.
        y=x[:size].copy()
        if size<len(x):
            k=min(secs(.015),size);y[-k:]*=np.linspace(1,0,k)[:,None]
        hits[start:start+size]+=y
        placed.append({'name':name,'t':e['frame']/fps,'shot':e['shot'],'source':'observed-frame','gain_db':e['gain_db'],
                       'frame':e['frame'],'sample':start,'samples_written':size,'rule':e['rule'],'part':e['part']})
        records.append({'sample':start,'samples_written':size,'asset_samples':len(x)})
    # Merge equal consecutive ambience specifications, then fade each world
    # bed at its boundaries. Loop joins overlap smoothly, not hard repeats.
    regions=[]
    for s in plan['shots']:
        a=s['audio_sync'].get('ambience')
        if not a:continue
        lo=round(math.ceil(s['start']*fps)/fps*SR);hi=min(n,round(math.ceil(s['end']*fps)/fps*SR))
        if regions and regions[-1][1]==lo and regions[-1][2]==a:regions[-1]=(regions[-1][0],hi,a)
        else:regions.append((lo,hi,a))
    for i,(lo,hi,a) in enumerate(regions):
        x=SFX.make(a['name'],dur=6,seed=i+301)
        x=spatial(gain_to(loop_crossfade(x,hi-lo),ref+a['gain_db']),a['pan'])
        bed[lo:hi]+=fades(x,a['fade'])
    if mcfg.get('enabled',True):
        if mcfg.get('file'):
            music=loop_crossfade(load_any(local_audio(project,mcfg['file'])),n)
        else:
            score=story.get('music') or MUSIC.default_plan(state['encoded_duration'])
            cursor=0.
            for section in score:
                need(abs(section['start']-cursor)<1e-6 and section['end']-section['start']>=.5
                     and section['mood'] in MUSIC.MOODS and bounded(section.get('intensity',.5),0,1),'invalid contiguous music sections')
                cursor=section['end']
            need(abs(cursor-state['duration'])<=1/fps+1e-6,'music coverage mismatch')
            music=MUSIC.render_score(score,state['encoded_duration'],mcfg.get('seed',1),mcfg.get('key'))[:n]
            music=np.pad(music,((0,n-len(music)),(0,0)))
        mg=mcfg.get('gainDb',-17)
        need(bounded(mg,-35,-10),'music gain outside dialogue-safe range')
        music=fades(gain_to(music,ref+mg),.35)
    # Voice amplitude is not ducked. More speech energy -> deeper bed duck.
    music_gain=db(-12*env);ambience_gain=db(-7*env);sfx_gain=db(-3*env)
    mixed=voice+music*music_gain[:,None]+bed*ambience_gain[:,None]+hits*sfx_gain[:,None]
    raw=p/'build/mix_raw.wav';out=p/'build/mix.wav'
    metrics=master_linear(raw,out,mixed,cfg.get('loudness',-14))
    need(audio_samples(out)==n and digest(state['voice']['path'])==state['voice']['sha256'],'master or voice coverage changed')
    # Explicit speech-band dominance metric: compare simultaneous voice and
    # aggregate accompaniment, rather than assume target gain equals intelligibility.
    active=np.mean(voice**2,axis=1)>db(ref-18)**2
    accompaniment=mixed-voice
    margin=level(voice[active])-level(accompaniment[active])
    need(margin>=6,'speech/accompaniment margin below 6 dB')
    report={'schema':MASTER,'status':'PASS','events':events,'placement':records,
            'samples':n,'voice_samples':len(source),'voice_sha256':state['voice']['sha256'],
            'stem_sha256':digest(voice_stem),'master_sha256':digest(out),
            'ambience_regions':len(regions),'music_enabled':bool(mcfg.get('enabled',True)),
            'duck_music_min_db':float(-12*np.max(env)),'duck_ambience_min_db':float(-7*np.max(env)),
            'speech_margin_db':margin,**metrics}
    print('Audio sync PASS: '+str(len(events))+' observed frame events; '+str(metrics))
    return placed,report
