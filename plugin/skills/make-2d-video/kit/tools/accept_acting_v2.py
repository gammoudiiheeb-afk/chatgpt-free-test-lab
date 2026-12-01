"""M005 native managed render acceptance. Synthetic audio and approvals are test-only."""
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
def run(*args):subprocess.run(args,cwd=ROOT,check=True,timeout=240)
def review(p):
    st=submit(p);approve(p,st['submission']['token'])
def fixture(p,aspect):
    for d in ('input','story','timeline','scenes/batches/batch-001'):
        (p/d).mkdir(parents=True,exist_ok=True)
    durations=[5,6]
    with wave.open(str(p/'input/voice.wav'),'wb') as f:
        f.setparams((1,2,48000,0,'NONE','not compressed'));f.writeframes(bytes(48000*2*sum(durations)))
    cfg={'title':'ActingV2Fixture','aspect':aspect,'resolution':'720p','fps':12,'voiceover':'input/voice.wav',
         'language':'en','style':'dusk','captions':False,'fadeIn':0,'fadeOut':0,'music':{'enabled':False},'sfx':{'enabled':False}}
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
    initialize(p,2);begin(p);review(p);begin(p)
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/'proposal.json';atomic_json(file,proposal);write_production_plan(p,file)
    review(p)
    scene=p/'scenes/batches/batch-001/scene.js'
    scene.write_text("import {compileDirector,installDirector} from '/engine/unified-director.js';\n"+
        "const raw="+json.dumps(raw)+";\nconst productionPlan="+json.dumps(read_json(p/'story/production-plan.json'))+";\n"+
        "installDirector(compileDirector(raw,{productionPlan}));\n",encoding='utf-8')
    begin(p);run('node',str(ROOT/'render.mjs'),'--project',str(p),'--stills','0.8,3.6,4.6,7.9,9.9','--scale','0.5')
    review(p);begin(p)
    run('node',str(ROOT/'render.mjs'),'--project',str(p),'--batch-preview','--workers','1','--preset','ultrafast')
    qc=read_json(p/'build/visual_quality.json')
    verify_camera_quality(qc,story,12,{'s1','s2'})
    assert qc['camera']['observed_frames']==132,qc['camera']
    assert qc['camera']['status']=='PASS',qc['camera']
    st=submit(p);assert st['status']=='AWAITING_APPROVAL'
    assert active(status(p))['id']=='batch-001'
    return qc
def main():
    dest=Path(sys.argv[1]).resolve();dest.mkdir(parents=True,exist_ok=True)
    for aspect,name in [('16:9','landscape'),('9:16','portrait')]:
        with tempfile.TemporaryDirectory(prefix='acting-v2-') as tmp:
            p=Path(tmp)/'project';qc=fixture(p,aspect)
            v=dest/(name+'.mp4');shutil.copyfile(p/'build/batch_preview.mp4',v)
            run('ffmpeg','-nostdin','-v','error','-xerror','-i',str(v),'-f','null','-')
            metrics=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,nb_frames','-of','csv=p=0',str(v)],text=True).strip()
            assert metrics==('640,360,132' if aspect=='16:9' else '360,640,132'),metrics
            atomic_json(dest/(name+'-camera-qc.json'),qc)
            for label,t in [('run',.8),('sit',3.7),('stand',4.6),('bag',7.9),('cup',9.9)]:
                run('ffmpeg','-nostdin','-y','-v','error','-ss',str(t),'-i',str(v),'-frames:v','1',str(dest/(name+'-'+label+'.png')))
            print('PASS',name,metrics,'actual managed Chromium frames',flush=True)
if __name__=='__main__':main()
