import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import wave

from production_plan import ROOT, PlanError, compile_plan, compile_project, strict_json


def fixture(name="short"):
    return strict_json(ROOT / "planning" / "examples" / (name + ".json"))


def compile_fixture(f):
    return compile_plan(f["config"], f["story"], f["words"], f["proposal"], {"input/voice.wav": "a"*64})


class ProductionPlanTests(unittest.TestCase):
    def setUp(self):
        self.f = fixture()

    def reject(self, mutate, message):
        mutate(self.f)
        with self.assertRaisesRegex(ValueError, message):
            compile_fixture(self.f)

    def test_short_deterministic_and_exact(self):
        result = compile_fixture(self.f)
        self.assertEqual(result, compile_fixture(copy.deepcopy(self.f)))
        self.assertEqual(result["status"], "INTENT_VALIDATED_NOT_RENDER_READY")
        self.assertEqual((result["format"]["width"], result["format"]["height"]), (1080,1920))
        self.assertEqual(result["format"]["duration"], 12)
        for actual, expected in zip(result["shots"], self.f["story"]["shots"]):
            self.assertEqual((actual["id"], actual["start"], actual["end"]),
                             (expected["id"], expected["start"], expected["end"]))
        self.assertEqual(result["format"]["caption_safe_zone"], [.06,.08,.94,.24])
        self.assertIn("TIMING_UNCERTAIN", [w["code"] for w in result["warnings"]])
        self.assertIn("CUSTOM_IMPLEMENTATION_REQUIRED", [w["code"] for w in result["warnings"]])

    def test_long_multilingual(self):
        f = fixture("long")
        result = compile_fixture(f)
        self.assertEqual(result["format"]["duration"], 90)
        self.assertEqual((result["format"]["width"], result["format"]["height"]), (1920,1080))
        self.assertEqual(result["shots"][0]["captions"][0]["text"], "ماذا لو تضاعفت سرعتك")
        self.assertEqual(result["shots"][0]["captions"][0]["timing"][1], "estimated")
        self.assertEqual(result["format"]["caption_safe_zone"], [.06,.72,.94,.94])

    def test_missing(self):
        self.reject(lambda f: f["proposal"]["shots"][0].pop("camera"), "missing required")

    def test_unknown_property(self):
        self.reject(lambda f: f["proposal"]["shots"][0].update(start=0), "unknown fields")

    def test_duplicate_shot(self):
        self.reject(lambda f: f["proposal"]["shots"][1].update(id="s001"), "duplicate ID")

    def test_shot_order(self):
        self.reject(lambda f: f["proposal"]["shots"].reverse(), "exactly match")

    def test_story_gap(self):
        self.reject(lambda f: f["story"]["shots"][1].update(start=4.1), "gap or overlap")

    def test_unsupported_action(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["actions"][0].update(kind="fly"), "unsupported native action")

    def test_blocked_route(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["route"].update(kind="blocked"), "blocked route")

    def test_bad_target(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["camera"].update(target="missing"), "unknown camera target")

    def test_wrong_target_kind(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["actions"][0].update(kind="sit",target="door"), "requires seat")

    def test_stand_without_sit(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["actions"][0].update(kind="stand"), "without prior sit")

    def test_action_gap(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["actions"][0].update(start=.1), "gap/overlap")

    def test_cue_out_of_bounds(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["sound"][0].update(end=5), "within shot")

    def test_caption_missing_word(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["captions"][0]["words"].pop(), "coverage/order")

    def test_large_caption_index_is_rejected_without_allocating_range(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["captions"][0].update(words=[0,10**30]), "caption references")

    def test_invalid_emphasis(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["captions"][0].update(emphasis=[999]), "invalid emphasis")

    def test_invalid_timing_provenance(self):
        self.reject(lambda f: f["words"]["words"][0].update(timing="guessed"), "Unsupported timing provenance")

    def test_unknown_provenance_flag(self):
        self.f["words"]["words"][0].pop("timing")
        r = compile_fixture(self.f)
        self.assertEqual(r["words"][0]["timing"], "unknown")
        self.assertIn(0, next(w["words"] for w in r["warnings"] if w["code"]=="TIMING_UNCERTAIN"))

    def test_voice_duration(self):
        with self.assertRaisesRegex(PlanError, "narration exceeds"):
            compile_plan(self.f["config"], self.f["story"], self.f["words"], self.f["proposal"], {}, 13)

    def test_wrong_numeric_type(self):
        self.reject(lambda f: f["proposal"]["shots"][0]["actions"][0].update(start=False), "expected number")

    def test_strict_json_duplicate(self):
        with tempfile.TemporaryDirectory() as temp:
            p = Path(temp)/"bad.json"
            p.write_text('{"schema":1,"schema":2}')
            with self.assertRaisesRegex(PlanError, "Duplicate"):
                strict_json(p)

    def test_read_only_cli(self):
        with tempfile.TemporaryDirectory() as temp:
            p = Path(temp)
            for folder in ("input","story","timeline","production"):
                (p/folder).mkdir()
            config = dict(self.f["config"], voiceover="input/voice.wav")
            for path, data in (("config.json",config), ("story/shots.json",self.f["story"]),
                               ("timeline/words.json",self.f["words"]), ("proposal.json",self.f["proposal"])):
                (p/path).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            with wave.open(str(p/"input/voice.wav"),"wb") as f:
                f.setnchannels(1); f.setsampwidth(2); f.setframerate(48000)
                f.writeframes(b"\0\0"*(48000*12))
            (p/"production/state.json").write_text("sentinel; must not be opened or modified")
            before = {str(x.relative_to(p)): x.read_bytes() for x in p.rglob("*") if x.is_file()}
            r = compile_project(p,p/"proposal.json")
            self.assertEqual(r["inputs"]["voice_seconds"], 12)
            command = [sys.executable,str(ROOT/"tools/production_plan.py"),"compile","--project",str(p),"--proposal",str(p/"proposal.json")]
            first = subprocess.run(command,capture_output=True,check=True)
            second = subprocess.run(command,capture_output=True,check=True)
            self.assertEqual(first.stdout, second.stdout)
            self.assertEqual(json.loads(first.stdout),r)
            after = {str(x.relative_to(p)): x.read_bytes() for x in p.rglob("*") if x.is_file()}
            self.assertEqual(before,after)


if __name__ == "__main__":
    unittest.main()
