"""Mission 002 state and actual command-gate regression tests.
Synthetic visual review fixtures are explicit test-only stand-ins, not a browser QC claim.
"""
import json
import math
import struct
import zlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import wave

from production_safety import atomic_json, digest, read_json, preflight, make_receipt, audio_samples, VERSION, timeline
from production_manager import (initialize, status, active, begin, submit, approve, reject,
                                reopen, authorize, record_review, verify_context, fail, write_production_plan)
ROOT=Path(__file__).resolve().parents[1]


def put(p, rel, value):
    file=p/rel; file.parent.mkdir(parents=True,exist_ok=True)
    if isinstance(value,(dict,list)): atomic_json(file,value)
    elif isinstance(value,bytes): file.write_bytes(value)
    else: file.write_text(value,encoding='utf-8')
    return file


def voice(p,seconds=.6):
    target=p/'input/voice.wav'; target.parent.mkdir(parents=True,exist_ok=True)
    with wave.open(str(target),'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(48000);f.writeframes(b'\x00\x00'*round(seconds*48000))
    return target


def fixture(p,count=2):
    voice(p)
    put(p,'config.json',{'title':'Mission002','aspect':'16:9','resolution':'720p','fps':10,'voiceover':'input/voice.wav','language':'ar','style':'dusk','music':{'enabled':False},'sfx':{'enabled':False},'fadeIn':0,'fadeOut':0})
    put(p,'story/shots.json',{'duration':count*.5,'shots':[{'id':f's{i+1}','start':i*.5,'end':(i+1)*.5,'line':'اختبار'} for i in range(count)]})
    put(p,'story/bible.md','# Story test\nNarration unchanged.')
    put(p,'timeline/words.json',{'words':[{'word':'اختبار','start':0,'end':.5}]})
    for i in range(count): put(p,f'scenes/batches/batch-{i+1:03d}/shot.js',f"// test only shot {i+1}")
    put(p,'scenes/cast.js','// shared cast')


def test_proposal(p):
    """Test-only explicit creative intent for legacy synthetic regression fixtures."""
    story=read_json(p/'story/shots.json'); cfg=read_json(p/'config.json')
    words=read_json(p/'timeline/words.json')['words']
    sets={}; shots=[]
    for row in story['shots']:
        sid=row['id']; name=row.get('set') or 'test-set'
        sets[name]={'id':name,'description':'Synthetic test scene','lighting':'Test light','depth':'Flat fixture','props':[]}
        refs=[i for i,w in enumerate(words) if row['start']<=w['start']<row['end']]
        captions=[{'words':refs,'emphasis':[],'color':'#FFFFFF','entrance':'none'}] if cfg.get('captions') and refs else []
        shots.append({'id':sid,'purpose':'Test gate','visual':'Synthetic test picture','set':name,'cast':[],
                      'camera':{'framing':'wide','angle':'level','motion':'locked','target':'environment','composition':'Test bounds'},
                      'route':{'kind':'custom-native','reason':'Synthetic regression fixture'},
                      'actions':[],'captions':captions,'vfx':[],'sound':[],'continuity':'Test continuity','transition':'cut','quality':['Test-only']})
    return {'schema':1,'narrative':{'logline':'Synthetic fixture','tone':'neutral','audience':'test',
            'visual_strategy':'test','pacing':'test'},'cast':[],'sets':list(sets.values()),'shots':shots}


def make_test_plan(p, proposal=None):
    # Test-only proposal kept outside the project source tree.
    with tempfile.TemporaryDirectory() as temp:
        path=Path(temp)/'proposal.json';atomic_json(path,proposal if proposal is not None else test_proposal(p))
        return write_production_plan(p,path)


def pass_stage(p):
    if active(status(p))['id']=='storyboard':
        make_test_plan(p)
    st=submit(p); approve(p,st['submission']['token'])


def synthetic_review(p,kind):
    # Actual decodable test media; synthetic sampled-QC metadata is not browser evidence.
    ctx=authorize(p,kind)
    if kind=='style':
        def chunk(typ,data): return struct.pack('>I',len(data))+typ+data+struct.pack('>I',zlib.crc32(typ+data))
        png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',2,2,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b'\x00'+b'\xff\x00\x00'*2+b'\x00'+b'\x00\xff\x00'*2))+chunk(b'IEND',b'')
        rels=['build/styles/style_grid.png'];put(p,rels[0],png)
    else:
        state=timeline(read_json(p/'config.json'),read_json(p/'story/shots.json'))
        w,h=(math.floor(state[k]*.25+.5)*2 for k in ('width','height'))
        frames=state['frames'] if kind=='preview' else math.ceil(ctx['end']*state['fps'])-math.ceil(ctx['start']*state['fps'])
        rel='build/review_preview.mp4' if kind=='preview' else 'build/batch_preview.mp4';dest=p/rel;dest.parent.mkdir(parents=True,exist_ok=True)
        cmd=['ffmpeg','-y','-v','error','-f','lavfi','-i',f'color=c=blue:size={w}x{h}:rate={state["fps"]}']
        if kind=='preview':cmd+=['-i',ctx['approved_audio'],'-map','0:v:0','-map','1:a:0','-c:a','aac']
        cmd+=['-frames:v',str(frames),'-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',str(dest)]
        # Limit the synthetic color source to exact duration before muxing; -frames:v alone
        # can truncate the audio stream when the encoder stops immediately.
        if kind=='preview':
            cmd[7]=cmd[7]+f':duration={frames/state["fps"]}'
            # remove -frames:v: finite source already has exact count.
            j=cmd.index('-frames:v');del cmd[j:j+2]
        subprocess.run(cmd,check=True,timeout=30)
        rels=[rel,'build/visual_quality.json'];put(p,rels[1],{'status':'PARTIALLY_TESTED','planned_samples':3,'reviewed_samples':3,'test_only':True})
    return record_review(p,ctx,rels)


def advance(p,target, *, batch_size=1, browser=False):
    """Prepare earlier approvals explicitly, using synthetic visual fixtures by default."""
    if not (p/'production/state.json').exists(): initialize(p,batch_size)
    while True:
        st=begin(p)
        if st['id']==target: return st
        kind=st['id']
        if kind=='style':
            if browser: run(p,'node',str(ROOT/'render.mjs'),'--stills','0.2','--scale','0.5')
            else: synthetic_review(p,'style')
        elif kind.startswith('batch-'):
            if browser: run(p,'node',str(ROOT/'render.mjs'),'--batch-preview','--workers','1','--preset','ultrafast')
            else: synthetic_review(p,'batch')
        elif kind=='sound': run(p,sys.executable,str(ROOT/'audio/mix.py'),'--audio-only')
        elif kind=='preview':
            if browser: run(p,'node',str(ROOT/'render.mjs'),'--review-preview','--workers','1','--preset','ultrafast')
            else: synthetic_review(p,'preview')
        elif kind not in ('intake','storyboard'): raise AssertionError('Cannot advance past '+kind)
        pass_stage(p)


def run(p,*cmd,ok=True):
    r=subprocess.run([*cmd,'--project',str(p)],cwd=ROOT,capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=120)
    if (r.returncode==0)!=ok: raise AssertionError(r.stdout[-3500:]+'\n'+r.stderr[-3500:])
    return r


class ManagerTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='aitrends-m002-');self.addCleanup(self.tmp.cleanup)
        self.p=Path(self.tmp.name)/'project';fixture(self.p)
    def current(self): return active(status(self.p))
    def test_no_state_blocks_official_commands(self):
        for cmd in [('node',str(ROOT/'render.mjs'),'--batch-preview'),('node',str(ROOT/'render.mjs')), (sys.executable,str(ROOT/'audio/mix.py'),'--audio-only'),(sys.executable,str(ROOT/'audio/mix.py'))]:
            self.assertIn('state missing',run(self.p,*cmd,ok=False).stderr)
        self.assertFalse((self.p/'out/Mission002.mp4').exists())
    def test_bundled_diagnostics_never_authorize_production(self):
        for name in ('director-v1', 'director-v1-portrait', 'face-v1', 'face-v1-portrait'):
            bundled = ROOT/'examples'/name
            self.assertEqual(authorize(bundled,'diagnostic'), {'example':True})
            self.assertIn('state missing',run(bundled,'node',str(ROOT/'render.mjs'),ok=False).stderr)
            copy = Path(self.tmp.name)/name
            fixture(copy)
            with self.assertRaisesRegex(Exception, 'state missing'):
                authorize(copy,'diagnostic')
    def test_new_project_initializes_state_and_preserves_voice(self):
        # Actual creator in a temporary workspace (version guard checks its bundled code).
        r=subprocess.run([sys.executable,str(ROOT/'tools/new_project.py'),'--name','created','--voice',str(self.p/'input/voice.wav'),'--batch-size','3'],cwd=self.tmp.name,capture_output=True,text=True,timeout=30)
        self.assertEqual(r.returncode,0,r.stderr)
        p=Path(self.tmp.name)/'projects/created'
        self.assertEqual(status(p)['batch_size'],3);self.assertEqual(active(status(p))['id'],'intake')
        self.assertEqual(digest(p/'input/voiceover.wav'),digest(self.p/'input/voice.wav'))
    def test_no_skip_wrong_token_reject_and_resume(self):
        initialize(self.p,1);begin(self.p); st=submit(self.p); token=st['submission']['token']
        with self.assertRaises(ValueError): begin(self.p)
        with self.assertRaises(ValueError): approve(self.p,'wrong')
        with self.assertRaises(ValueError): authorize(self.p,'storyboard')
        # Fresh process reads the same pending token after session restart.
        r=run(self.p,sys.executable,str(ROOT/'tools/production_manager.py'),'status')
        self.assertEqual(json.loads(r.stdout)['active']['submission']['token'],token)
        reject(self.p,'change settings');self.assertEqual(self.current()['status'],'CHANGES_REQUESTED')
        begin(self.p); token2=submit(self.p)['submission']['token'];self.assertNotEqual(token,token2)
        with self.assertRaises(ValueError): approve(self.p,token)
        approve(self.p,token2); self.assertEqual(self.current()['id'],'storyboard')
        self.assertEqual(len([e for e in status(self.p)['history'] if e['action']=='APPROVE']),1)
    def test_edit_after_submission_invalidates_token(self):
        initialize(self.p);begin(self.p); token=submit(self.p)['submission']['token']
        cfg=read_json(self.p/'config.json');cfg['fps']=12;put(self.p,'config.json',cfg)
        with self.assertRaises(ValueError): approve(self.p,token)
        self.assertEqual(self.current()['status'],'INVALIDATED')
    def test_storyboard_requires_complete_voice(self):
        advance(self.p,'storyboard');put(self.p,'story/shots.json',{'duration':.3,'shots':[{'id':'s','start':0,'end':.3}]})
        with self.assertRaisesRegex(ValueError,'NARRATION_TOO_LONG'): submit(self.p)
    def test_batch_plan_and_sequential_gate(self):
        advance(self.p,'batch-001');st=self.current();self.assertEqual(st['shots'],['s1']);self.assertEqual(st['end'],.5)
        with self.assertRaises(ValueError): authorize(self.p,'final')
        with self.assertRaises(ValueError): authorize(self.p,'sound')
        with self.assertRaises(ValueError): submit(self.p)
        synthetic_review(self.p,'batch'); pending=submit(self.p)
        self.assertEqual(pending['status'],'AWAITING_APPROVAL')
        with self.assertRaises(ValueError): authorize(self.p,'batch')
        approve(self.p,pending['submission']['token']);self.assertEqual(self.current()['id'],'batch-002')
        self.assertEqual(begin(self.p)['shots'],['s2'])
    def test_isolated_batch_edit_preserves_first_and_sound_fields(self):
        advance(self.p,'batch-002')
        put(self.p,'scenes/batches/batch-002/shot.js','// changed second only')
        self.assertEqual(self.current()['id'],'batch-002')
        synthetic_review(self.p,'batch');pass_stage(self.p);begin(self.p)
        cfg=read_json(self.p/'config.json');cfg['music']['gainDb']=-20;put(self.p,'config.json',cfg)
        story=read_json(self.p/'story/shots.json');story['shots'][0]['sfx']=[{'at':0,'name':'door_open'}];put(self.p,'story/shots.json',story)
        self.assertEqual(self.current()['id'],'sound')
        self.assertTrue(all(x['status']=='APPROVED' for x in status(self.p)['stages'] if x['id'].startswith('batch-')))
    def test_shared_edit_invalidates_earliest_batch(self):
        advance(self.p,'sound');put(self.p,'scenes/sets/shared.js','// new shared set')
        self.assertEqual(self.current()['id'],'batch-001');self.assertEqual(self.current()['status'],'INVALIDATED')
        self.assertEqual(status(self.p)['stages'][2]['status'],'APPROVED')
    def test_timing_edit_rebuilds_plan(self):
        advance(self.p,'sound');story=read_json(self.p/'story/shots.json');story['shots'][0]['end']=.4;story['shots'][1]['start']=.4;put(self.p,'story/shots.json',story)
        self.assertEqual(self.current()['id'],'storyboard');self.assertEqual(len(status(self.p)['stages']),2)
        begin(self.p);pass_stage(self.p);self.assertEqual(status(self.p)['stages'][3]['end'],.4)
    def test_review_tampering_and_run_context(self):
        advance(self.p,'batch-001');ctx=authorize(self.p,'batch');synthetic_review(self.p,'batch');st=submit(self.p);token=st['submission']['token']
        file=self.p/st['review']['files'][0]['path'];file.write_bytes(b'changed')
        with self.assertRaises(ValueError): approve(self.p,token)
        self.assertEqual(self.current()['status'],'INVALIDATED');begin(self.p)
        with self.assertRaises(ValueError): verify_context(self.p,ctx)
        ctx=authorize(self.p,'batch');put(self.p,'scenes/batches/batch-001/shot.js','// changed')
        with self.assertRaises(ValueError): verify_context(self.p,ctx)
        fail(self.p,ctx,'test runtime failure');self.assertEqual(self.current()['status'],'QC_FAILED')
        self.assertEqual(begin(self.p)['status'],'IN_PROGRESS')
    def test_stale_and_corrupt_review_cannot_be_submitted(self):
        advance(self.p,'style'); rel='build/styles/style_grid.png';put(self.p,rel,b'old')
        ctx=authorize(self.p,'style')
        with self.assertRaisesRegex(ValueError,'Stale review'):record_review(self.p,ctx,[rel])
        put(self.p,rel,b'corrupt')
        with self.assertRaisesRegex(ValueError,'not a PNG'):record_review(self.p,ctx,[rel])
        with self.assertRaises(ValueError):submit(self.p)
    def test_preapproval_render_and_audio_commands_block(self):
        advance(self.p,'batch-001');synthetic_review(self.p,'batch');submit(self.p)
        for cmd in [('node',str(ROOT/'render.mjs'),'--batch-preview'),('node',str(ROOT/'render.mjs')), (sys.executable,str(ROOT/'audio/mix.py'),'--audio-only'),(sys.executable,str(ROOT/'audio/mix.py'))]:
            self.assertIn('pending approval',run(self.p,*cmd,ok=False).stderr)
        self.assertEqual(self.current()['status'],'AWAITING_APPROVAL')
    def test_sound_approval_and_exact_final_master_real_ffmpeg(self):
        advance(self.p,'sound');run(self.p,sys.executable,str(ROOT/'audio/mix.py'),'--audio-only')
        st=submit(self.p); sound=next(f for f in st['review']['files'] if f['original']=='build/mix.wav'); original=digest(self.p/'input/voice.wav');approve(self.p,st['submission']['token'])
        begin(self.p);synthetic_review(self.p,'preview');pass_stage(self.p);begin(self.p)
        state=preflight(self.p);video=self.p/'build/video_silent.mp4'
        subprocess.run(['ffmpeg','-y','-v','error','-f','lavfi','-i','testsrc2=size=1280x720:rate=10','-frames:v',str(state['frames']),'-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',str(video)],check=True,timeout=30)
        receipt=make_receipt(self.p,video,state,{'status':'PARTIALLY_TESTED','planned_samples':3,'reviewed_samples':3})
        put(self.p,'build/render_receipt.json',receipt);put(self.p,'out/render_safety.json',{'release':VERSION,'status':'PASS','video':str(video.resolve())})
        # Mutating the scratch audition must not affect the approved master copy.
        put(self.p,'build/mix.wav',b'not the approved audio')
        run(self.p,sys.executable,str(ROOT/'audio/mix.py'))
        final=self.p/'out/Mission002.mp4';gate=read_json(self.p/'out/delivery_safety.json')
        self.assertEqual(gate['approved_audio_sha256'],sound['sha256']);self.assertEqual(gate['media']['sha256'],digest(final))
        self.assertGreaterEqual(audio_samples(final),28800);self.assertEqual(digest(self.p/'input/voice.wav'),original)
        self.assertIsNone(self.current());self.assertEqual(status(self.p)['stages'][-1]['status'],'DELIVERED')
        run(self.p,sys.executable,str(ROOT/'audio/mix.py'),ok=False); self.assertIsNone(self.current())
        # Changed final bytes invalidate delivery, but no previous file is deleted.
        with final.open('ab') as f:f.write(b'changed')
        self.assertEqual(self.current()['id'],'final');self.assertEqual(read_json(self.p/'out/delivery_safety.json')['status'],'STALE');self.assertTrue(final.is_file())
    def test_reopen_invalidates_downstream_and_preserves_review_files(self):
        advance(self.p,'sound');first=next(x for x in status(self.p)['stages'] if x['id']=='batch-001');file=self.p/first['review']['files'][0]['path']
        reopen(self.p,'batch-002','revise camera');self.assertEqual(self.current()['id'],'batch-002');self.assertTrue(file.exists())
        self.assertEqual(next(x for x in status(self.p)['stages'] if x['id']=='batch-001')['status'],'APPROVED')

if __name__=='__main__':unittest.main(verbosity=2)
