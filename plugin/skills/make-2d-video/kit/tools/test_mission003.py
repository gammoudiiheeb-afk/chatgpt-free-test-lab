"""Mission 003 migration and camera evidence regression tests.
Synthetic reports below exercise gate validation, not browser rendering.
"""
import copy
import json
import sys
import tempfile
from pathlib import Path
import unittest

from production_safety import (atomic_json, read_json, digest, project_snapshot,
                               verify_camera_quality, camera_version, VERSION)
from production_manager import (initialize, begin, submit, approve, status, active,
                                migrate, authorize)
from test_mission002 import fixture, advance, pass_stage, put, run, ROOT

RUN_BROWSER='--browser' in sys.argv
if RUN_BROWSER:sys.argv.remove('--browser')


class CameraEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.story={'shots':[{'id':'a','start':0,'end':.5,'camera':{'version':2}},
                             {'id':'b','start':.5,'end':1,'camera':{'version':2}}]}
        self.cam={'schema':'aitrends.camera-quality.v1','scope':'motion','status':'PASS',
                  'issues':[], 'shots':[{'shot_id':i,'required':True,'status':'PASS',
                    'planned_frames':5,'checked_frames':5,'observed_frames':5} for i in ('a','b')]}

    def test_requires_actual_motion_evidence(self):
        for qc in ({},{'camera':{**self.cam,'scope':'sampled'}},{'camera':{**self.cam,'status':'INCOMPLETE'}},
                   {'camera':{**self.cam,'status':'BLOCKED'}}):
            with self.subTest(qc=qc),self.assertRaises(ValueError):verify_camera_quality(qc,self.story,10)

    def test_exact_per_shot_coverage(self):
        for field,value in [('observed_frames',4),('observed_frames',6),('checked_frames',4),('planned_frames',4),('required',False)]:
            cam=copy.deepcopy(self.cam);cam['shots'][1][field]=value
            with self.subTest(field=field,value=value),self.assertRaises(ValueError):verify_camera_quality({'camera':cam},self.story,10)
        duplicate=copy.deepcopy(self.cam);duplicate['shots'].append(duplicate['shots'][0])
        with self.assertRaises(ValueError):verify_camera_quality({'camera':duplicate},self.story,10)

    def test_fatal_geometry_cannot_be_hidden_by_pass_status(self):
        cam=copy.deepcopy(self.cam);cam['issues']=[{'severity':'error','code':'TARGET_CLIPPED'}]
        with self.assertRaises(ValueError):verify_camera_quality({'camera':cam},self.story,10)
        with self.assertRaises(ValueError):verify_camera_quality({'camera':cam},{'shots':[{'id':'legacy','start':0,'end':1}]},10)

    def test_explicit_camera_version_typos_fail(self):
        for value in ('2',True,False,None,0,3):
            with self.subTest(value=value),self.assertRaises(ValueError):camera_version({'camera':{'version':value}})
        self.assertEqual(camera_version({'camera':{'version':2}}),2)
        self.assertEqual(camera_version({'camera':{'version':1}}),1)

    def test_batch_scope_and_legacy_compatibility(self):
        cam=copy.deepcopy(self.cam);cam['shots']=cam['shots'][:1]
        verify_camera_quality({'camera':cam},self.story,10,{'a'})
        with self.assertRaises(ValueError):verify_camera_quality({'camera':cam},self.story,10)
        verify_camera_quality({}, {'shots':[{'id':'legacy','start':0,'end':1}]}, 24)
        for metadata in (None,'medium',2):
            verify_camera_quality({}, {'shots':[{'id':'legacy','start':0,'end':1,'camera':metadata}]}, 24)
        self.cam['status']='REVIEW';self.cam['issues']=[{'severity':'warning','code':'SAFE_AREA_OVERFLOW'}]
        verify_camera_quality({'camera':self.cam},self.story,10)


class MigrationTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='aitrends-m003-');self.addCleanup(self.tmp.cleanup)
        self.p=Path(self.tmp.name)/'project';fixture(self.p)

    def old_state(self):
        f=self.p/'production/state.json';s=read_json(f);s['release']='0.4.0';s.pop('planning_contract',None);atomic_json(f,s);return s,f.read_bytes()

    def test_preserve_approved_intake_restart_storyboard_keep_archive(self):
        advance(self.p,'style')
        old,raw=self.old_state(); sources=project_snapshot(self.p)
        out=migrate(self.p);new=status(self.p)
        self.assertEqual(new['release'],VERSION);self.assertEqual(new['project_id'],old['project_id'])
        self.assertEqual(new['stages'][0],old['stages'][0]);self.assertEqual(active(new)['id'],'storyboard')
        self.assertEqual(active(new)['status'],'INVALIDATED');self.assertEqual((self.p/out['archive']).read_bytes(),raw)
        self.assertEqual(project_snapshot(self.p),sources)
        self.assertEqual(len([x for x in new['history'] if x['action']=='MIGRATE']),1)
        self.assertEqual(migrate(self.p)['status'],'CURRENT')
        self.assertEqual(len(list((self.p/'production/migrations').glob('*.json'))),1)

    def test_pending_old_token_is_revoked(self):
        initialize(self.p);begin(self.p);token=submit(self.p)['submission']['token'];self.old_state()
        migrate(self.p);self.assertEqual(active(status(self.p))['status'],'INVALIDATED')
        with self.assertRaises(ValueError):approve(self.p,token)
        self.assertEqual(active(status(self.p))['id'],'intake')

    def test_previous_camera_candidate_restarts_visual_review(self):
        advance(self.p,'style')
        original=read_json(self.p/'production/state.json')
        original['release']='0.4.1';original.pop('planning_contract',None);atomic_json(self.p/'production/state.json',original)
        sources=project_snapshot(self.p)
        out=migrate(self.p);new=status(self.p)
        self.assertEqual(new['release'],VERSION)
        self.assertEqual(new['project_id'],original['project_id'])
        self.assertEqual(new['stages'][0],original['stages'][0])
        self.assertEqual(active(new)['id'],'storyboard')
        self.assertEqual(active(new)['status'],'INVALIDATED')
        self.assertEqual(read_json(self.p/out['archive']),original)
        self.assertEqual(project_snapshot(self.p),sources)
        self.assertEqual(migrate(self.p)['status'],'CURRENT')

    def test_changed_source_invalidates_earliest_preserved_approval(self):
        advance(self.p,'style');self.old_state()
        (self.p/'input/voice.wav').write_bytes(b'changed input')
        migrate(self.p);self.assertEqual(active(status(self.p))['id'],'intake')
        self.assertEqual(len(status(self.p)['stages']),2)

    def test_previous_delivery_and_visual_reviews_become_stale(self):
        advance(self.p,'batch-001');old,raw=self.old_state()
        reviewed=[self.p/x['path'] for x in old['stages'][2]['review']['files']]
        hashes=[digest(x) for x in reviewed]
        (self.p/'out').mkdir(exist_ok=True)
        atomic_json(self.p/'out/delivery_safety.json',{'status':'PASS','release':'0.4.0'})
        migrate(self.p)
        self.assertEqual(active(status(self.p))['id'],'storyboard')
        self.assertEqual([digest(x) for x in reviewed],hashes)
        self.assertEqual(read_json(self.p/'out/delivery_safety.json')['status'],'STALE')
        with self.assertRaises(ValueError):authorize(self.p,'final')

    def test_unknown_release_and_symlink_archive_refused(self):
        initialize(self.p);s=read_json(self.p/'production/state.json');s['release']='0.0.0';atomic_json(self.p/'production/state.json',s)
        with self.assertRaises(ValueError):migrate(self.p)
        self.assertEqual(read_json(self.p/'production/state.json')['release'],'0.0.0')
        s['release']='0.4.0';atomic_json(self.p/'production/state.json',s)
        (self.p/'production/migrations').symlink_to(self.tmp.name,target_is_directory=True)
        with self.assertRaises(ValueError):migrate(self.p)
        self.assertEqual(read_json(self.p/'production/state.json')['release'],'0.4.0')


@unittest.skipUnless(RUN_BROWSER,'Actual Chromium acceptance requires --browser and working browser dependencies')
class BrowserAcceptanceTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='aitrends-m003-browser-');self.addCleanup(self.tmp.cleanup)
        self.p=Path(self.tmp.name)/'project';fixture(self.p)
        story=read_json(self.p/'story/shots.json')
        for shot in story['shots']:shot['camera']={'version':2}
        put(self.p,'story/shots.json',story)
        for i in (1,2):self.scene(i)

    def scene(self,i,broken=False):
        # A single frame at t=.2 leaves the locked view; the three ordinary
        # pixel-QC sample timestamps miss it. The frame-level gate must stop it.
        keys=[{'t':0,'x':850,'y':450,'width':100,'height':100}]
        if broken:keys += [{'t':.1,'x':850,'y':450,'width':100,'height':100},
                          {'t':.2,'x':2400,'y':450,'width':100,'height':100},
                          {'t':.3,'x':850,'y':450,'width':100,'height':100}]
        spec={'world':{'width':3000,'height':1600},'duration':.5,'mode':'locked',
              'height':700,'from':{'x':900,'y':650},'targets':[{'id':'subject','keyframes':keys}]}
        code="import {registerShot} from '/engine/core.js';\nimport {createCameraPlan,cameraView} from '/engine/cinematic-stage.js';\n"
        code+='const plan=createCameraPlan('+json.dumps(spec)+');\n'
        code+=f"registerShot('s{i}',{{draw(g,t){{cameraView(g,{{plan,t}},()=>{{g.fillStyle='#334b73';g.fillRect(0,0,3000,1600);g.fillStyle='#edbb62';g.fillRect(850,450,100,100);}});}}}});\n"
        put(self.p,f'scenes/batches/batch-{i:03d}/shot.js',code)

    def test_actual_staged_render_preview_and_delivery(self):
        advance(self.p,'final',browser=True)
        run(self.p,'node',str(ROOT/'render.mjs'),'--workers','1','--preset','ultrafast')
        run(self.p,sys.executable,str(ROOT/'audio/mix.py'))
        self.assertIsNone(active(status(self.p)))
        self.assertEqual(read_json(self.p/'out/delivery_safety.json')['status'],'PASS')
        cam=read_json(self.p/'build/visual_quality.json')['camera']
        self.assertEqual(cam['scope'],'motion');self.assertEqual(cam['observed_frames'],10)
        self.assertTrue(all(s['observed_frames']==5 for s in cam['shots']))

    def test_between_sample_camera_error_blocks_batch(self):
        advance(self.p,'batch-001',browser=True);self.scene(1,broken=True)
        result=run(self.p,'node',str(ROOT/'render.mjs'),'--batch-preview','--workers','1',ok=False)
        self.assertIn('Camera framing failure',result.stderr)
        self.assertFalse((self.p/'build/batch_preview.mp4').exists())
        self.assertEqual(active(status(self.p))['status'],'QC_FAILED')


if __name__=='__main__':unittest.main(verbosity=2)
