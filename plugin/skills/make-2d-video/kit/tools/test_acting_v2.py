import unittest
from test_production_plan import fixture,compile_fixture

class ActingIntentTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture()
        self.s=self.f["proposal"]["shots"][0]
        self.s["acting"]={"version":2,"initial_pose":"standing"}
    def test_run_supported_only_with_advanced_contract(self):
        self.s["actions"][0]["kind"]="run"
        self.assertEqual(compile_fixture(self.f)["shots"][0]["actions"][0]["kind"],"run")
        self.s.pop("acting")
        with self.assertRaisesRegex(ValueError,"unsupported native action"):compile_fixture(self.f)
    def test_seated_start_requires_seat(self):
        self.s["acting"]["initial_pose"]="seated"
        self.s["actions"][0]["kind"]="stand"
        with self.assertRaisesRegex(ValueError,"requires declared seat"):compile_fixture(self.f)
        self.f["proposal"]["sets"][0]["props"].append({"id":"bench","kind":"seat","description":"Seat"})
        self.s["acting"]["seat"]="bench"
        self.assertEqual(compile_fixture(self.f)["shots"][0]["acting"]["seat"],"bench")
    def test_bag_and_hand_selection(self):
        self.f["proposal"]["sets"][0]["props"].append({"id":"bag","kind":"bag","description":"Bag"})
        self.s["actions"][0].update(kind="handle-prop",target="bag",hand="B")
        self.assertEqual(compile_fixture(self.f)["shots"][0]["actions"][0]["hand"],"B")
    def test_invalid_hand_on_walk(self):
        self.s["actions"][0].update(kind="walk",hand="F")
        with self.assertRaisesRegex(ValueError,"hand selection"):compile_fixture(self.f)
    def test_seated_cannot_run(self):
        self.f["proposal"]["sets"][0]["props"].append({"id":"bench","kind":"seat","description":"Seat"})
        self.s["acting"].update(initial_pose="seated",seat="bench")
        self.s["actions"][0]["kind"]="run"
        with self.assertRaisesRegex(ValueError,"while seated"):compile_fixture(self.f)
