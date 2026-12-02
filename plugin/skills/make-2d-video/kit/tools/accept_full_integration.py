"""M009 native end-to-end integration fixture: two batches, animated captions,
curated SFX, approved master, full 1080p30 silent render and delivered MP4.
All approvals here are isolated automated TEST approvals, never user approval.
The fixture retains original M007 synthetic speech bytes; word intervals are estimated.
"""
import copy
import argparse
import math
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import wave
from production_manager import initialize,begin,submit,approve,write_production_plan,active,status,authorize
from production_safety import atomic_json,read_json,verify_camera_quality,digest,audio_samples,preflight,verify_media,verify_receipt
from quality_contract import verify_motion_quality,verify_approved_batches,verify_mux,decode
import numpy as np
from scipy.io import wavfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'audio'))
from sync_mix import measure
ROOT=Path(__file__).resolve().parents[1]
def run(*args):subprocess.run(args,cwd=ROOT,check=True,timeout=900)
def review(p):
    st=submit(p);approve(p,st['submission']['token'])
def fixture(p,aspect,dest):
    for d in ('input','story','timeline','scenes/batches/batch-001','scenes/batches/batch-002'):
        (p/d).mkdir(parents=True,exist_ok=True)
    fps=30
    lines=['The technician runs, walks, sits and stands.','The technician checks a bag and lifts a cup.']
    speech_frames=[]
    # Generate a deterministic fixture voice, then freeze its bytes. Speech is
    # synthesized locally by eSpeak; timestamps below are illustrative.
    with tempfile.TemporaryDirectory() as temp:
        temp=Path(temp); voice=np.zeros(48000*11,np.float32)
        for offset,limit,line in [(0,5,'The technician runs, walks, sits and stands.'),(5,6,'The technician checks a bag and lifts a cup.')]:
            run('espeak-ng','-s','165','-w',str(temp/'voice.wav'),line)
            run('ffmpeg','-y','-v','error','-i',str(temp/'voice.wav'),'-ac','1','-ar','48000','-c:a','pcm_f32le',str(temp/'48.wav'))
            rate,x=wavfile.read(temp/'48.wav')
            assert rate==48000 and len(x)<48000*limit
            voice[offset*48000:offset*48000+len(x)]=x*.55
            speech_frames.append(math.floor(len(x)/48000*fps))
        wavfile.write(p/'input/voice.wav',48000,voice)
    original=digest(p/'input/voice.wav')
    cfg={'title':'IntegrationFixture','aspect':aspect,'resolution':'1080p','fps':fps,'voiceover':'input/voice.wav',
         'language':'en','style':'dusk','captions':True,'bars':'none','fadeIn':0,'fadeOut':0,'music':{'enabled':True,'gainDb':-20},'sfx':{'enabled':True}}
    atomic_json(p/'config.json',cfg)
    story={'duration':11,'shots':[{'id':'s1','start':0,'end':5,'line':lines[0],'set':'repair-bay','scene':lines[0],'camera':{'version':2}},
                               {'id':'s2','start':5,'end':11,'line':lines[1],'set':'repair-bay','scene':lines[1],'camera':{'version':2}}]}
    atomic_json(p/'story/shots.json',story)
    (p/'story/bible.md').write_text('# Synthetic repair bay motion and contact fixture',encoding='utf-8')
    # Exact spoken text, but not claimed ASR/phoneme alignment. Estimate
    # word intervals inside each measured synthesized phrase, and label them.
    words=[];caption_refs=[]
    for i,line in enumerate(lines):
        tokens=line.split();weights=[max(2,len(w.strip(',.?!'))) for w in tokens]
        total=sum(weights);at=0;indices=[]
        for j,w in enumerate(tokens):
            a=round(speech_frames[i]*at/total)
            at+=weights[j];b=round(speech_frames[i]*at/total)
            assert b-a>=2
            indices.append(len(words))
            words.append({'word':w,'start':5*i+(a+.1)/fps,'end':5*i+(b-.1)/fps,'timing':'estimated'})
        caption_refs.append([indices[j:j+4] for j in range(0,len(indices),4)])
    atomic_json(p/'timeline/words.json',{'words':words})
    sequences=[
        [{'type':'run','to':570,'end':1.5},{'type':'walk','to':740,'end':3.0},{'type':'sit','target':'bench','end':3.8},
         {'type':'hold','end':4.15},{'type':'stand','end':5}],
        [{'type':'walk','to':990,'end':2.0},{'type':'handle-prop','target':'tool-bag','hand':'F','lift':[1027,501],'end':4.0},
         {'type':'handle-prop','target':'cup','hand':'B','lift':[1049,503],'end':6.0}]]
    cast=[{'id':'hero','role':'technician','appearance':'blue hoodie','acting':'Natural gait and purposeful contacts'}]
    sets=[{'id':'repair-bay','description':'Invented remote repair bay','lighting':'dusk','depth':'layered','props':[
        {'id':'bench','kind':'seat','description':'Supported bench'},
        {'id':'tool-bag','kind':'bag','description':'Bag with visible handle'},
        {'id':'cup','kind':'vessel','description':'Cup with grip'}]}]
    shots=[]
    for i,line in enumerate(lines):
        a=[];start=0
        for beat in sequences[i]:
            item={'actor':'hero','kind':beat['type'],'start':start,'end':beat['end'],'direction':beat['type']}
            for k in ('target','hand'):
                if k in beat:item[k]=beat[k]
            a.append(item);start=beat['end']
        shots.append({'id':f's{i+1}','purpose':line,'visual':line,'set':'repair-bay','cast':['hero'],
            'camera':{'framing':'medium','angle':'eye-level','motion':'follow','target':'hero','composition':'Show action and contacts',
                'adaptive':{'mode':'follow','lens':'medium','secondary_targets':['bench'] if i==0 else ['tool-bag','cup'],
                    'anchor':{'x':.5,'y':.62 if aspect=='9:16' else .39},'facing':0,'look_room':0,'join':'cut'}},
            'acting':{'version':2,'initial_pose':'standing'},
            'route':{'kind':'native-director','reason':'Native Acting V2 locomotion and prop contacts'},
            'actions':a,'typography':{'version':1,'direction':'auto','active_color':'#5DE3FF','max_lines':2},
            'captions':[{'words':refs,'emphasis':[refs[-1]],'color':'#FFD447' if i==0 else '#63F5A9','entrance':'right-to-left' if j==0 else 'pop','word_colors':[{'word':refs[-1],'color':'#FFB94D'}]} for j,refs in enumerate(caption_refs[i])],'vfx':[],'sound':[],'continuity':'Same set, root, color and standing pose at cut','transition':'cut',
            'quality':['No plant drift or stretched limbs','Contact and prop placement']})
    def event(id,trigger,index,name,gain,pan):
        return dict(id=id,trigger=trigger,index=index,name=name,gain_db=gain,pan=pan)
    shots[0]['audio_sync']={'version':1,'events':[
        event('run-steps','footfall',0,'footstep_tile',-16,-.2),
        event('walk-steps','footfall',1,'footstep_tile',-19,-.1),
        event('seat','seat-contact',2,'chair_sit',-15,.1),
        event('explicit-caption-accent','caption-start',0,'sample:cc0_ui_click',-26,0)],
        'ambience':{'name':'roomtone','gain_db':-27,'pan':-.35,'fade':.25}}
    shots[1]['audio_sync']={'version':1,'events':[
        event('steps','footfall',0,'footstep_tile',-19,.1),
        event('bag-grip','grip',1,'cloth_rustle',-16,.25),
        event('bag-release','release',1,'cloth_rustle',-20,.25),
        event('cup-grip','grip',2,'cup_pickup',-14,.4),
        event('cup-release','release',2,'cup_place',-14,.4)],
        'ambience':{'name':'hum','gain_db':-29,'pan':.35,'fade':.25}}
    # New review only: existing original M007 fixture and approvals are untouched.
    for index,material in [(0,'concrete'),(1,'concrete')]:
        shots[0]['actions'][index]['contact_material']=material
        shots[0]['audio_sync']['events'][index]['name']='sample:cc0_step_concrete'
    shots[0]['actions'][2]['contact_material']='metal'
    shots[0]['audio_sync']['events'][2]['name']='sample:cc0_impact_metal'
    shots[1]['actions'][0]['contact_material']='wood'
    shots[1]['audio_sync']['events'][0]['name']='sample:cc0_step_wood'
    # Change only the new fixture's set, to show a separate wooden-floor room.
    sets.append(dict(copy.deepcopy(sets[0]),id='wood-room',description='Wooden-floor workshop'))
    shots[1]['set']='wood-room';story['shots'][1]['set']='wood-room'
    # A separate silent contact shot uses actual native door movement. The
    # original 11-second narration bytes remain identical; no synthetic words
    # or guessed sound are added in the extra two seconds.
    story['duration']=13
    story['shots'].append({'id':'s3','start':11,'end':13,'line':'Silent door opening.','set':'exit-room','scene':'Visible door contact','camera':{'version':2}})
    sets.append({'id':'exit-room','description':'Quiet exit','lighting':'dusk','depth':'layered','props':[{'id':'exit-door','kind':'door','description':'Hinged door; unspecified surface'}]})
    door=copy.deepcopy(shots[0]);door.update(id='s3',purpose='Silent door opening',visual='Actual door movement',set='exit-room',continuity='Hard cut to exit')
    door['camera']['adaptive']['secondary_targets']=['exit-door']
    door['captions']=[]
    door['actions']=[{'actor':'hero','kind':'open-door','start':0,'end':2,'direction':'Open door naturally','target':'exit-door','contact_material':'unspecified'}]
    door['audio_sync']={'version':1,'events':[event('door-movement','door-start',0,'sample:cc0_door_open',-18,.25)]}
    shots.append(door)
    story['music']=[{'start':0,'end':5,'mood':'tension','intensity':.3},{'start':5,'end':13,'mood':'calm','intensity':.3}]
    atomic_json(p/'story/shots.json',story)
    proposal={'schema':1,'narrative':{'logline':'Repair task','tone':'calm','audience':'test','visual_strategy':'Follow actor and interaction','pacing':'Run, walk, sit, stand, handle props'},'cast':cast,'sets':sets,'shots':shots}
    actor={'x':350,'scale':1,'facing':1,'depth':700,'ink':'#f4eadc','top':'#287a9c','legs':'#d4d9d8'}
    raw={'schema':1,'sets':{'repair-bay':{'world':{'x':-900,'y':-900,'w':3200,'h':2300},'floor':700,
        'light':{'sky':'#203644','horizon':'#cdaa7c','glow':'#ffda9a','wall':'#47616a','floor':'#3b3642','floorDark':'#202937'},
        'materials':{'metal':{'body':'#427e8f','edge':'#c0e4d8','shade':'#23394a'},'cloth':{'body':'#b48b52','edge':'#f2d4a0','shade':'#73543c'}},
        'objects':[{'id':'bench','kind':'seat','material':'metal','x':650,'y':556,'w':100,'h':144,'depth':650},
                   {'id':'table','kind':'surface','material':'metal','x':1000,'y':565,'w':165,'h':135,'depth':665},
                   {'id':'tool-bag','kind':'bag','material':'cloth','x':1010,'y':515,'w':30,'h':50,'depth':666},
                   {'id':'cup','kind':'vessel','material':'cloth','x':1047,'y':545,'w':21,'h':20,'depth':666},
                   {'id':'view','kind':'window','material':'metal','x':460,'y':220,'w':380,'h':220,'layer':0}]}},
        'shots':[{'id':'s1','set':'repair-bay','start':0,'end':5,'actor':actor,'beats':sequences[0]},
                 {'id':'s2','set':'repair-bay','start':5,'end':11,'actor':dict(actor,x=740),'beats':sequences[1]}]}
    raw['sets']['wood-room']=copy.deepcopy(raw['sets']['repair-bay'])
    raw['sets']['wood-room']['light'].update(floor='#765137',floorDark='#4c3325')
    raw['shots'][1]['set']='wood-room'
    raw['sets']['exit-room']=copy.deepcopy(raw['sets']['repair-bay'])
    raw['sets']['exit-room']['objects']=[{'id':'exit-door','kind':'door','material':'metal','x':733,'y':350,'w':80,'h':350,'depth':640}]
    raw['shots'].append({'id':'s3','set':'exit-room','start':11,'end':13,'actor':dict(actor,x=740),'beats':[{'type':'open-door','target':'exit-door','end':2}]})
    initialize(p,2);begin(p);review(p);begin(p)
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/'proposal.json';atomic_json(file,proposal);write_production_plan(p,file)
    review(p)
    # Shared complete director data with isolated batch registration. The
    # scene loader deliberately ignores underscore-prefixed helper modules.
    shared=p/'scenes/_director.js'
    shared.write_text("import {compileDirector} from '/engine/unified-director.js';\n"+
        "const raw="+json.dumps(raw)+";\nconst productionPlan="+json.dumps(read_json(p/'story/production-plan.json'))+";\n"+
        "export const director=compileDirector(raw,{productionPlan});\n",encoding='utf-8')
    for n,ids in [(1,['s1','s2']),(2,['s3'])]:
        (p/f'scenes/batches/batch-{n:03}/scene.js').write_text(
            "import {installDirector} from '/engine/unified-director.js';\n"+
            "import {director} from '../../_director.js';\n"+
            "installDirector(director,{shotIds:"+json.dumps(ids)+"});\n",encoding='utf-8')
    # Explicitly exercise the state machine: final is forbidden before approvals.
    begin(p)
    try:
        authorize(p,'final')
    except ValueError as e:
        assert 'Production blocked' in str(e),str(e)
    else:raise AssertionError('Premature final render was authorized')
    run('node',str(ROOT/'render.mjs'),'--project',str(p),'--stills','0.8,3.6,4.6,7.9,9.9,12.0','--scale','0.5')
    review(p)
    plan=read_json(p/'story/production-plan.json')
    assert plan['format']['fps']==30
    assert all(w['timing']=='estimated' for w in plan['words'])
    assert any(w['code']=='TIMING_UNCERTAIN' for w in plan['warnings'])
    batch_rows=[];batch_reports=[]
    for n,ids,frames in [(1,{'s1','s2'},330),(2,{'s3'},60)]:
        begin(p)
        assert active(status(p))['id']==f'batch-{n:03}'
        run('node',str(ROOT/'render.mjs'),'--project',str(p),'--batch-preview','--workers','1','--preset','fast')
        qc=read_json(p/'build/visual_quality.json')
        verify_camera_quality(qc,story,fps,ids)
        q=verify_motion_quality(p,qc,plan,story,fps,ids)
        assert q['status']=='PASS' and q['observed_frames']==frames
        assert qc['audio_sync']['status']=='PASS'
        assert qc['kinetic_typography']['status']=='PASS'
        batch_rows.extend(q['shots']);batch_reports.append(qc)
        shutil.copyfile(p/'build/batch_preview.mp4',dest/f'batch-{n:03}.mp4')
        atomic_json(dest/f'batch-{n:03}-qc.json',qc)
        review(p)
    assert len(batch_rows)==3
    begin(p)
    soundctx=authorize(p,'sound')
    run(sys.executable,str(ROOT/'audio/mix.py'),'--project',str(p),'--audio-only')
    report=read_json(p/'out/audio_timing_qc.json');master=report['audio_sync_master']
    assert master['status']=='PASS' and master['voice_sha256']==original
    assert master['samples']==624000 and master['voice_samples']==528000
    assert master['speech_margin_db']>=6 and master['duck_music_min_db']<-6
    assert abs(master['measured_lufs']+14)<=2 and master['true_peak_dbtp']<=-1
    assert master['requested_peak_reduction_db']<=4.50000001 and master['mastering_loudness_loss_lu']<=1.25
    assert master['ambience_regions']==2 and not report['skipped_count']
    events=master['events'];curated=[e for e in events if 'asset_sha256' in e]
    assert {e['name'] for e in curated}=={'sample:cc0_step_concrete','sample:cc0_step_wood','sample:cc0_impact_metal','sample:cc0_door_open','sample:cc0_ui_click'}
    assert sum(e['trigger']=='door-start' for e in curated)==1
    assert sum(e['trigger']=='caption-start' for e in curated)==1
    assert all(e['sample']==round(e['frame']/fps*48000) for e in events)
    assert digest(p/'input/voice.wav')==original
    review(p);begin(p)
    ctx=authorize(p,'preview')
    master_path=Path(ctx['approved_audio'])
    voice_path=Path(ctx['approved_sound_files']['build/voice_full.wav'])
    master_hash=digest(master_path);voice_hash=digest(voice_path)
    # Confirm each review is stored and hash-bound, not a mutable build output.
    approved_hashes={str(x):digest(x) for x in [*ctx['approved_batch_qc'],*ctx['approved_sound_files'].values()]}
    run('node',str(ROOT/'render.mjs'),'--project',str(p),'--review-preview','--workers','2','--preset','fast')
    preview=read_json(p/'build/visual_quality.json')
    assert preview['quality_contract']['shots']==batch_rows
    assert preview['mux_quality']['status']=='PASS'
    assert preview['kinetic_typography']['observed_active_words']==len(words)
    verify_approved_batches(p,plan,story,fps,ctx['approved_batch_qc'],preview['quality_contract'])
    shutil.copyfile(p/'build/review_preview.mp4',dest/'review-preview.mp4')
    atomic_json(dest/'preview-qc.json',preview)
    st=submit(p);assert st['status']=='AWAITING_APPROVAL'
    try:
        authorize(p,'final')
    except ValueError as e:
        assert 'Production blocked' in str(e),str(e)
    else:raise AssertionError('Final render bypassed preview approval')
    approve(p,st['submission']['token']);begin(p)
    finalctx=authorize(p,'final')
    assert finalctx['approved_audio']==ctx['approved_audio']
    assert finalctx['approved_batch_qc']==soundctx['approved_batch_qc']
    run('node',str(ROOT/'render.mjs'),'--project',str(p),'--workers','2','--preset','fast')
    state=preflight(p);silent=p/'build/video_silent.mp4';qpath=p/'build/visual_quality.json'
    qc=read_json(qpath)
    assert state['frames']==390 and state['fps']==30 and state['mix_samples']==624000
    assert (state['width'],state['height'])==((1080,1920) if aspect=='9:16' else (1920,1080))
    assert qc['quality_contract']['shots']==batch_rows
    assert qc['quality_contract']['plan_sha256']==preview['quality_contract']['plan_sha256']
    assert qc['audio_sync']==preview['audio_sync']
    assert qc['kinetic_typography']['status']=='PASS' and qc['kinetic_typography']['observed_active_words']==len(words)
    verify_camera_quality(qc,story,fps)
    verify_approved_batches(p,plan,story,fps,finalctx['approved_batch_qc'],qc['quality_contract'])
    receipt=verify_receipt(p,silent,state)
    # Tamper only a mutable build copy inside the isolated fixture. The
    # approved reviews remain untouched and the exact bytes are restored.
    original_qc=qpath.read_bytes()
    try:
        altered=copy.deepcopy(qc);altered['quality_contract']['shots'][0]['motion_sha256']='0'*64
        atomic_json(qpath,altered)
        try:verify_receipt(p,silent,state)
        except ValueError as e:assert 'altered unified QC receipt' in str(e),str(e)
        else:raise AssertionError('Tampered final motion report was accepted')
    finally:qpath.write_bytes(original_qc)
    assert verify_receipt(p,silent,state)==receipt
    run(sys.executable,str(ROOT/'audio/mix.py'),'--project',str(p))
    final=p/'out/IntegrationFixture.mp4'
    media=verify_media(final,state,audio=True)
    gate=read_json(p/'out/delivery_safety.json')
    assert gate['status']=='PASS' and gate['media']['sha256']==media['sha256']
    assert gate['approved_audio_sha256']==master_hash and gate['voice_stem_sha256']==voice_hash
    mux=verify_mux(final,master_path,-14)
    assert mux==gate['mux_quality'],(mux,gate['mux_quality'])
    assert digest(p/'input/voice.wav')==original
    with tempfile.TemporaryDirectory() as tmp:
        a,b=Path(tmp)/'source.pcm',Path(tmp)/'stem.pcm'
        assert decode(p/'input/voice.wav',a)==decode(voice_path,b)==528000
        assert digest(a)==digest(b)
        voice_pcm_sha=digest(a)
    assert all(digest(k)==v for k,v in approved_hashes.items())
    st=status(p)
    assert all(x['status']=='APPROVED' for x in st['stages'][:-1])
    assert st['stages'][-1]['status']=='DELIVERED' and st['stages'][-1]['delivery']['sha256']==media['sha256']
    assert active(st) is None
    for path,name in [(final,'final.mp4'),(master_path,'approved-master.wav'),(voice_path,'approved-voice.wav'),
                      (p/'input/voice.wav','source.wav'),(p/'build/render_receipt.json','render-receipt.json'),
                      (p/'out/render_safety.json','render-safety.json'),(p/'out/delivery_safety.json','delivery-safety.json'),
                      (p/'out/audio_timing_qc.json','audio-timing-qc.json'),(qpath,'final-qc.json'),
                      (p/'story/production-plan.json','production-plan.json'),(p/'story/shots.json','storyboard.json')]:
        shutil.copyfile(path,dest/name)
    for label,t in [('run',.8),('sit',3.7),('stand',4.6),('bag',7.9),('cup',9.9),('door',12.0)]:
        run('ffmpeg','-nostdin','-y','-v','error','-ss',str(t),'-i',str(final),'-frames:v','1',str(dest/(label+'.png')))
    result={'schema':'aitrends.m009.integration.v1','status':'PASS','test_approvals_only':True,
            'artistic_review_required':True,'aspect':aspect,'width':state['width'],'height':state['height'],
            'fps':fps,'duration':state['encoded_duration'],'frames':state['frames'],'batches':2,
            'stages':[{'id':x['id'],'status':x['status']} for x in st['stages']],
            'motion_fingerprints':[{k:r[k] for k in ('id','motion_sha256')} for r in batch_rows],
            'source_sha256':original,'decoded_voice_pcm_sha256':voice_pcm_sha,'voice_samples':528000,
            'approved_master_sha256':master_hash,'approved_voice_sha256':voice_hash,
            'event_count':len(events),'curated_event_count':len(curated),'caption_words':len(words),
            'caption_timing_provenance':'estimated','mux':mux,'final_sha256':media['sha256'],
            'negative_checks':{'premature_final':'BLOCKED','unapproved_preview':'BLOCKED','altered_motion_receipt':'BLOCKED'},
            'approved_review_hashes_unchanged':True}
    atomic_json(dest/'integration-result.json',result)
    print('PASS M009',aspect,state['width'],state['height'],fps,'FPS',state['frames'],'frames, 2 batches, DELIVERED',flush=True)
    print(json.dumps(result,ensure_ascii=False),flush=True)

def main():
    ap=argparse.ArgumentParser();ap.add_argument('destination');ap.add_argument('--aspect',choices=['16:9','9:16'],required=True)
    a=ap.parse_args();dest=Path(a.destination).resolve();dest.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='m009-full-integration-') as tmp:
        fixture(Path(tmp)/'project',a.aspect,dest)

if __name__=='__main__':main()
