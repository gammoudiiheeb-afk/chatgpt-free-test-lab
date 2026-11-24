"""Mission 001 regression tests. Add --browser for real Chromium render/mux tests."""
import argparse, os, subprocess, sys, tempfile, unittest, wave
from pathlib import Path
import numpy as np
from production_safety import preflight, timeline, digest, audio_samples, make_receipt, atomic_json, read_json, verify_receipt
from production_manager import begin, submit
from test_mission002 import advance, put
from common import norm_word, sentences_from_words, load_audio
from transcribe import align_script
from parse_script import spread_words
ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(add_help=False);parser.add_argument('--browser',action='store_true');opts,rest=parser.parse_known_args()
def write_voice(path, seconds=1.0):
    path.parent.mkdir(parents=True,exist_ok=True)
    t=np.arange(round(seconds*48000))/48000
    x=np.sin(t*2*np.pi*330)*.14 + np.sin(t*2*np.pi*880)*.06*(t>seconds*.8)
    with wave.open(str(path),'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(48000);f.writeframes((x*32767).astype('<i2').tobytes())
class Safety(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='aitrends-m001-');self.addCleanup(self.tmp.cleanup)
        self.p=Path(self.tmp.name)/'project';self.p.mkdir()
        self.voice=self.p/'input/voice.wav';write_voice(self.voice)
        self.cfg={'title':'Mission001','resolution':'720p','fps':10,'aspect':'16:9','voiceover':'input/voice.wav','language':'ar','music':{'enabled':False},'sfx':{'enabled':False},'captions':True,'fadeIn':0,'fadeOut':0}
        self.story={'duration':1.2,'shots':[{'id':'s1','start':0,'end':1.2,'line':'هذه تجربة عربية AI'}]}
        self.update()
        atomic_json(self.p/'timeline/words.json',{'words':[{'word':'هذه','start':0,'end':.2},{'word':'تجربة','start':.2,'end':.4},{'word':'عربية','start':.4,'end':.7},{'word':'AI','start':.7,'end':.95}]})
        self.scene=self.p/'scenes/test.js';self.scene.parent.mkdir();self.scene.write_text("import {registerShot,E,text} from '/engine/core.js';registerShot('s1',{draw(g,t){g.fillStyle='#254660';g.fillRect(0,0,E.W,E.H);g.fillStyle='#db9941';g.fillRect(200+200*t,150,200,300);text(g,'\\u0645\\u0631\\u062d\\u0628\\u0627',E.W/2,250,{size:80});}});",encoding='utf8')
        put(self.p,'story/bible.md','# Test storyboard')
        self.original=digest(self.voice)
    def run_tool(self, cmd, ok=True):
        r=subprocess.run(cmd,cwd=ROOT,capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=90)
        self.assertEqual(r.returncode==0,ok, r.stdout[-4000:]+'\n'+r.stderr[-4000:]);return r
    def render(self,*args,ok=True):return self.run_tool(['node',str(ROOT/'render.mjs'),'--project',str(self.p),*args],ok)
    def mix(self,*args,ok=True):return self.run_tool([sys.executable,str(ROOT/'audio/mix.py'),'--project',str(self.p),*args],ok)
    def update(self):atomic_json(self.p/'config.json',self.cfg);atomic_json(self.p/'story/shots.json',self.story)
    def test_short_timeline_blocks_audio_only(self):
        advance(self.p,'storyboard')
        self.story['duration']=self.story['shots'][0]['end']=.5;self.update()
        with self.assertRaisesRegex(ValueError,'NARRATION_TOO_LONG'):submit(self.p)
        self.mix('--audio-only',ok=False);self.assertEqual(self.original,digest(self.voice));self.assertFalse((self.p/'build/mix.wav').exists())
    def test_audio_only_short_external_music(self):
        write_voice(self.p/'input/music.wav',.4);self.cfg['music']={'enabled':True,'file':'input/music.wav'};self.update()
        advance(self.p,'sound');self.mix('--audio-only');self.assertEqual(read_json(self.p/'out/delivery_safety.json')['status'],'AUDIO_ONLY');self.assertEqual(self.original,digest(self.voice))
        self.assertEqual(audio_samples(self.p/'build/mix.wav'),57600);self.assertEqual(audio_samples(self.p/'build/voice_full.wav'),48000)
        np.testing.assert_array_equal(load_audio(str(self.voice),48000,False),load_audio(str(self.p/'build/voice_full.wav'),48000,False))
    def test_bad_storyboards(self):
        for shots in [[{'id':'s','start':.1,'end':1.2}],[{'id':'s','start':0,'end':.8},{'id':'s','start':.8,'end':1.2}],[{'id':'s','start':0,'end':.8},{'id':'t','start':.7,'end':1.2}],[{'id':'s','start':0,'end':.8},{'id':'t','start':.9,'end':1.2}]]:
            with self.subTest(shots=shots):
                with self.assertRaises(ValueError):timeline(self.cfg,{'duration':1.2,'shots':shots})
    def test_arabic_text(self):
        self.assertEqual(norm_word('إِلَــى'),'الي');self.assertEqual(norm_word('القُوَّة'),'القوة')
        words=align_script('القُوَّة كلمة العالم',[{'word':'القوة','start':0,'end':.3},{'word':'العالم','start':.6,'end':.9}]);self.assertEqual([w['timing'] for w in words],['asr_matched','estimated','asr_matched']);self.assertEqual(words[0]['word'],'القُوَّة')
        self.assertEqual(len(sentences_from_words([{'word':'ماذا؟','start':0,'end':.2},{'word':'نعم','start':.3,'end':.7}])),2)
        self.assertEqual(spread_words([{'start':0,'end':1,'text':'مرحبا بالعالم'}],1)[0]['timing'],'estimated')
    def test_incomplete_qc_receipt_blocked(self):
        with self.assertRaisesRegex(ValueError,'sampling'):make_receipt(self.p,self.voice,preflight(self.p),{'status':'INCOMPLETE','planned_samples':3,'reviewed_samples':1})
    def test_existing_unverified_video_blocked(self):
        advance(self.p,'final');f=self.p/'build/video_silent.mp4';f.parent.mkdir(exist_ok=True);f.write_bytes(b'not a valid video')
        self.mix(ok=False);self.assertEqual(read_json(self.p/'out/delivery_safety.json')['status'],'BLOCKED');self.assertFalse((self.p/'out/Mission001.mp4').exists())
    def test_skip_qc_blocked_before_browser(self):
        r=self.render('--skip-qc',ok=False);self.assertIn('preview-only',r.stderr);self.assertFalse((self.p/'build/render_receipt.json').exists())
    def test_preflight_rejects_short_video_before_browser(self):
        advance(self.p,'final');self.story['duration']=self.story['shots'][0]['end']=.6;self.update()
        with self.assertRaisesRegex(ValueError,'NARRATION_TOO_LONG'):preflight(self.p)
        r=self.render(ok=False);self.assertIn('Production blocked',r.stderr)
    def test_ffmpeg_media_mux_and_stale_receipt(self):
        # Isolated synthetic fixture: exercise the actual media checks and mixer,
        # not the Chromium scene-render path. The receipt is test-only.
        advance(self.p,'final');state=preflight(self.p);video=self.p/'build/video_silent.mp4';video.parent.mkdir(exist_ok=True)
        self.run_tool(['ffmpeg','-y','-v','error','-f','lavfi','-i','testsrc2=size=1280x720:rate=10','-frames:v','12','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',str(video)])
        receipt=make_receipt(self.p,video,state,{'status':'PARTIALLY_TESTED','planned_samples':3,'reviewed_samples':3})
        atomic_json(self.p/'build/render_receipt.json',receipt)
        atomic_json(self.p/'out/render_safety.json',{'release':__import__('production_safety').VERSION,'status':'PASS','video':str(video.resolve())})
        self.mix();final=self.p/'out/Mission001.mp4';self.assertTrue(final.is_file());result=read_json(self.p/'out/delivery_safety.json')
        self.assertEqual(result['status'],'PASS');self.assertEqual(result['media']['sha256'],digest(final));self.assertEqual(self.original,digest(self.voice));self.assertGreaterEqual(audio_samples(final),48000)
        # Confirm original survives, including the tail; the stem is exact after decoding.
        np.testing.assert_array_equal(load_audio(str(self.voice),48000,False),load_audio(str(self.p/'build/voice_full.wav'),48000,False))
        self.scene.write_text(self.scene.read_text()+'\n// changed scene');self.mix(ok=False)
        self.assertEqual(read_json(self.p/'out/delivery_safety.json')['status'],'STALE');self.assertEqual(digest(final),result['media']['sha256'])
        # Restore sources; modifying even one byte of silent video invalidates receipt.
        self.scene.write_text(self.scene.read_text().removesuffix('\n// changed scene'))
        with video.open('ab') as f:f.write(b'changed')
        with self.assertRaisesRegex(ValueError,'Stale or altered render'):verify_receipt(self.p,video,preflight(self.p))
        self.mix(ok=False);self.assertEqual(read_json(self.p/'out/delivery_safety.json')['status'],'STALE')
    @unittest.skipUnless(opts.browser,'Pass --browser for Chromium integration')
    def test_full_render_and_mix_and_stale_block(self):
        advance(self.p,'final',browser=True);self.render('--workers','1','--preset','ultrafast');receipt=read_json(self.p/'build/render_receipt.json');self.assertEqual(receipt['status'],'PASS')
        self.mix();final=self.p/'out/Mission001.mp4';self.assertTrue(final.is_file());report=read_json(self.p/'out/delivery_safety.json');self.assertEqual(report['status'],'PASS');self.assertEqual(digest(final),report['media']['sha256']);self.assertEqual(self.original,digest(self.voice))
        self.assertEqual(audio_samples(self.p/'build/voice_full.wav'),48000);self.assertGreaterEqual(audio_samples(final),48000)
        self.scene.write_text(self.scene.read_text()+'\n// changed scene');self.mix(ok=False);self.assertEqual(read_json(self.p/'out/delivery_safety.json')['status'],'STALE');self.assertEqual(digest(final),report['media']['sha256'])
    @unittest.skipUnless(opts.browser,'Pass --browser for Chromium integration')
    def test_missing_shot_blocks_full_render(self):
        self.scene.write_text('// no registration');advance(self.p,'final');r=self.render('--workers','1',ok=False);self.assertIn('Missing registered shots',r.stderr);self.assertFalse((self.p/'build/render_receipt.json').exists());self.assertFalse((self.p/'build/video_silent.mp4').exists())
    @unittest.skipUnless(opts.browser,'Pass --browser for Chromium integration')
    def test_runtime_error_blocks_full_render(self):
        self.scene.write_text("import {registerShot} from '/engine/core.js';registerShot('s1',{draw(g,t){if(t>=.3)throw Error('deliberate frame failure');}});")
        advance(self.p,'final');r=self.render('--workers','1','--preset','ultrafast',ok=False);self.assertIn('deliberate frame failure',r.stderr);self.assertFalse((self.p/'build/render_receipt.json').exists());self.assertFalse((self.p/'build/video_silent.mp4').exists())
    @unittest.skipUnless(opts.browser,'Pass --browser for Chromium integration')
    def test_preview_cannot_mux(self):
        advance(self.p,'batch-001');self.render('--batch-preview','--workers','1','--preset','ultrafast');self.assertTrue((self.p/'build/batch_preview.mp4').exists());self.assertFalse((self.p/'build/render_receipt.json').exists());self.mix('--video',str(self.p/'build/batch_preview.mp4'),ok=False)
    @unittest.skipUnless(opts.browser,'Pass --browser for Chromium integration')
    def test_encoder_failure_blocks(self):
        advance(self.p,'final')
        r=self.render('--workers','1','--preset','invalid-preset',ok=False)
        # Require libx264's specific preset error: an unavailable browser or
        # another early failure must not pass this encoder regression.
        self.assertIn('Error setting preset/tune invalid-preset/',r.stderr)
        gate=read_json(self.p/'out/render_safety.json')
        self.assertEqual(gate['status'],'BLOCKED')
        self.assertIn('RENDER FAILED: '+gate['reason'],r.stderr)
        self.assertFalse((self.p/'build/render_receipt.json').exists())
        self.assertFalse((self.p/'build/video_silent.mp4').exists())
if __name__=='__main__':unittest.main(argv=[sys.argv[0]]+rest,verbosity=2)
