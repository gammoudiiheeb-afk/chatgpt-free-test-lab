import copy
import sys
from pathlib import Path
import tempfile
import unittest
import numpy as np
from test_production_plan import fixture,compile_fixture
from audio_sync_contract import report_events,validate_audio_intent,SCHEMA
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'audio'))
from sync_mix import ducking,spatial,loop_crossfade,master_linear,measure

class AudioSyncTests(unittest.TestCase):
    def test_partial_optin(self):
        f=fixture();f['proposal']['shots'][0]['audio_sync']={'version':1,'events':[]}
        with self.assertRaisesRegex(ValueError,'all shots'):compile_fixture(f)
    def test_event_compatibility(self):
        f=fixture()
        for s in f['proposal']['shots']:
            s['route']['kind']='native-director';s['acting']={'version':2,'initial_pose':'standing'}
            s['camera']['adaptive']={}
            s['audio_sync']={'version':1,'events':[]}
        f['proposal']['shots'][0]['audio_sync']['events']=[{'id':'step','trigger':'footfall','index':0,'gain_db':-12,'pan':0,'name':'footstep_wood'}]
        with self.assertRaisesRegex(ValueError,'incompatible'):validate_audio_intent(f['proposal'])
    def test_frame_sample_mapping_and_missing(self):
        p={'format':{'fps':12},'inputs':{'proposal_sha256':'x'},'shots':[{'id':'s1','start':0,'end':1,
           'actions':[],'audio_sync':{'events':[{'id':'cut','trigger':'cut','index':0,'name':'pop','gain_db':-12,'pan':0}]}}]}
        r={'schema':SCHEMA,'status':'PASS','proposal_sha256':'x','fps':12,'observed_frames':12,'shots':[{'id':'s1',
           'start_frame':0,'end_frame':12,'observed_frames':12,'events':[{'rule':'cut','trigger':'cut','index':0,'frame':0,'part':''}]}]}
        self.assertEqual(report_events(p,[r])[0]['sample'],0)
        bad=copy.deepcopy(r);bad['shots'][0]['events']=[]
        with self.assertRaisesRegex(ValueError,'missing/duplicate'):report_events(p,[bad])
        with self.assertRaisesRegex(ValueError,'duplicate'):report_events(p,[r,r])
    def test_duck_and_pan(self):
        v=np.zeros((48000*3,2),np.float32);v[24000:72000]=.1
        env,ref=ducking(v);self.assertGreater(env[48000],.9);self.assertLess(env[-1],.02)
        self.assertGreater(abs(spatial(v,1)[:,1]).max(),.13);self.assertLess(abs(spatial(v,1)[:,0]).max(),1e-6)
        self.assertEqual(loop_crossfade(v[:30000],48000).shape,(48000,2))
    def test_measured_master(self):
        with tempfile.TemporaryDirectory() as d:
            t=np.arange(48000*3)/48000
            x=np.stack([.12*np.sin(2*np.pi*440*t)]*2,axis=1)
            m=master_linear(Path(d)/'raw.wav',Path(d)/'mix.wav',x,-14)
            self.assertLessEqual(abs(m['measured_lufs']+14),2)
            self.assertLessEqual(m['true_peak_dbtp'],-1)
            self.assertEqual(m['mastering_mode'],'linear')

    def test_bounded_peak_relief_preserves_timeline_and_raw(self):
        from scipy.io import wavfile
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);t=np.arange(48000*4)/48000
            # Sustained moderate tone plus brief high peaks: deliberately
            # infeasible at the original linear-only loudness/peak limits.
            v=(.07*np.sin(2*np.pi*440*t)).astype(np.float32)
            for at in [1,2,3]:
                idx=at*48000;v[idx:idx+96]+=.35*np.sin(np.arange(96)*np.pi/12)
            x=np.stack([v,v],axis=1);before=x.copy()
            m=master_linear(p/'raw.wav',p/'mix.wav',x,-14)
            self.assertEqual(m['mastering_mode'],'bounded-true-peak')
            self.assertLessEqual(m['requested_peak_reduction_db'],4.5+1e-8)
            self.assertLessEqual(m['mastering_loudness_loss_lu'],1.25)
            self.assertLessEqual(abs(m['measured_lufs']+14),2)
            self.assertLessEqual(m['true_peak_dbtp'],-1)
            rate,raw=wavfile.read(p/'raw.wav');rate2,y=wavfile.read(p/'mix.wav')
            self.assertEqual((rate,rate2),(48000,48000))
            self.assertTrue(np.array_equal(raw,before) and np.array_equal(x,before))
            self.assertEqual(y.shape,x.shape)
            self.assertGreater(float(np.corrcoef(x.ravel(),y.ravel())[0,1]),.99)

    def test_extreme_crest_rejected_without_replacing_master(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);t=np.arange(48000*4)/48000
            v=(.005*np.sin(2*np.pi*440*t)).astype(np.float32)
            v[48000:48096]=.95*np.sin(np.arange(96)*np.pi/12)
            x=np.stack([v,v],axis=1)
            (p/'mix.wav').write_bytes(b'prior approved master')
            with self.assertRaisesRegex(ValueError,'crest factor|dynamics limit|cannot meet'):
                master_linear(p/'raw.wav',p/'mix.wav',x,-14)
            self.assertEqual((p/'mix.wav').read_bytes(),b'prior approved master')
