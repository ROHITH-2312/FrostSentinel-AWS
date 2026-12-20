"""Run from backend/src:  python -m unittest discover -s ../tests -v"""
import os
import sys
import unittest
from decimal import Decimal as D

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
import planner as p  # noqa: E402


def forecast(labels=("Cold", "Cold", "Severe", "Severe")):
    names = ["22:00-00:00", "00:00-02:00", "02:00-04:00", "04:00-06:00"]
    return [{"slot": n, "feels_like_c": D(5), "label": l,
             "max_outdoor_hours": p.MAX_OUTDOOR_HOURS[l]} for n, l in zip(names, labels)]


def guards(n=10):
    return [{"guard_id": f"G{i}", "name": f"g{i}", "status": "available"} for i in range(1, n + 1)]


POSTS = [
    {"post_id": "P1", "name": "Main Gate", "exposure": "exposed", "priority": 1},
    {"post_id": "P2", "name": "Parking Gate", "exposure": "exposed", "priority": 2},
    {"post_id": "P3", "name": "Lobby Booth", "exposure": "sheltered", "priority": 3},
    {"post_id": "P4", "name": "CCTV Room", "exposure": "sheltered", "priority": 4},
]


class PlannerTests(unittest.TestCase):
    def plan(self, n=10, labels=("Cold", "Cold", "Severe", "Severe")):
        return p.generate_plan("d", guards(n), POSTS, forecast(labels))

    def test_no_adjacent_outdoor_slots_on_cold_night(self):
        assigned = p.assignments_from_shifts(self.plan())
        for gid, mine in assigned.items():
            for i, e in mine.items():
                self.assertFalse(e == "exposed" and mine.get(i + 1) == "exposed", gid)

    def test_limits_respected(self):
        assigned = p.assignments_from_shifts(self.plan())
        for gid, mine in assigned.items():
            self.assertLessEqual(len(mine), p.MAX_SLOTS_PER_GUARD)
            self.assertLessEqual(p.exposed_hours(assigned, gid), p.MAX_EXPOSED_HOURS)

    def test_everyone_covered_with_ten_guards(self):
        self.assertTrue(all(s["status"] == "assigned" for s in self.plan()))

    def test_replan_changes_only_sick_guards_slots(self):
        shifts = self.plan()
        sick = "G1"
        mine = {s["shift_id"] for s in shifts if s["guard_id"] == sick}
        changes = p.replan_guard(guards(), shifts, forecast(), sick)
        self.assertEqual({c["shift_id"] for c in changes}, mine)
        self.assertTrue(all(c["guard_id"] != sick for c in changes))

    def test_every_guard_has_a_replacement_on_seeded_night(self):
        shifts = self.plan()
        for g in guards():
            changes = p.replan_guard(guards(), shifts, forecast(), g["guard_id"])
            self.assertTrue(all(c["status"] == "assigned" for c in changes), g["guard_id"])

    def test_too_few_guards_gives_uncovered_not_crash(self):
        shifts = self.plan(n=3)
        self.assertTrue(any(s["status"] == "uncovered" for s in shifts))

    def test_normal_night_allows_four_hour_outdoor_stretch_but_never_more(self):
        assigned = p.assignments_from_shifts(self.plan(labels=("Normal",) * 4))
        for gid, mine in assigned.items():
            self.assertLessEqual(p.exposed_hours(assigned, gid), p.MAX_EXPOSED_HOURS)

    def test_alert_message_exposed_with_link(self):
        shift = {"slot": "02:00-04:00", "guard_id": "G1", "guard_name": "Ravi",
                 "post_name": "Main Gate", "exposure": "exposed", "weather_label": "Severe"}
        subject, body = p.alert_message(
            shift, {"feels_like_c": D(4), "max_outdoor_hours": 2}, "Amit",
            app_url="https://example.amplify.app/",
        )
        self.assertTrue(subject.startswith("FrostSentinel:"))
        self.assertIn("Main Gate", subject)
        for text in ("4 C (Severe)", "Max 2h outdoors, then move to a sheltered post.",
                     "covering for Amit", "Open your duty card: https://example.amplify.app/#guard/G1"):
            self.assertIn(text, body)

    def test_alert_message_indoor_without_app_url(self):
        shift = {"slot": "04:00-06:00", "guard_id": "G2", "guard_name": "Amit",
                 "post_name": "Lobby Booth", "exposure": "sheltered", "weather_label": "Cold"}
        subject, body = p.alert_message(shift, {"feels_like_c": D(7), "max_outdoor_hours": 2}, None, app_url="")
        self.assertTrue(subject.startswith("FrostSentinel:"))
        self.assertIn("This is an indoor post, so no outdoor limit applies.", body)
        self.assertNotIn("Open your duty card:", body)
        self.assertNotIn("covering for", body)


if __name__ == "__main__":
    unittest.main()
