"""M003: mandatory production plan gate and recovery; real filesystem and manager APIs."""
import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest

from production_manager import (active, approve, authorize, begin, initialize, migrate,
    reject, reopen, status, submit, verify_context, write_production_plan, PLAN_PATH,
    PROPOSAL_PATH, STORYBOARD_REVIEW, PLANNING_CONTRACT)
from production_safety import atomic_json, digest, project_snapshot, read_json, VERSION
from test_mission002 import fixture, advance, make_test_plan, test_proposal, pass_stage, put, run, ROOT


class PlannerGateTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='aitrends-m003-plan-')
        self.addCleanup(self.tmp.cleanup)
        self.p=Path(self.tmp.name)/'project';fixture(self.p)
        self.voice=digest(self.p/'input/voice.wav')

    def current(self):
        return active(status(self.p))

    def enter_storyboard(self):
        advance(self.p,'storyboard')

    def plan(self, proposal=None):
        return make_test_plan(self.p,proposal)

    def pending(self):
        self.enter_storyboard();self.plan()
        return submit(self.p)

    def test_required_plan_and_no_skipping(self):
        initialize(self.p)
        with self.assertRaisesRegex(ValueError,'begin storyboard'): self.plan()
        begin(self.p);pass_stage(self.p);begin(self.p)
        with self.assertRaisesRegex(ValueError,'production-proposal'): submit(self.p)
        with self.assertRaises(ValueError): authorize(self.p,'style')
        with self.assertRaises(ValueError): authorize(self.p,'batch')
        self.assertEqual(self.current()['id'],'storyboard')

    def test_plan_cli_persists_exact_review_without_approval(self):
        self.enter_storyboard()
        proposal=Path(self.tmp.name)/'proposal.json';atomic_json(proposal,test_proposal(self.p))
        cli=str(ROOT/'tools/production_manager.py')
        out=json.loads(run(self.p,sys.executable,cli,'plan','--proposal',str(proposal)).stdout)
        self.assertTrue(out['approval_required']);self.assertEqual(out['sha256'],digest(self.p/PLAN_PATH))
        self.assertEqual(self.current()['status'],'IN_PROGRESS')
        st=submit(self.p)
        self.assertEqual({x['original'] for x in st['review']['files']},set(STORYBOARD_REVIEW))
        for item in st['review']['files']:
            self.assertEqual(digest(self.p/item['path']),digest(self.p/item['original']))
        self.assertEqual(digest(self.p/'input/voice.wav'),self.voice)

    def test_pending_review_blocks_plan_and_render(self):
        st=self.pending();token=st['submission']['token']
        with self.assertRaises(ValueError):self.plan()
        with self.assertRaises(ValueError):authorize(self.p,'style')
        with self.assertRaises(ValueError):approve(self.p,'wrong')
        self.assertEqual(self.current()['submission']['token'],token)
        approve(self.p,token)
        self.assertEqual(self.current()['id'],'style')
        begin(self.p);authorize(self.p,'style')

    def test_stale_plan_rejected_before_submit(self):
        self.enter_storyboard();self.plan()
        data=read_json(self.p/PLAN_PATH);data['shots'][0]['visual']='tampered'
        atomic_json(self.p/PLAN_PATH,data)
        with self.assertRaisesRegex(ValueError,'stale or modified'):submit(self.p)
        self.plan();submit(self.p)

    def test_partial_write_recovery(self):
        self.enter_storyboard();self.plan()
        (self.p/PLAN_PATH).unlink()
        with self.assertRaises(ValueError):submit(self.p)
        attempt=self.current()['attempt']
        self.assertEqual(begin(self.p)['attempt'],attempt)
        self.plan();self.assertEqual(submit(self.p)['status'],'AWAITING_APPROVAL')

    def test_proposal_mismatch_rejected_before_submit(self):
        self.enter_storyboard();self.plan()
        p=read_json(self.p/PROPOSAL_PATH);p['shots'][0]['visual']='new intent'
        atomic_json(self.p/PROPOSAL_PATH,p)
        with self.assertRaisesRegex(ValueError,'stale or modified'):submit(self.p)

    def test_pending_plan_edit_revokes_token(self):
        st=self.pending();token=st['submission']['token']
        p=read_json(self.p/PROPOSAL_PATH);p['shots'][0]['visual']='changed'
        atomic_json(self.p/PROPOSAL_PATH,p)
        with self.assertRaises(ValueError):approve(self.p,token)
        self.assertEqual(self.current()['status'],'INVALIDATED')
        begin(self.p);self.plan(p);new=submit(self.p)
        self.assertNotEqual(token,new['submission']['token'])
        with self.assertRaises(ValueError):approve(self.p,token)

    def test_plan_review_copy_tampering_revokes_token(self):
        st=self.pending();item=next(x for x in st['review']['files'] if x['original']==PLAN_PATH)
        (self.p/item['path']).write_text('{}')
        with self.assertRaises(ValueError):approve(self.p,st['submission']['token'])
        self.assertEqual(self.current()['id'],'storyboard')
        self.assertEqual(self.current()['status'],'INVALIDATED')

    def test_plan_change_invalidates_downstream_context_and_keeps_reviews(self):
        advance(self.p,'batch-002');state=status(self.p)
        first=next(x for x in state['stages'] if x['id']=='batch-001')
        review=self.p/first['review']['files'][0]['path'];hash_before=digest(review)
        ctx=authorize(self.p,'batch')
        p=read_json(self.p/PLAN_PATH);p['shots'][0]['purpose']='changed'
        atomic_json(self.p/PLAN_PATH,p)
        with self.assertRaises(ValueError):verify_context(self.p,ctx)
        self.assertEqual(self.current()['id'],'storyboard')
        self.assertEqual(len(status(self.p)['stages']),2)
        self.assertEqual(digest(review),hash_before)
        self.assertEqual(digest(self.p/'input/voice.wav'),self.voice)

    def test_reject_resume_and_restart_process(self):
        st=self.pending();token=st['submission']['token']
        out=json.loads(run(self.p,sys.executable,str(ROOT/'tools/production_manager.py'),'status').stdout)
        self.assertEqual(out['active']['submission']['token'],token)
        reject(self.p,'Revise visual idea');begin(self.p)
        p=test_proposal(self.p);p['shots'][0]['visual']='revised'
        self.plan(p);new=submit(self.p)
        self.assertNotEqual(token,new['submission']['token'])
        with self.assertRaises(ValueError):approve(self.p,token)
        approve(self.p,new['submission']['token']);self.assertEqual(self.current()['id'],'style')

    def test_same_release_legacy_requires_explicit_migration(self):
        advance(self.p,'style')
        old=read_json(self.p/'production/state.json');old.pop('planning_contract')
        atomic_json(self.p/'production/state.json',old);raw=(self.p/'production/state.json').read_bytes()
        sources=project_snapshot(self.p)
        with self.assertRaisesRegex(ValueError,'planning contract mismatch'):status(self.p)
        with self.assertRaisesRegex(ValueError,'planning contract mismatch'):authorize(self.p,'style')
        result=migrate(self.p);new=status(self.p)
        self.assertEqual(result['status'],'MIGRATED')
        self.assertEqual(new['planning_contract'],PLANNING_CONTRACT)
        self.assertEqual(new['stages'][0],old['stages'][0])
        self.assertEqual(self.current()['id'],'storyboard')
        self.assertEqual(self.current()['status'],'INVALIDATED')
        self.assertEqual((self.p/result['archive']).read_bytes(),raw)
        self.assertEqual(project_snapshot(self.p),sources)
        self.assertEqual(migrate(self.p)['status'],'CURRENT')

    def test_unknown_contract_fails_closed(self):
        initialize(self.p)
        s=read_json(self.p/'production/state.json');s['planning_contract']=99
        atomic_json(self.p/'production/state.json',s)
        with self.assertRaises(ValueError):status(self.p)
        with self.assertRaises(ValueError):migrate(self.p)

    def test_sound_implementation_fields_do_not_invalidate_plan(self):
        advance(self.p,'sound')
        story=read_json(self.p/'story/shots.json');story['shots'][0]['sfx']=[{'at':0,'name':'door_open'}]
        atomic_json(self.p/'story/shots.json',story)
        self.assertEqual(self.current()['id'],'sound')
        self.assertTrue(all(s['status']=='APPROVED' for s in status(self.p)['stages'] if s['id'].startswith('batch-')))

    def test_source_change_requires_recompile(self):
        self.enter_storyboard();self.plan()
        words=read_json(self.p/'timeline/words.json');words['words'][0]['word']='revised'
        atomic_json(self.p/'timeline/words.json',words)
        with self.assertRaisesRegex(ValueError,'stale or modified'):submit(self.p)
        self.plan();submit(self.p)

    def test_camera_route_and_set_consistency(self):
        self.enter_storyboard()
        p=test_proposal(self.p);p['sets'].append(dict(p['sets'][0],id='other'))
        story=read_json(self.p/'story/shots.json');story['shots'][0]['set']='other'
        atomic_json(self.p/'story/shots.json',story)
        with self.assertRaisesRegex(ValueError,'set conflicts'):self.plan(p)
        story['shots'][0].pop('set');atomic_json(self.p/'story/shots.json',story)
        p['shots'][0]['route']['kind']='native-director'
        with self.assertRaisesRegex(ValueError,'Camera V2'):self.plan(p)

    def test_invalid_proposal_preserves_previous_plan(self):
        self.enter_storyboard();self.plan()
        old=(self.p/PLAN_PATH).read_bytes()
        p=test_proposal(self.p);p['shots'][0]['route']['kind']='blocked'
        with self.assertRaises(ValueError):self.plan(p)
        self.assertEqual((self.p/PLAN_PATH).read_bytes(),old)
        submit(self.p)


if __name__=='__main__':unittest.main(verbosity=2)
