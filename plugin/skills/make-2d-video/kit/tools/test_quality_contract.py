import copy
import tempfile
import unittest
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from quality_contract import verify_motion_quality,verify_approved_batches,verify_mux,digest,curated_source_evidence,verify_event_placements,verify_sound_files,measure
from audio_sync_contract import curated_catalog
from production_safety import atomic_json

class UnifiedQualityTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.p=Path(self.tmp.name)
        self.s={'id':'s1','start':0,'end':1,'camera':{'version':2,'adaptive':{'mode':'follow'}},'acting':{'version':2}}
        self.story={'shots':[self.s]};self.plan={'shots':[self.s]};atomic_json(self.p/'story/production-plan.json',self.plan)
        self.row={'id':'s1','start_frame':0,'end_frame':12,'observed_frames':12,'required':{'camera':True,'acting':True,'typography':False,'audio':False},
                  'counts':{'camera':12,'acting':12,'typography':0,'audio':0},'motion_sha256':'a'*64}
        self.qc={'status':'PARTIALLY_TESTED','planned_samples':1,'reviewed_samples':1,'quality_contract':{
          'schema':'aitrends.unified-quality.v1','status':'PASS','plan_sha256':digest(self.p/'story/production-plan.json'),
          'fps':12,'frame_range':[0,12],'observed_frames':12,'run_id':'test','shots':[self.row],'artistic_review_required':True}}
    def verify(self,q=None):
        return verify_motion_quality(self.p,self.qc if q is None else q,self.plan,self.story,12,run_id='test')
    def test_valid_and_missing(self):
        self.assertEqual(self.verify()['status'],'PASS')
        q=copy.deepcopy(self.qc);q.pop('quality_contract')
        with self.assertRaisesRegex(ValueError,'missing, stale'):self.verify(q)
    def test_wrong_attempt(self):
        q=copy.deepcopy(self.qc);q['quality_contract']['run_id']='stale'
        with self.assertRaisesRegex(ValueError,'another render attempt'):self.verify(q)
    def test_counts_and_motion_digest(self):
        for key,value in [('counts',{'camera':12,'acting':11,'typography':0,'audio':0}),('motion_sha256',None),('observed_frames',11)]:
            q=copy.deepcopy(self.qc);q['quality_contract']['shots'][0][key]=value
            with self.assertRaises(ValueError):self.verify(q)
    def test_batch_motion_change_and_duplicate(self):
        b=self.p/'batch.json';atomic_json(b,self.qc)
        verify_approved_batches(self.p,self.plan,self.story,12,[b],self.verify())
        changed=copy.deepcopy(self.verify());changed['shots'][0]['motion_sha256']='b'*64
        with self.assertRaisesRegex(ValueError,'motion changed'):verify_approved_batches(self.p,self.plan,self.story,12,[b],changed)
        with self.assertRaisesRegex(ValueError,'coverage/order'):verify_approved_batches(self.p,self.plan,self.story,12,[b,b],self.verify())
    def test_kinetic_evidence_required(self):
        self.s['typography']={'version':1};atomic_json(self.p/'story/production-plan.json',self.plan)
        self.row['required']['typography']=True;self.row['counts']['typography']=12
        self.qc['quality_contract']['plan_sha256']=digest(self.p/'story/production-plan.json')
        with self.assertRaisesRegex(ValueError,'typography coverage'):self.verify()
    def test_mux_identity_shift_and_substitution(self):
        import subprocess
        t=np.arange(48000*3)/48000
        x=(.27*np.sin(2*np.pi*(300*t+90*t*t))*(.7+.3*np.sin(2*np.pi*1.7*t))).astype(np.float32)
        x[:480]*=np.linspace(0,1,480);x[-960:]*=np.linspace(1,0,960)
        v=np.stack([x,x],axis=1);a=self.p/'master.wav';b=self.p/'encoded.m4a'
        wavfile.write(a,48000,v)
        subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-i',str(a),'-c:a','aac','-b:a','192k',str(b)],check=True)
        self.assertEqual(verify_mux(b,a,-14)['status'],'PASS')
        for bad in [np.roll(v,2400,axis=0),-v]:
            f=self.p/'bad.wav';wavfile.write(f,48000,bad)
            with self.assertRaisesRegex(ValueError,'zero lag'):verify_mux(f,a,-14)

    def test_independently_decoded_curated_placement(self):
        name='sample:cc0_step_wood'
        meta=curated_catalog()['cc0_step_wood']
        independent=curated_source_evidence(name,meta['sha256'])
        self.assertEqual(independent['contact_material'],'wood')
        e={'name':name,'sample':4000,'frame':1,'rule':'step','shot':'s1','part':'F',
           'asset_sha256':meta['sha256'],'contact_material':'wood'}
        n=48000
        p={'sample':e['sample'],'samples_written':min(independent['asset_samples'],n-e['sample']),**independent}
        c={**e,'samples_written':p['samples_written'],'source_trim_samples':independent['source_trim_samples']}
        self.assertEqual(verify_event_placements([e],[p],[c],n),1)
        for key,value in [('asset_sha256','0'*64),('contact_material','concrete'),
                          ('source_trim_samples',independent['source_trim_samples']+1),
                          ('asset_samples',independent['asset_samples']+1)]:
            tampered=dict(p,**{key:value})
            with self.assertRaises(ValueError):verify_event_placements([e],[tampered],[c],n)
        with self.assertRaisesRegex(ValueError,'digest mismatch'):
            curated_source_evidence(name,'f'*64)
        with self.assertRaisesRegex(ValueError,'event placement mismatch'):
            verify_event_placements([e],[dict(p,sample=4001)],[c],n)

    def test_narration_and_master_independent_measurement(self):
        t=np.arange(48000*3)/48000
        v=(.27*np.sin(2*np.pi*(300*t+90*t*t))*(.7+.3*np.sin(2*np.pi*1.7*t))).astype(np.float32)
        x=np.stack([v,v],axis=1)
        src=self.p/'source.wav';stem=self.p/'stem.wav';master=self.p/'master.wav'
        for f in (src,stem,master):wavfile.write(f,48000,x)
        state={'voice':{'path':str(src),'samples':len(x)},'mix_samples':len(x)}
        files={'build/mix.wav':master,'build/voice_full.wav':stem}
        plan={'shots':[{'audio_sync':{}}]}
        measured=measure(master,-14)
        report={'audio_sync_master':{**measured,'events':[],'placement':[]},'placed_cues':[]}
        self.assertTrue(verify_sound_files(plan,state,files,report,-14)['decoded_narration_equal'])
        altered=x.copy();altered[1000,0]+=np.float32(.01);wavfile.write(stem,48000,altered)
        with self.assertRaisesRegex(ValueError,'stem differs'):verify_sound_files(plan,state,files,report,-14)
        wavfile.write(stem,48000,x)
        report['audio_sync_master']['measured_lufs']+=.2
        with self.assertRaisesRegex(ValueError,'measurement differs'):verify_sound_files(plan,state,files,report,-14)
