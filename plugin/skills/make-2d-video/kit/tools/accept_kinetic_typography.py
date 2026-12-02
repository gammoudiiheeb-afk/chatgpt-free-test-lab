"""M006 managed native Chromium fixture, English/Arabic/mixed, all entrance modes.
Synthetic timestamps and silent reference audio are fixtures, not ASR evidence."""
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
def run(*args):subprocess.run(args,cwd=ROOT,check=True,timeout=300)
def review(p):
    st=submit(p);approve(p,st['submission']['token'])
def fixture(p,aspect):
    for d in ('input','story','timeline','scenes/batches/batch-001'):
        (p/d).mkdir(parents=True,exist_ok=True)
    phrases=[("What if your speed doubled?","right-to-left","auto","#FFD447"),
             ("Every second changes everything","pop","auto","#FF91C9"),
             ("ماذا لو تضاعفت سرعتك فجأة؟","left-to-right","auto","#63F5A9"),
             ("هل 10X أسرع من الضوء؟","fade","auto","#FFD447"),
             ("Extraordinary possibilities require careful decisions under pressure","none","auto","#FF91C9")]
    duration=10;fps=12
    with wave.open(str(p/'input/voice.wav'),'wb') as f:
        f.setparams((1,2,48000,0,'NONE','not compressed'));f.writeframes(bytes(48000*2*duration))
    cfg={'title':'KineticTypographyFixture','aspect':aspect,'resolution':'720p','fps':fps,'voiceover':'input/voice.wav',
         'language':'en','style':'dusk','captions':True,'bars':'none','fadeIn':0,'fadeOut':0,'music':{'enabled':False},'sfx':{'enabled':False}}
    atomic_json(p/'config.json',cfg)
    story={'duration':duration,'shots':[{'id':f's{i+1}','start':2*i,'end':2*i+2,'line':s[0],'set':'observatory','scene':s[0],'camera':{'version':2},'in':{'type':'cut'}} for i,s in enumerate(phrases)]}
    atomic_json(p/'story/shots.json',story)
    (p/'story/bible.md').write_text('# Synthetic multilingual typography fixture',encoding='utf-8')
    words=[];shots=[]
    cast=[{'id':'hero','role':'observer','appearance':'blue hoodie','acting':'Grounded'}]
    sets=[{'id':'observatory','description':'Original signal observatory','lighting':'dusk','depth':'layered','props':[]}]
    for i,(line,entrance,direction,color) in enumerate(phrases):
        refs=[]
        for j,w in enumerate(line.split()):
            step=.22 if i==4 else .28
            span=.19 if i==4 else .24
            refs.append(len(words));words.append({'word':w,'start':round(2*i+.1+j*step,4),'end':round(2*i+.1+j*step+span,4),'timing':'provided'})
        shots.append({'id':f's{i+1}','purpose':line,'visual':'Observer tracks changing signals','set':'observatory','cast':['hero'],
            'camera':{'framing':'medium','angle':'eye-level','motion':'follow','target':'hero','composition':'Protect hero and caption band',
                'adaptive':{'mode':'follow','lens':'medium','secondary_targets':[],
                    'anchor':{'x':.5,'y':.62 if aspect=='9:16' else .39},'facing':0,'look_room':0,'join':'cut'}},
            'acting':{'version':2,'initial_pose':'standing'},
            'typography':{'version':1,'direction':direction,'active_color':'#5DE3FF','max_lines':2},
            'route':{'kind':'native-director','reason':'Native hero and kinetic caption overlay'},
            'actions':[{'actor':'hero','kind':'walk' if i%2==0 else 'hold','start':0,'end':2,'direction':'Keep actor in safe view'}],
            'captions':[{'words':refs,'emphasis':[refs[1],refs[-1]],'color':color,'entrance':entrance,
                         'word_colors':[{'word':refs[-1],'color':'#FFB94D'}]}],
            'vfx':[],'sound':[],'continuity':'Same observatory','transition':'cut','quality':['Keep all words readable and away from actor']})
    atomic_json(p/'timeline/words.json',{'words':words})
    proposal={'schema':1,'narrative':{'logline':'Changing speed','tone':'curiosity','audience':'test','visual_strategy':'Protected multilingual text','pacing':'Five cue transitions'},'cast':cast,'sets':sets,'shots':shots}
    actor={'x':740,'scale':1,'facing':1,'depth':700,'ink':'#f4eadc','top':'#287a9c','legs':'#d4d9d8'}
    raw={'schema':1,'sets':{'observatory':{'world':{'x':-900,'y':-900,'w':3200,'h':2300},'floor':700,
        'light':{'sky':'#203644','horizon':'#cdaa7c','glow':'#ffda9a','wall':'#47616a','floor':'#3b3642','floorDark':'#202937'},
        'materials':{'metal':{'body':'#427e8f','edge':'#c0e4d8','shade':'#23394a'}},
        'objects':[{'id':'beacon','kind':'panel','material':'metal','x':1010,'y':485,'w':75,'h':165,'layer':4},
                   {'id':'view','kind':'window','material':'metal','x':460,'y':230,'w':380,'h':250,'layer':0}]}},'shots':[]}
    for i in range(len(phrases)):
        raw['shots'].append({'id':f's{i+1}','set':'observatory','start':2*i,'end':2*i+2,'actor':dict(actor,x=740 if i%2==0 else 860),
            'beats':[{'type':'walk','to':860,'end':2}] if i%2==0 else [{'type':'hold','end':2}]})
    initialize(p,5);begin(p);review(p);begin(p)
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/'proposal.json';atomic_json(file,proposal);write_production_plan(p,file)
    review(p)
    scene=p/'scenes/batches/batch-001/scene.js'
    scene.write_text("import {compileDirector,installDirector} from '/engine/unified-director.js';\n"+
        "const raw="+json.dumps(raw)+";\nconst productionPlan="+json.dumps(read_json(p/'story/production-plan.json'))+";\n"+
        "installDirector(compileDirector(raw,{productionPlan}));\n",encoding='utf-8')
    begin(p);run('node',str(ROOT/'render.mjs'),'--project',str(p),'--stills','0.5,2.5,4.5,6.5,8.5','--scale','0.5')
    review(p);begin(p)
    run('node',str(ROOT/'render.mjs'),'--project',str(p),'--batch-preview','--workers','1','--preset','ultrafast')
    qc=read_json(p/'build/visual_quality.json')
    verify_camera_quality(qc,story,fps,{s['id'] for s in story['shots']})
    kt=qc['kinetic_typography']
    assert kt['status']=='PASS' and kt['planned_frames']==kt['observed_frames']==120,kt
    assert kt['observed_active_words']==kt['frame_addressable_words']==len(words),kt
    assert kt['silence_frames']>0 and kt['caption_frames']>0,kt
    examples=kt['examples']
    assert {e['entrance'] for e in examples}=={'right-to-left','left-to-right','pop','fade','none'}
    assert {e['direction'] for e in examples}=={'rtl','ltr'}
    assert any(e['line_count']==2 for e in examples),kt
    st=submit(p);assert st['status']=='AWAITING_APPROVAL'
    assert active(status(p))['id']=='batch-001'
    return qc
def main():
    dest=Path(sys.argv[1]).resolve();dest.mkdir(parents=True,exist_ok=True)
    for aspect,name in [('16:9','landscape'),('9:16','portrait')]:
        with tempfile.TemporaryDirectory(prefix='kinetic-typography-') as tmp:
            p=Path(tmp)/'project';qc=fixture(p,aspect)
            v=dest/(name+'.mp4');shutil.copyfile(p/'build/batch_preview.mp4',v)
            run('ffmpeg','-nostdin','-v','error','-xerror','-i',str(v),'-f','null','-')
            metrics=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,nb_frames','-of','csv=p=0',str(v)],text=True).strip()
            assert metrics==('640,360,120' if aspect=='16:9' else '360,640,120'),metrics
            atomic_json(dest/(name+'-typography-qc.json'),qc['kinetic_typography'])
            for label,t in [('english',.5),('pop',2.5),('arabic',4.5),('mixed',6.5),('wrap',8.5),('silence',9.9)]:
                run('ffmpeg','-nostdin','-y','-v','error','-ss',str(t),'-i',str(v),'-frames:v','1',str(dest/(name+'-'+label+'.png')))
            print('PASS',name,metrics,'managed Chromium typography; all frame-addressable words verified',flush=True)
if __name__=='__main__':main()
