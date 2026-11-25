"""Exercise the public intake CLI with a real WAV, without rendering production."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import wave

from production_manager import snapshot

KIT = Path(__file__).resolve().parents[1]

class CastProjectTest(unittest.TestCase):
    def test_new_intake_default_and_custom(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            voice = base/'voice.wav'
            with wave.open(str(voice), 'wb') as file:
                file.setparams((1, 2, 24000, 0, 'NONE', 'not compressed'))
                file.writeframes(bytes(48000))
            for name, flags in [('default', []),('custom',['--cast','custom'])]:
                subprocess.run([sys.executable, str(KIT/'tools/new_project.py'), '--name', name,
                    '--voice', str(voice), *flags], cwd=base, check=True, capture_output=True)
                root=base/'projects'/name
                self.assertEqual((root/'input/voiceover.wav').read_bytes(),voice.read_bytes())
                cfg=json.loads((root/'config.json').read_text())
                self.assertEqual(cfg['castProfile'], 'if-invers' if name=='default' else 'custom')
                self.assertEqual((root/'scenes/cast.js').exists(),name=='default')
                self.assertEqual((root/'scenes/cast-roster.js').exists(),name=='default')
            root=base/'projects/default'
            (root/'story/shots.json').write_text('{"shots":[]}')
            original=snapshot(root,{'id':'style'})
            self.assertTrue(original['cast_entry_matches_release'])
            roster=root/'scenes/cast-roster.js'
            roster.write_text("export const SUPPORT_IDS=['friend'];")
            self.assertNotEqual(original['cast_roster'],snapshot(root,{'id':'style'})['cast_roster'])
            (root/'scenes/cast.js').write_text('// replacement')
            self.assertFalse(snapshot(root,{'id':'style'})['cast_entry_matches_release'])
