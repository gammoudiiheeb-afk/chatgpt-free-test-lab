"""M007 new independent curated SFX fixture; source narration identical to original fixture."""
import copy
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import wave
from production_manager import initialize,begin,submit,approve,write_production_plan,active,status
from production_safety import atomic_json,read_json,verify_camera_quality,digest,audio_samples
import numpy as np
from scipy.io import wavfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'audio'))
from sync_mix import measure
ROOT=Path(__file__).resolve().parents[1]
def run(*args):subprocess.run(args,cwd=ROOT,check=True,timeout=240)
def review(p):
    st=submit(p);approve(p,st['submission']['token'])
def fixture(p,aspect):
    for d in ('input','story','timeline','scenes/batches/batch-001'):
        (p/d).mkdir(parents=True,exist_ok=True)
    durations=[5,6]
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
        wavfile.write(p/'input/voice.wav',48000,voice)
    original=digest(p/'input/voice.wav')
    cfg={'title':'AudioSyncFixture','aspect':aspect,'resolution':'720p','fps':12,'voiceover':'input/voice.wav',
         'language':'en','style':'dusk','captions':False,'fadeIn':0,'fadeOut':0,'music':{'enabled':True,'gainDb':-20},'sfx':{'enabled':True}}
    atomic_json(p/'config.json',cfg)
    lines=['The technician runs then walks to the bench sits and stands.','The technician walks to the table checks a bag and lifts a cup.']
    story={'duration':11,'shots':[{'id':'s1','start':0,'end':5,'line':lines[0],'set':'repair-bay','scene':lines[0],'camera':{'version':2}},
                               {'id':'s2','start':5,'end':11,'line':lines[1],'set':'repair-bay','scene':lines[1],'camera':{'version':2}}]}
    atomic_json(p/'story/shots.json',story)
    (p/'story/bible.md').write_text('# Synthetic repair bay motion and contact fixture',encoding='utf-8')
    words=[]
    for i,line in enumerate(lines):
        for j,w in enumerate(line.split()):words.append({'word':w,'start':5*i+j*.25,'end':5*i+j*.25+.18,'timing':'provided'})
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
                'adaptive':{'mode':'follow','lens':'medium','secondary_targets':[] if i==0 else ['tool-bag','cup'],
                    'anchor':{'x':.5,'y':.5},'facing':0,'look_room':0,'join':'cut'}},
            'acting':{'version':2,'initial_pose':'standing'},
            'route':{'kind':'native-director','reason':'Native Acting V2 locomotion and prop contacts'},
            'actions':a,'captions':[],'vfx':[],'sound':[],'continuity':'Same set, root, color and standing pose at cut','transition':'cut',
            'quality':['No plant drift or stretched limbs','Contact and prop placement']})
    def event(id,trigger,index,name,gain,pan):
        return dict(id=id,trigger=trigger,index=index,name=name,gain_db=gain,pan=pan)
    shots[0]['audio_sync']={'version':1,'events':[
        event('run-steps','footfall',0,'footstep_tile',-16,-.2),
        event('walk-steps','footfall',1,'footstep_tile',-19,-.1),
        event('seat','seat-contact',2,'chair_sit',-15,.1)],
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
    initialize(p,3);begin(p);review(p);begin(p)
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/'proposal.json';atomic_json(file,proposal);write_production_plan(p,file)
    review(p)
    scene=p/'scenes/batches/batch-001/scene.js'
    scene.write_text("import {compileDirector,installDirector} from '/engine/unified-director.js';\n"+
        "const raw="+json.dumps(raw)+";\nconst productionPlan="+json.dumps(read_json(p/'story/production-plan.json'))+";\n"+
        "installDirector(compileDirector(raw,{productionPlan}));\n",encoding='utf-8')
    begin(p);run('node',str(ROOT/'render.mjs'),'--project',str(p),'--stills','0.8,3.6,4.6,7.9,9.9,12.0','--scale','0.5')
    review(p);begin(p)
    run('node',str(ROOT/'render.mjs'),'--project',str(p),'--batch-preview','--workers','1','--preset','ultrafast')
    qc=read_json(p/'build/visual_quality.json')
    verify_camera_quality(qc,story,12,{'s1','s2','s3'})
    assert qc['camera']['observed_frames']==156,qc['camera']
    assert qc['camera']['status']=='PASS',qc['camera']
    st=submit(p);assert st['status']=='AWAITING_APPROVAL'
    assert active(status(p))['id']=='batch-001'
    assert qc['audio_sync']['status']=='PASS'
    assert qc['quality_contract']['status']=='PASS' and qc['quality_contract']['observed_frames']==156
    approve(p,st['submission']['token']);begin(p)
    run(sys.executable,str(ROOT/'audio/mix.py'),'--project',str(p),'--audio-only')
    report=read_json(p/'out/audio_timing_qc.json')
    master=report['audio_sync_master']
    assert master['status']=='PASS' and master['voice_sha256']==original
    assert master['samples']==624000 and master['voice_samples']==528000
    assert master['speech_margin_db']>=6 and master['duck_music_min_db']<-6
    assert abs(master['measured_lufs']+14)<=2 and master['true_peak_dbtp']<=-1
    assert master['requested_peak_reduction_db']<=4.50000001 and master['mastering_loudness_loss_lu']<=1.25
    assert master['ambience_regions']==2 and len(master['events'])>=8
    assert not report['skipped_count']
    curated=[e for e in master['events'] if 'asset_sha256' in e]
    assert set(e['name'] for e in curated)=={'sample:cc0_step_concrete','sample:cc0_step_wood','sample:cc0_impact_metal','sample:cc0_door_open'}
    assert sum(e['trigger']=='door-start' for e in curated)==1
    assert all(e['sample']==round(e['frame']/12*48000) for e in curated)
    assert all(e['contact_material'] in ('concrete','wood','metal','unspecified') for e in curated)
    assert digest(p/'input/voice.wav')==original
    review(p);begin(p)
    run('node',str(ROOT/'render.mjs'),'--project',str(p),'--review-preview','--workers','1','--preset','ultrafast')
    preview=read_json(p/'build/visual_quality.json')
    assert preview['audio_sync']==qc['audio_sync']
    assert preview['quality_contract']['shots']==qc['quality_contract']['shots']
    assert preview['quality_contract']['plan_sha256']==qc['quality_contract']['plan_sha256']
    assert preview['mux_quality']['status']=='PASS'
    assert preview['mux_quality']['minimum_zero_lag_correlation']>=.95
    assert preview['mux_quality']['maximum_relative_rms_error']<=.32
    st=submit(p);assert st['status']=='AWAITING_APPROVAL'
    assert active(status(p))['id']=='preview'
    return {'visual':preview,'batch_visual':qc,'audio':report,'source_sha256':original,'plan':read_json(p/'story/production-plan.json')}
def main():
    dest=Path(sys.argv[1]).resolve();dest.mkdir(parents=True,exist_ok=True)
    for aspect,name in [('16:9','landscape'),('9:16','portrait')]:
        with tempfile.TemporaryDirectory(prefix='acting-v2-') as tmp:
            p=Path(tmp)/'project';qc=fixture(p,aspect)
            v=dest/(name+'.mp4');shutil.copyfile(p/'build/review_preview.mp4',v)
            run('ffmpeg','-nostdin','-v','error','-xerror','-i',str(v),'-f','null','-')
            metrics=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,nb_frames','-of','csv=p=0',str(v)],text=True).strip()
            assert metrics==('640,360,156' if aspect=='16:9' else '360,640,156'),metrics
            # Check the delivered AAC too, not just the lossless master.
            integrated,peak=measure(v,-14)
            print(f'Preview AAC: {integrated:.2f} LUFS, {peak:.2f} dBTP',flush=True)
            assert abs(integrated+14)<=2 and peak<=-1,(integrated,peak)
            qc['preview_aac']={'measured_lufs':integrated,'true_peak_dbtp':peak,'decoded_samples':audio_samples(v)}
            atomic_json(dest/(name+'-av-qc.json'),qc)
            shutil.copyfile(p/'input/voice.wav',dest/(name+'-source.wav'))
            for rel,out in [('build/mix.wav','master.wav'),('build/voice_full.wav','voice.wav')]:
                shutil.copyfile(p/rel,dest/(name+'-'+out))
            assert abs(audio_samples(v)-624000)<=1024
            for label,t in [('run',.8),('sit',3.7),('stand',4.6),('bag',7.9),('cup',9.9),('door',12.0)]:
                run('ffmpeg','-nostdin','-y','-v','error','-ss',str(t),'-i',str(v),'-frames:v','1',str(dest/(name+'-'+label+'.png')))
            print('PASS',name,metrics,'actual managed Chromium A/V preview',flush=True)
if __name__=='__main__':main()
