"""M007 CC0 pack: hash, license evidence, offline decode and material selection."""
import copy
import hashlib
import json
from pathlib import Path
import sys
import unittest
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'audio'))
import soundbank as bank
from audio_sync_contract import curated_asset,report_events,validate_audio_intent,SCHEMA

class CuratedAudioTests(unittest.TestCase):
    def test_exact_small_library(self):
        clips=json.loads((bank.BANK/'curated-cc0.json').read_text())['clips']
        self.assertEqual(len(clips),8)
        self.assertLess(sum(x['bytes'] for x in clips.values()),100000)
        self.assertEqual(len({x['sha256'] for x in clips.values()}),len(clips))
        for name,meta in clips.items():
            p=bank.BANK/meta['file']
            self.assertEqual(hashlib.sha256(p.read_bytes()).hexdigest(),meta['sha256'])
            self.assertEqual(p.stat().st_size,meta['bytes'])
            self.assertEqual(meta['license'],'CC0-1.0')
            self.assertIn('CC0',(bank.BANK/meta['notice']).read_text())
            self.assertTrue((bank.BANK/meta['source_evidence']).is_file())
            x,trim=bank.curated_sample('sample:'+name)
            self.assertEqual(x.ndim,2);self.assertEqual(x.shape[1],2)
            self.assertTrue(np.isfinite(x).all())
            self.assertGreater(float(np.abs(x).max()),.001)
            self.assertLessEqual(trim,12000)
            self.assertLessEqual(int(np.flatnonzero(np.max(np.abs(x),axis=1)>=np.abs(x).max()*10**(-35/20))[0]),48)
        self.assertNotEqual(clips['cc0_step_wood']['sha256'],clips['cc0_step_concrete']['sha256'])

    def event_fixture(self):
        s={'id':'s1','start':0,'end':1,'route':{'kind':'native-director'},'acting':{'version':2},'camera':{'adaptive':{}},
           'actions':[{'kind':'walk','start':0,'end':1,'contact_material':'wood'}],
           'audio_sync':{'events':[{'id':'step','trigger':'footfall','index':0,'name':'sample:cc0_step_wood','gain_db':-19,'pan':0}]}}
        p={'shots':[s],'format':{'fps':12},'inputs':{'proposal_sha256':'p'}}
        r={'schema':SCHEMA,'status':'PASS','proposal_sha256':'p','fps':12,'observed_frames':12,'shots':[{'id':'s1','start_frame':0,'end_frame':12,'observed_frames':12,'events':[{'rule':'step','trigger':'footfall','index':0,'frame':3,'part':'F'}]}]}
        return p,r

    def test_material_and_event_binding(self):
        p,r=self.event_fixture();validate_audio_intent(p)
        e=report_events(p,[r])[0]
        self.assertEqual((e['frame'],e['sample'],e['contact_material']),(3,12000,'wood'))
        self.assertEqual(e['asset_sha256'],bank.catalog()['cc0_step_wood']['sha256'])
        for name in ['sample:cc0_step_concrete','sample:cc0_step_generic','sample:cc0_door_open','sample:cc0_ui_click','sample:cc0_missing','cc0_step_wood']:
            bad=copy.deepcopy(p);bad['shots'][0]['audio_sync']['events'][0]['name']=name
            with self.assertRaises(ValueError):validate_audio_intent(bad)
        p['shots'][0]['actions'][0].pop('contact_material')
        with self.assertRaisesRegex(ValueError,'contact material'):validate_audio_intent(p)

    def test_missing_contact_is_not_fabricated(self):
        p,r=self.event_fixture();r['shots'][0]['events']=[]
        with self.assertRaisesRegex(ValueError,'missing/duplicate'):report_events(p,[r])
        p['shots'][0]['audio_sync']['events']=[]
        self.assertEqual(report_events(p,[r]),[])

    def test_ui_only_at_explicit_caption_event(self):
        s={'actions':[]}
        for name in ('sample:cc0_ui_click','sample:cc0_ui_confirmation'):
            self.assertEqual(curated_asset(s,{'name':name,'trigger':'caption-start','index':0})['contact_material'],'ui')
            with self.assertRaises(ValueError):curated_asset(s,{'name':name,'trigger':'cut','index':0})
