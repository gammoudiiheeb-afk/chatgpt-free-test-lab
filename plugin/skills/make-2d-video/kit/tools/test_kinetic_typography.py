import unittest
from test_production_plan import fixture, compile_fixture

class KineticIntentTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture()
        self.s=self.f["proposal"]["shots"][0]
        self.s["typography"]={"version":1,"direction":"auto","active_color":"#5DE3FF","max_lines":2}
        self.s["camera"]["adaptive"]={"mode":"follow","lens":"medium","secondary_targets":[],"anchor":{"x":.5,"y":.5},"facing":0,"look_room":0,"join":"cut"}
    def test_compiles_approved_palette_and_direction(self):
        c=self.s["captions"][0];c["word_colors"]=[{"word":c["emphasis"][0],"color":"#FFB94D"}]
        p=compile_fixture(self.f)["shots"][0]
        self.assertEqual(p["typography"]["direction"],"auto")
        self.assertEqual(p["captions"][0]["word_colors"],c["word_colors"])
        self.assertEqual(p["captions"][0]["text"],"What if your speed doubled?")
    def test_missing_adaptive(self):
        self.s["camera"].pop("adaptive")
        with self.assertRaisesRegex(ValueError,"requires adaptive"):compile_fixture(self.f)
    def test_unprotected_cast(self):
        self.s["camera"]["target"]="door"
        with self.assertRaisesRegex(ValueError,"protect every declared cast"):compile_fixture(self.f)
    def test_dark_color(self):
        self.s["typography"]["active_color"]="#222222"
        with self.assertRaisesRegex(ValueError,"contrast"):compile_fixture(self.f)
    def test_invalid_palette(self):
        self.s["captions"][0]["word_colors"]=[{"word":999,"color":"#FFFFFF"}]
        with self.assertRaisesRegex(ValueError,"unique emphasized"):compile_fixture(self.f)
    def test_cross_cut_word(self):
        self.f["words"]["words"][4]["end"]=4.1
        with self.assertRaisesRegex(ValueError,"crosses shot boundary"):compile_fixture(self.f)
    def test_scene_transition(self):
        self.f["story"]["shots"][0]["in"]={"type":"fade"}
        with self.assertRaisesRegex(ValueError,"cut scene transitions"):compile_fixture(self.f)
    def test_captions_disabled(self):
        self.f["story"]["shots"][0]["captions"]=False
        with self.assertRaisesRegex(ValueError,"requires enabled captions"):compile_fixture(self.f)
    def test_overlapping_cues_rejected(self):
        c=self.s["captions"][0];ids=c["words"]
        self.s["captions"]=[{**c,"words":ids[:2],"emphasis":[]},{**c,"words":ids[2:],"emphasis":[]}]
        self.f["words"]["words"][ids[1]]["end"]=self.f["words"]["words"][ids[2]]["start"]+.01
        with self.assertRaisesRegex(ValueError,"cues overlap"):compile_fixture(self.f)
