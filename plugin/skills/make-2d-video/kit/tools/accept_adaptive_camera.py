"""Real managed adaptive-camera rendering in both aspects.
Synthetic creative intent, audio and approval tokens are test fixtures only."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import wave
from production_manager import initialize,begin,submit,approve,write_production_plan,active,status
from production_safety import atomic_json,read_json,verify_camera_quality
ROOT=Path(__file__).resolve().parents[1]

def run(*args):
    subprocess.run(args,cwd=ROOT,check=True,timeout=180)

def review(p):
    st=submit(p);approve(p,st['submission']['token'])

def fixture(p,aspect):
    for d in ('input','story','timeline','scenes/batches/batch-001'):
        (p/d).mkdir(parents=True,exist_ok=True)
    with wave.open(str(p/'input/voice.wav'),'wb') as f:
        f.setparams((1,2,48000,0,'NONE','not compressed'));f.writeframes(bytes(48000*2*4))
    cfg={'title':'AdaptiveCameraFixture','aspect':aspect,'resolution':'720p','fps':12,
         'voiceover':'input/voice.wav','language':'en','style':'dusk','captions':False,
         'fadeIn':0,'fadeOut':0,'music':{'enabled':False},'sfx':{'enabled':False}}
    atomic_json(p/'config.json',cfg)
    lines=['The keeper approaches the beacon.','The keeper pauses by the beacon.']
    story={'duration':4,'shots':[{'id':f's{i+1}','start':i*2,'end':(i+1)*2,'line':line,'set':'observatory','scene':line,'camera':{'version':2}} for i,line in enumerate(lines)]}
    atomic_json(p/'story/shots.json',story)
    (p/'story/bible.md').write_text('# Synthetic adaptive camera acceptance fixture',encoding='utf-8')
    words=[]
    for i,line in enumerate(lines):
        for j,w in enumerate(line.split()):
            words.append({'word':w,'start':i*2+j*.23,'end':i*2+j*.23+.18,'timing':'provided'})
    atomic_json(p/'timeline/words.json',{'words':words})
    cast=[{'id':'hero','role':'keeper','appearance':'blue coat','acting':'grounded'}]
    sets=[{'id':'observatory','description':'Original invented signal observatory','lighting':'dusk','depth':'layered','props':[{'id':'beacon','kind':'panel','description':'fixed signal beacon'}]}]
    shots=[]
    for i,line in enumerate(lines):
        shots.append({'id':f's{i+1}','purpose':line,'visual':line,'set':'observatory','cast':['hero'],
            'camera':{'framing':'medium','angle':'eye-level','motion':'follow','target':'hero','composition':'safe framing',
                'adaptive':{'mode':'follow','lens':'medium','secondary_targets':['beacon'],'anchor':{'x':.5,'y':.50},
                    'facing':0,'look_room':0,'join':'cut' if i==0 else 'match'}},
            'route':{'kind':'native-director','reason':'Supported native walk/hold'},
            'actions':([{'actor':'hero','kind':'walk','start':0,'end':1.25,'direction':'Walk toward beacon'},
                        {'actor':'hero','kind':'hold','start':1.25,'end':2,'direction':'Settle'}] if i==0 else
                        [{'actor':'hero','kind':'hold','start':0,'end':2,'direction':'Pause'}]),
            'captions':[],'vfx':[],'sound':[],'continuity':'Shared observatory anchors','transition':'cut','quality':['Keep all targets in safe area']})
    proposal={'schema':1,'narrative':{'logline':'Signal keeper','tone':'curiosity','audience':'test','visual_strategy':'Track actual geometry','pacing':'walk and pause'},'cast':cast,'sets':sets,'shots':shots}
    actor={'x':740,'scale':1,'facing':1,'depth':700,'ink':'#f4eadc','top':'#287a9c','legs':'#d4d9d8'}
    raw={'schema':1,'sets':{'observatory':{'world':{'x':-900,'y':-900,'w':3200,'h':2300},'floor':700,
        'light':{'sky':'#203644','horizon':'#cdaa7c','glow':'#ffda9a','wall':'#47616a','floor':'#3b3642','floorDark':'#202937'},
        'materials':{'metal':{'body':'#427e8f','edge':'#c0e4d8','shade':'#23394a'}},
        'objects':[{'id':'beacon','kind':'panel','material':'metal','x':1010,'y':485,'w':75,'h':165,'layer':4},
                   {'id':'view','kind':'window','material':'metal','x':460,'y':230,'w':380,'h':250,'layer':0}]}},
        'shots':[{'id':'s1','set':'observatory','start':0,'end':2,'actor':actor,'beats':[{'type':'walk','to':890,'end':1.25},{'type':'hold','end':2}]},
                 {'id':'s2','set':'observatory','start':2,'end':4,'actor':dict(actor,x=890),'beats':[{'type':'hold','end':2}]}]}
    initialize(p,2);begin(p);review(p);begin(p)
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/'proposal.json';atomic_json(file,proposal);write_production_plan(p,file)
    review(p)
    scene=p/'scenes/batches/batch-001/scene.js'
    scene.write_text("import {compileDirector,installDirector} from '/engine/unified-director.js';\n"+
        "const raw="+json.dumps(raw)+";\nconst productionPlan="+json.dumps(read_json(p/'story/production-plan.json'))+";\n"+
        "installDirector(compileDirector(raw,{productionPlan}));\n",encoding='utf-8')
    begin(p)
    run('node',str(ROOT/'render.mjs'),'--project',str(p),'--stills','0.5,2.5','--scale','0.5')
    review(p);begin(p)
    run('node',str(ROOT/'render.mjs'),'--project',str(p),'--batch-preview','--workers','1','--preset','ultrafast')
    qc=read_json(p/'build/visual_quality.json')
    verify_camera_quality(qc,story,12,{'s1','s2'})
    assert qc['camera']['observed_frames']==48,qc['camera']
    assert qc['camera']['status'] in ('PASS','REVIEW'),qc['camera']
    st=submit(p);assert st['status']=='AWAITING_APPROVAL'
    assert active(status(p))['id']=='batch-001'
    return qc

def main():
    dest=Path(sys.argv[1]).resolve();dest.mkdir(parents=True,exist_ok=True)
    for aspect,name in [('16:9','landscape'),('9:16','portrait')]:
        with tempfile.TemporaryDirectory(prefix='adaptive-camera-') as tmp:
            p=Path(tmp)/'project';qc=fixture(p,aspect)
            v=dest/(name+'.mp4');shutil.copyfile(p/'build/batch_preview.mp4',v)
            run('ffmpeg','-nostdin','-v','error','-xerror','-i',str(v),'-f','null','-')
            metrics=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,nb_frames','-of','csv=p=0',str(v)],text=True).strip()
            expected='640,360,48' if aspect=='16:9' else '360,640,48'
            assert metrics==expected,(metrics,expected)
            atomic_json(dest/(name+'-camera-qc.json'),qc)
            run('ffmpeg','-nostdin','-y','-v','error','-ss','0.8','-i',str(v),'-frames:v','1',str(dest/(name+'-frame.png')))
            print('PASS',name,metrics,'actual Chromium frames',flush=True)
if __name__=='__main__':main()
