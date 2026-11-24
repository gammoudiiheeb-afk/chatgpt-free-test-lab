"""Offline release regression test for packaged sound bank and action timing."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import numpy as np
from scipy.io import wavfile

HERE=Path(__file__).resolve().parent
KIT=HERE.parent
sys.path.insert(0,str(KIT/'audio'))
import soundbank
from action_audio import action_cues
from audio_gaps import write_report
from production_safety import preflight,make_receipt,atomic_json,VERSION
from test_mission002 import advance,put


class AudioLibraryTests(unittest.TestCase):
    def test_bank_files_and_license_info(self):
        bank=soundbank.BANK
        manifest=json.loads((bank/'manifest.json').read_text(encoding='utf-8'))
        self.assertIn('Original',manifest['provenance'])
        self.assertEqual(len(manifest['clips']),23)
        for name,rec in manifest['clips'].items():
            file=(bank/rec['file']).resolve()
            self.assertEqual(file.parent,bank.resolve())
            self.assertGreater(file.stat().st_size,200)
            self.assertEqual(hashlib.sha256(file.read_bytes()).hexdigest(),rec['sha256'])
            if name in ('cup_pickup','footstep_tile','door_close'):
                x=soundbank.make(name)
                self.assertEqual(x.shape[1],2)
                self.assertGreater(float(np.abs(x).max()),0.05)

    def test_proc_fallback_unmodified(self):
        self.assertEqual(soundbank.make('pop').ndim,2)
        self.assertEqual(soundbank.make('procedural:footstep').ndim,2)
        self.assertRaises(KeyError,soundbank.make,'sample:footstep')
        self.assertRaises(KeyError,soundbank.make,'sample:missing_sound')

    def test_action_cues_and_gaps(self):
        shots=[{'id':'s1','start':2.0,'end':5.0,'actions':[
            {'type':'door.open','at':.4},
            {'type':'walk','start':1.,'end':2.6,'surface':'tile','stepInterval':.4},
            {'type':'cup.pickup','at':2.8},
            {'type':'missing-action','at':1.2}]}]
        cues,gaps=action_cues(shots)
        self.assertEqual(len(cues),6)
        self.assertEqual(len(gaps),1)
        self.assertEqual(cues[0]['t'],2.4)
        self.assertEqual(cues[1]['t'],3.0)
        self.assertEqual(cues[1]['name'],'footstep_tile')
        self.assertEqual(cues[-1]['name'],'cup_pickup')
        self.assertEqual(cues[-1]['t'],4.8)
        self.assertTrue(all(2<=c['t']<5 for c in cues))

    def test_unavailable_surface_reported(self):
        shots=[{'id':'s2','start':0,'end':2,'actions':[{'type':'walk','start':0,'end':1,'surface':'metal'}]}]
        cues,gaps=action_cues(shots)
        self.assertTrue(cues)
        self.assertEqual(cues[0]['name'],'footstep_wood')
        self.assertTrue(any('footstep_metal' in g['missing'] for g in gaps))
        with tempfile.TemporaryDirectory() as d:
            written=write_report(d,gaps)
            self.assertEqual(written['missing_count'],1)
            self.assertTrue((Path(d)/'out/missing_sound_assets.md').is_file())
            self.assertTrue((Path(d)/'out/missing_sound_assets.json').is_file())

    def test_end_to_end_mixer_with_existing_voice(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            for fld in ('input','story','build','out'): (root/fld).mkdir()
            sr=48000
            tm=np.arange(sr*3)/sr
            voice=(0.1*np.sin(2*np.pi*210*tm)).astype(np.float32)
            wavfile.write(root/'input/voice.wav',sr,(voice*32767).astype(np.int16))
            config={'title':'Audio bank test','voiceover':'input/voice.wav','fps':10,'resolution':'720p','music':{'enabled':False},
                    'sfx':{'enabled':True,'gainDb':-5,'autoActions':True},'loudness':-14}
            shots={'duration':3,'shots':[{'id':'s1','start':0,'end':3,'actions':[
                {'type':'door.close','at':.35},
                {'type':'walk','start':.8,'end':2.3,'stepInterval':.42,'surface':'wood'},
                {'type':'cup.pickup','at':2.55},
                {'type':'unknown.place','at':2.75}],
                'sfx':[{'name':'procedural:pop','at':.1,'gain':-17}]}]}
            (root/'config.json').write_text(json.dumps(config))
            (root/'story/shots.json').write_text(json.dumps(shots))
            put(root,'story/bible.md','# Sound regression fixture')
            put(root,'timeline/words.json',{'words':[{'word':'test','start':0,'end':3}]})
            advance(root,'final')
            cmd=['ffmpeg','-y','-hide_banner','-loglevel','error','-f','lavfi','-i',
                 'color=c=black:s=1280x720:r=10','-t','3','-c:v','mpeg4','-q:v','8',
                 str(root/'build/video_silent.mp4')]
            subprocess.run(cmd,check=True,timeout=35)
            # Controlled synthetic fixture; only tests audio/mux, not the browser renderer.
            video=root/'build/video_silent.mp4'
            receipt=make_receipt(root,video,preflight(root),{'status':'PARTIALLY_TESTED','planned_samples':1,'reviewed_samples':1})
            atomic_json(root/'build/render_receipt.json',receipt)
            atomic_json(root/'out/render_safety.json',{'release':VERSION,'status':'PASS','video':str(video.resolve())})
            result=subprocess.run([sys.executable,str(KIT/'audio/mix.py'),'--project',str(root)],
                                  check=True,capture_output=True,text=True,timeout=70)
            self.assertIn('FINAL VIDEO (technical checks PASS',result.stdout)
            self.assertTrue((root/'build/mix.wav').is_file())
            self.assertTrue((root/'out/Audio_bank_test.mp4').is_file())
            report=json.loads((root/'out/missing_sound_assets.json').read_text())
            self.assertEqual(report['missing_count'],1)
            self.assertEqual(report['items'][0]['missing'],'unknown.place')
            timing=json.loads((root/'out/audio_timing_qc.json').read_text())
            self.assertEqual(timing['placed_count'],7)
            self.assertEqual(timing['status'],'REVIEW')
            self.assertEqual(next(c for c in timing['checks'] if c['id']=='perceptual_visual_sync')['status'],'NOT_TESTED')
            self.assertTrue((root/'out/audio_timing_qc.md').is_file())
            rate,wav=wavfile.read(root/'build/mix.wav')
            self.assertEqual(rate,48000)
            self.assertEqual(wav.shape[1],2)
            self.assertGreater(np.abs(wav.astype(np.float64)).mean(),100)
            # Voice is still present in the mixed waveform, not replaced by the effects.
            segment=wav[int(.05*sr):int(.09*sr),0].astype(np.float64)
            ref=voice[int(.05*sr):int(.09*sr)].astype(np.float64)
            self.assertGreater(abs(float(np.corrcoef(segment,ref)[0,1])),0.1)
            probe=subprocess.run(['ffprobe','-v','error','-show_entries','format=duration',
                                  '-of','default=nk=1:nw=1',str(root/'out/Audio_bank_test.mp4')],
                                  capture_output=True,text=True,check=True)
            self.assertGreater(float(probe.stdout.strip()),2.8)


if __name__=='__main__':unittest.main(verbosity=2)
