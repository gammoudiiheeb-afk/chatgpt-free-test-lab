import unittest
from test_production_plan import fixture, compile_fixture

def directive():
    return dict(mode="follow",lens="medium",secondary_targets=[],anchor={"x":.5,"y":.5},
                facing=1,look_room=.06,join="cut")

class AdaptiveIntentTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture()
        for s in self.f["proposal"]["shots"]:
            s["camera"]["adaptive"]=directive()
    def test_structured_directive_survives_compile(self):
        p=compile_fixture(self.f)
        self.assertEqual(p["shots"][0]["camera"]["adaptive"]["mode"],"follow")
    def test_unknown_secondary_target_rejected(self):
        self.f["proposal"]["shots"][0]["camera"]["adaptive"]["secondary_targets"]=["missing"]
        with self.assertRaisesRegex(ValueError,"adaptive camera targets"):compile_fixture(self.f)
    def test_caption_safe_anchor_rejected(self):
        self.f["proposal"]["shots"][0]["camera"]["adaptive"]["anchor"]["y"]=.1
        with self.assertRaisesRegex(ValueError,"outside safe frame"):compile_fixture(self.f)
    def test_requires_v2(self):
        self.f["story"]["shots"][0]["camera"]["version"]=1
        with self.assertRaisesRegex(ValueError,"requires storyboard Camera V2"):compile_fixture(self.f)
    def test_match_requires_previous_shared_target(self):
        self.f["proposal"]["shots"][0]["camera"]["adaptive"]["join"]="match"
        with self.assertRaisesRegex(ValueError,"match requires previous"):compile_fixture(self.f)
    def test_valid_matched_join(self):
        a,b=self.f["proposal"]["shots"][:2]
        b["camera"]["target"]=a["camera"]["target"]
        b["camera"]["adaptive"]["join"]="match"
        self.assertEqual(compile_fixture(self.f)["shots"][1]["camera"]["adaptive"]["join"],"match")
