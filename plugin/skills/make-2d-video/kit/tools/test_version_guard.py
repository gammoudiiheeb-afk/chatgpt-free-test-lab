"""Release checks for v0.6.0 Version Guard (standard library; optional --legacy archive).

  python tools/test_version_guard.py
  python tools/test_version_guard.py --legacy /path/to/v0.3.4.plugin
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0,str(Path(__file__).resolve().parent))
from version_guard import VERSION, apply_upgrade, plan_upgrade, verify_installed

SOURCE=Path(__file__).resolve().parents[1]
ARG=argparse.ArgumentParser(add_help=False)
ARG.add_argument('--legacy',default=os.environ.get('AITRENDS_V034_PLUGIN'))
OPTS, REMAINDER=ARG.parse_known_args()


def hash_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class ReleaseGuardTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='aitrends-guard-test-')
        self.addCleanup(self.tmp.cleanup)
        self.target=Path(self.tmp.name)/'studio'

    def test_bundled_kit_is_current(self):
        checked=verify_installed(SOURCE)
        self.assertEqual(checked['status'],'PASS',checked['issues'][:3])
        self.assertGreaterEqual(checked['files_tracked'],90)

    def test_clean_install_preserves_existing_projects_and_custom_audio(self):
        voice=self.target/'projects'/'my-video'/'input'/'voiceover.wav'
        voice.parent.mkdir(parents=True)
        voice.write_bytes(b'actual voice file - must never be deleted')
        original=hash_file(voice)
        extra=self.target/'audio'/'custom'/'my-recording.wav'
        extra.parent.mkdir(parents=True)
        extra.write_bytes(b'user asset should survive')
        self.assertEqual(plan_upgrade(SOURCE,self.target)['status'],'UPGRADE_AVAILABLE')
        result=apply_upgrade(SOURCE,self.target)
        self.assertEqual(result['status'],'INSTALLED')
        self.assertEqual(verify_installed(self.target)['status'],'PASS')
        self.assertEqual(hash_file(voice),original)
        self.assertEqual(extra.read_bytes(),b'user asset should survive')
        self.assertEqual(apply_upgrade(SOURCE,self.target)['status'],'CURRENT')

    def test_unrecognized_modification_blocks_and_keeps_voice(self):
        apply_upgrade(SOURCE,self.target)
        p=self.target/'engine'/'styles.js'
        p.write_text(p.read_text()+'\n// my custom palette\n')
        voice=self.target/'projects'/'original'/'input'/'voice.wav'
        voice.parent.mkdir(parents=True)
        voice.write_bytes(b'voice not lost')
        before=hash_file(p)
        plan=plan_upgrade(SOURCE,self.target)
        self.assertEqual(plan['status'],'CONFLICT')
        self.assertIn('engine/styles.js',plan['files']['modified'])
        with self.assertRaises(RuntimeError):apply_upgrade(SOURCE,self.target)
        self.assertEqual(hash_file(p),before)
        self.assertEqual(voice.read_bytes(),b'voice not lost')

    def test_missing_file_and_render_preflight_block(self):
        apply_upgrade(SOURCE,self.target)
        (self.target/'engine'/'rig2d.js').unlink()
        self.assertEqual(verify_installed(self.target)['status'],'FAIL')
        project=self.target/'projects'/'p'
        project.mkdir(parents=True)
        cmd=['node',str(self.target/'render.mjs'),'--project',str(project),'--qc-only']
        if shutil.which('node'):
            outcome=subprocess.run(cmd,capture_output=True,text=True,timeout=20)
            self.assertEqual(outcome.returncode,3,(outcome.stdout+outcome.stderr)[:800])
            self.assertIn('BLOCKED',outcome.stderr)
            report=json.loads((project/'out'/'version_guard.json').read_text())
            self.assertEqual(report['status'],'FAIL')
            self.assertFalse((project/'build').exists())

    def test_renderer_guard_runs_before_managed_module_evaluation(self):
        if not shutil.which('node'):
            self.skipTest('Node.js is required for renderer entrypoint test')
        apply_upgrade(SOURCE,self.target)
        module=self.target/'tools'/'unified_quality.mjs'
        module.write_text("throw new Error('UNVERIFIED_MANAGED_MODULE_EXECUTED');\n"
                          "export function createUnifiedQualityAudit() {}\n", encoding='utf-8')
        project=self.target/'projects'/'p'
        project.mkdir(parents=True)
        outcome=subprocess.run(['node',str(self.target/'render.mjs'),'--project',
                                str(project),'--qc-only'],capture_output=True,text=True,timeout=20)
        self.assertEqual(outcome.returncode,3,(outcome.stdout+outcome.stderr)[:800])
        self.assertIn('BLOCKED',outcome.stderr)
        self.assertNotIn('UNVERIFIED_MANAGED_MODULE_EXECUTED',outcome.stderr)
        report=json.loads((project/'out'/'version_guard.json').read_text())
        self.assertEqual(report['status'],'FAIL')
        self.assertTrue(any(x['path']=='tools/unified_quality.mjs' for x in report['issues']))
        self.assertFalse((project/'build').exists())

    def test_mixer_and_project_creator_block_mixed_install(self):
        apply_upgrade(SOURCE,self.target)
        (self.target/'engine'/'styles.js').write_text('// stale style code\n')
        project=self.target/'projects'/'existing'
        project.mkdir(parents=True)
        mixer=subprocess.run([sys.executable,str(self.target/'audio'/'mix.py'),'--project',str(project)],
                             capture_output=True,text=True,timeout=20)
        self.assertEqual(mixer.returncode,3,mixer.stderr[:500])
        self.assertIn('BLOCKED',mixer.stderr)
        creator=subprocess.run([sys.executable,str(self.target/'tools'/'new_project.py'),
                                '--name','forbidden','--voice','does-not-exist.wav'],
                               cwd=self.target,capture_output=True,text=True,timeout=20)
        self.assertEqual(creator.returncode,3,creator.stderr[:500])
        self.assertFalse((self.target/'projects'/'forbidden').exists())

    def test_upgrade_from_exact_legacy_archive(self):
        if not OPTS.legacy:
            self.skipTest('Pass --legacy an original .plugin archive to test exact upgrade')
        archive=Path(OPTS.legacy)
        self.assertTrue(archive.is_file(),archive)
        prefix='skills/make-2d-video/kit/'
        with zipfile.ZipFile(archive) as z:
            self.target.mkdir(parents=True)
            for item in z.namelist():
                if not item.startswith(prefix) or item.endswith('/'):
                    continue
                rel=item[len(prefix):]
                out=self.target/rel
                out.parent.mkdir(parents=True,exist_ok=True)
                out.write_bytes(z.read(item))
        voice=self.target/'projects'/'existing'/'input'/'narration.wav'
        voice.parent.mkdir(parents=True)
        voice.write_bytes(b'keep original voice')
        old_visual=hash_file(self.target/'engine'/'color-separation.js')
        old_sounds=hash_file(self.target/'audio'/'soundbank'/'door_close.ogg')
        plan=plan_upgrade(SOURCE,self.target)
        self.assertEqual(plan['status'],'UPGRADE_AVAILABLE',plan)
        self.assertEqual(plan['counts']['modified'],0,plan['files']['modified'][:4])
        self.assertEqual(plan['counts']['unsafe'],0)
        applied=apply_upgrade(SOURCE,self.target)
        self.assertEqual(applied['status'],'INSTALLED')
        self.assertEqual(verify_installed(self.target)['status'],'PASS')
        self.assertEqual(hash_file(self.target/'engine'/'color-separation.js'),old_visual)
        self.assertEqual(hash_file(self.target/'audio'/'soundbank'/'door_close.ogg'),old_sounds)
        self.assertEqual(voice.read_bytes(),b'keep original voice')
        self.assertTrue(Path(applied['backup']).exists())


if __name__=='__main__':
    unittest.main(argv=[sys.argv[0]]+REMAINDER,verbosity=2)
