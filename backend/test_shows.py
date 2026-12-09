import json
from datetime import timedelta
from unittest import mock

from backend.compiler import get_compiler
from backend.errors import ApiError
from backend.main import app
from backend.testing import ApiTest

def utc_of(moment):
    return moment.isoformat(timespec="milliseconds").replace("+00:00", "Z")


SWEEP = [{"pattern": "rowByRow", "offsetMs": 0, "params": {"direction": "down", "stepMs": 800, "onMs": 400}}]


class FakeCompiler:
    """Stands in for the compile service: records plans and returns a one-seat payload."""

    def __init__(self):
        self.calls = []
        self.error = None

    def __call__(self, plan, sections):
        self.calls.append((plan, sections))
        if self.error:
            raise self.error
        seats = {"P-0-0": [{"time": 0, "action": "on"}, {"time": 400, "action": "off"}]}
        return {"version": 2, "showId": plan["showId"], "startUtc": plan["startUtc"], "endUtc": plan["endUtc"],
                "sections": {code: {"rows": s["rows"], "cols": s["cols"]} for code, s in sections.items()}, "seats": seats}


class ShowTest(ApiTest):
    def setUp(self):
        super().setUp()
        self.compiler = FakeCompiler()
        app.dependency_overrides[get_compiler] = lambda: self.compiler
        self.session = self.call("POST", "/api/sessions", {"name": "Demo", "leadTimeS": 15}).json()
        self.call("POST", f"/api/sessions/{self.session['id']}/activate")

    def utc(self, minutes, seconds=0):
        return (self.now + timedelta(minutes=minutes, seconds=seconds)).isoformat().replace("+00:00", "Z")

    def create(self, start=10, end=11, session=None, **fields):
        body = {"name": "Opening sweep", "startUtc": self.utc(start), "endUtc": self.utc(end), "steps": SWEEP, **fields}
        return self.call("POST", f"/api/sessions/{(session or self.session)['id']}/shows", body)

    # Drafts and the cutoff (#108)

    def test_create_copies_steps_and_lists_by_start(self):
        preset = self.call("POST", "/api/presets", {"name": "Sweep", "steps": SWEEP}).json()
        late = self.create(start=20, end=21, steps=preset["steps"]).json()
        early = self.create(start=5, end=6).json()
        self.assertEqual((late["state"], late["startUtc"], late["steps"]), ("draft", "2026-12-09T23:20:00.000Z", SWEEP))
        self.call("PATCH", f"/api/presets/{preset['id']}", {"steps": [{**SWEEP[0], "offsetMs": 500}]})
        listed = self.call("GET", f"/api/sessions/{self.session['id']}/shows").json()
        self.assertEqual([show["id"] for show in listed], [early["id"], late["id"]])
        self.assertEqual(listed[1]["steps"], SWEEP, "preset edits do not reach existing shows")

    def test_cutoff_blocks_create_edit_and_delete(self):
        self.assertEqual(self.create(start=0).json(), {"code": "cutoff_passed"})
        self.assertEqual(self.create(start=0, end=1).status_code, 409)
        # Exactly leadTimeS before the start is still allowed.
        self.assertEqual(self.create(start=0, end=1, startUtc=self.utc(0, 15)).status_code, 201)

        show = self.create(start=1, end=2).json()
        # The show starts 60 s from now, so its cutoff (leadTimeS 15) is 45 s from now.
        self.now = self.now + timedelta(seconds=45)  # exactly at the cutoff: still editable
        self.assertEqual(self.call("PATCH", f"/api/shows/{show['id']}", {"name": "Renamed"}).status_code, 200)
        self.now = self.now + timedelta(seconds=1)  # 1 s past the cutoff
        self.assertEqual(self.call("PATCH", f"/api/shows/{show['id']}", {"name": "Late"}).status_code, 409)
        # Moving the start later cannot unlock a frozen draft.
        moved = self.call("PATCH", f"/api/shows/{show['id']}", {"startUtc": self.utc(30), "endUtc": self.utc(31)})
        self.assertEqual(moved.json(), {"code": "cutoff_passed"})
        # A draft can still be deleted past the cutoff.
        self.assertEqual(self.call("DELETE", f"/api/shows/{show['id']}").status_code, 204)

    def test_edit_and_delete_drafts(self):
        show = self.create().json()
        edited = self.call("PATCH", f"/api/shows/{show['id']}", {"endUtc": self.utc(12)}).json()
        self.assertEqual((edited["startUtc"], edited["endUtc"]), (show["startUtc"], "2026-12-09T23:12:00.000Z"))
        self.assertEqual(self.call("PATCH", f"/api/shows/{show['id']}", {"endUtc": self.utc(9)}).json()["code"], "invalid_show")
        self.assertEqual(self.call("DELETE", f"/api/shows/{show['id']}").status_code, 204)
        self.assertEqual(self.call("DELETE", f"/api/shows/{show['id']}").status_code, 404)

    def test_bad_shows_are_422(self):
        for fields in ({"endUtc": None}, {"startUtc": "2026-12-09T23:30:00"}, {"steps": []}, {"name": ""}):
            body = {"name": "x", "startUtc": self.utc(10), "endUtc": self.utc(11), "steps": SWEEP, **fields}
            response = self.call("POST", f"/api/sessions/{self.session['id']}/shows", body)
            self.assertEqual((response.status_code, response.json()["code"]), (422, "invalid_show"), fields)
        self.assertEqual(self.create(start=11, end=10).json()["code"], "invalid_show")
        self.assertEqual(self.create(session={"id": "missing"}).status_code, 404)

    # Preview (#109) and publish (#110)

    def test_preview_compiles_the_draft_against_the_session_grid_without_storing(self):
        show = self.create().json()
        payload = self.call("POST", f"/api/shows/{show['id']}/preview").json()["payload"]
        plan, sections = self.compiler.calls[0]
        self.assertEqual(plan, {"showId": show["id"], "startUtc": show["startUtc"], "endUtc": show["endUtc"],
                                "layout": {"P": {"row": 0, "col": 0}}, "steps": SWEEP})
        self.assertEqual(sections["P"]["rows"], 5)
        self.assertEqual(payload["showId"], show["id"])
        self.assertIsNone(self.db.payloads.find_one({"_id": show["id"]}))

    def test_compiler_errors_pass_through(self):
        show = self.create().json()
        for error, status, code in ((ApiError(422, "invalid_plan", "step 1: bad"), 422, "invalid_plan"),
                                    (ApiError(502, "compiler_unavailable"), 502, "compiler_unavailable")):
            self.compiler.error = error
            for action in ("preview", "publish"):
                response = self.call("POST", f"/api/shows/{show['id']}/{action}")
                self.assertEqual((response.status_code, response.json()["code"]), (status, code))
        self.assertEqual(self.db.shows.find_one({"_id": show["id"]})["state"], "draft")

    def test_publish_stores_the_payload_once_and_locks_the_show(self):
        show = self.create().json()
        published = self.call("POST", f"/api/shows/{show['id']}/publish").json()
        self.assertEqual((published["state"], published["publishedAt"]), ("published", "2026-12-09T23:00:00.000Z"))
        self.assertEqual(self.call("POST", f"/api/shows/{show['id']}/publish").json(), published)
        self.assertEqual(len(self.compiler.calls), 1)
        self.assertEqual(self.db.payloads.count_documents({}), 1)
        for method, body in (("PATCH", {"name": "x"}), ("DELETE", None)):
            self.assertEqual(self.call(method, f"/api/shows/{show['id']}", body).json(), {"code": "published_locked"})
        # Preview of a published show is the stored payload, not a recompile.
        self.call("POST", f"/api/shows/{show['id']}/preview")
        self.assertEqual(len(self.compiler.calls), 1)

    def test_publish_rules(self):
        first = self.create(start=10, end=11).json()
        self.call("POST", f"/api/shows/{first['id']}/publish")
        overlapping = self.create(start=10, end=12, name="Overlap").json()
        self.assertEqual(self.call("POST", f"/api/shows/{overlapping['id']}/publish").json()["code"], "overlap")
        touching = self.create(start=11, end=12).json()
        self.assertEqual(self.call("POST", f"/api/shows/{touching['id']}/publish").status_code, 200)

        draft_session = self.call("POST", "/api/sessions", {"name": "Not active", "leadTimeS": 15}).json()
        idle = self.create(session=draft_session).json()
        self.assertEqual(self.call("POST", f"/api/shows/{idle['id']}/publish").json(), {"code": "session_inactive"})

        late = self.create(start=1, end=2).json()
        self.now = self.now + timedelta(minutes=1)
        self.assertEqual(self.call("POST", f"/api/shows/{late['id']}/publish").json(), {"code": "cutoff_passed"})

    def test_failed_payload_write_leaves_a_draft(self):
        show = self.create().json()
        original = self.db.payloads.insert_one

        def fail(*_args, **_kwargs):
            raise RuntimeError("write failed")

        self.db.payloads.insert_one = fail
        try:
            with self.assertRaises(RuntimeError):
                self.call("POST", f"/api/shows/{show['id']}/publish")
        finally:
            self.db.payloads.insert_one = original
        self.assertEqual(self.db.shows.find_one({"_id": show["id"]})["state"], "draft")
        self.assertEqual(self.call("GET", f"/api/shows/{show['id']}/payload", auth=False).status_code, 404)

    # Unpublish (#157)

    def schedule(self):
        return self.call("GET", f"/api/sessions/{self.session['id']}/schedule", auth=False).json()["shows"]

    def test_unpublish_before_and_during_a_show(self):
        for start, end, mid_show in ((10, 11, False), (1, 3, True)):
            show = self.create(start=start, end=end, name=f"s{start}").json()
            published = self.call("POST", f"/api/shows/{show['id']}/publish").json()
            self.assertTrue(published["payloadVersion"])
            if mid_show:
                self.now = self.now + timedelta(minutes=2)  # past start and cutoff, before end
            before = self.schedule()
            self.assertIn(show["id"], [s["id"] for s in before])
            result = self.call("POST", f"/api/shows/{show['id']}/unpublish")
            self.assertEqual(result.status_code, 200)
            body = result.json()
            self.assertEqual((body["state"], body["publishedAt"], body["payloadVersion"]), ("draft", None, None))
            self.assertEqual(body["updatedAt"], utc_of(self.now))
            self.assertEqual(self.call("GET", f"/api/shows/{show['id']}/payload", auth=False).status_code, 404)
            self.assertNotIn(show["id"], [s["id"] for s in self.schedule()])
            self.assertIsNone(self.db.payloads.find_one({"_id": show["id"]}))

    def test_unpublish_is_idempotent_on_a_draft_and_404s_unknown(self):
        show = self.create().json()
        self.assertEqual(self.call("POST", f"/api/shows/{show['id']}/unpublish").json(), show)
        self.assertEqual(self.call("POST", "/api/shows/missing/unpublish").status_code, 404)

    def test_republish_gets_a_new_payload_url_and_fresh_payload(self):
        show = self.create().json()
        self.call("POST", f"/api/shows/{show['id']}/publish")
        first = self.schedule()[0]["payloadUrl"]
        self.call("POST", f"/api/shows/{show['id']}/unpublish")
        self.call("PATCH", f"/api/shows/{show['id']}", {"name": "Fixed"})
        self.call("POST", f"/api/shows/{show['id']}/publish")
        second = self.schedule()[0]["payloadUrl"]
        self.assertNotEqual(first, second)
        self.assertEqual(len(self.compiler.calls), 2)
        self.assertEqual(self.call("GET", f"/api/shows/{show['id']}/payload?v=anything", auth=False).status_code, 200)

    def test_legacy_published_show_without_a_version_has_a_plain_url(self):
        show = self.create().json()
        self.call("POST", f"/api/shows/{show['id']}/publish")
        self.db.shows.update_one({"_id": show["id"]}, {"$unset": {"payloadVersion": ""}})
        self.assertEqual(self.schedule()[0]["payloadUrl"], f"/api/shows/{show['id']}/payload")

    # Public fan endpoints (#110)

    def test_payload_and_schedule_are_public_and_cached(self):
        draft = self.create(start=20, end=21).json()
        shows = [self.create(start=start, end=start + 1).json() for start in (12, 10)]
        for show in shows:
            self.call("POST", f"/api/shows/{show['id']}/publish")

        response = self.call("GET", f"/api/shows/{shows[0]['id']}/payload", auth=False)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["cache-control"], "public, max-age=31536000, immutable")
        self.assertEqual(response.json()["showId"], shows[0]["id"])
        self.assertEqual(self.call("GET", f"/api/shows/{draft['id']}/payload", auth=False).status_code, 404)

        schedule = self.call("GET", f"/api/sessions/{self.session['id']}/schedule", auth=False)
        self.assertEqual(schedule.headers["cache-control"], "public, s-maxage=5")
        body = schedule.json()
        self.assertEqual(body["session"], {"id": self.session["id"], "name": "Demo", "state": "active"})
        self.assertEqual(body["sections"]["P"]["cols"], 5)
        self.assertEqual([s["id"] for s in body["shows"]], [shows[1]["id"], shows[0]["id"]])
        self.assertEqual(body["shows"][0]["payloadUrl"], f"/api/shows/{shows[1]['id']}/payload?v={self.db.shows.find_one({'_id': shows[1]['id']})['payloadVersion']}")

        # Ended shows drop off the schedule.
        self.now = self.now + timedelta(minutes=11)
        later = self.call("GET", f"/api/sessions/{self.session['id']}/schedule", auth=False).json()
        self.assertEqual([s["id"] for s in later["shows"]], [shows[0]["id"]])
        self.assertEqual(self.call("GET", "/api/sessions/missing/schedule", auth=False).status_code, 404)

    def test_inline_schedule_carries_each_payload_and_plain_schedule_does_not(self):
        draft = self.create(start=20, end=21).json()
        ended = self.create(start=1, end=2).json()
        shows = [self.create(start=start, end=start + 1).json() for start in (12, 10)]
        for show in (ended, *shows):
            self.call("POST", f"/api/shows/{show['id']}/publish")
        self.now = self.now + timedelta(minutes=3)  # `ended` is over, and the cutoff for the rest has not passed

        path = f"/api/sessions/{self.session['id']}/schedule"
        plain = self.call("GET", path, auth=False)
        inline = self.call("GET", path + "?inline=1", auth=False)
        for response in (plain, inline):
            self.assertEqual(response.headers["cache-control"], "public, s-maxage=5")
            self.assertEqual([s["id"] for s in response.json()["shows"]], [shows[1]["id"], shows[0]["id"]])
        self.assertTrue(all("payload" not in show for show in plain.json()["shows"]))
        for show in inline.json()["shows"]:
            served = self.call("GET", show["payloadUrl"], auth=False).json()
            self.assertEqual(show["payload"], served)
        # Everything but the payloads is identical to the plain form.
        self.assertEqual([{k: v for k, v in s.items() if k != "payload"} for s in inline.json()["shows"]], plain.json()["shows"])

    def test_inline_stops_at_the_byte_budget_and_keeps_payload_urls(self):
        shows = [self.create(start=start, end=start + 1).json() for start in (10, 12, 14)]
        for show in shows:
            self.call("POST", f"/api/shows/{show['id']}/publish")
        one = len(json.dumps(self.call("GET", f"/api/shows/{shows[0]['id']}/payload", auth=False).json(), separators=(",", ":")))
        with mock.patch("backend.shows.INLINE_BUDGET_BYTES", one * 2):
            listed = self.call("GET", f"/api/sessions/{self.session['id']}/schedule?inline=1", auth=False).json()["shows"]
        self.assertEqual(["payload" in show for show in listed], [True, True, False])
        self.assertTrue(all(show["payloadUrl"].startswith("/api/shows/") for show in listed))
        with mock.patch("backend.shows.INLINE_BUDGET_BYTES", one - 1):
            listed = self.call("GET", f"/api/sessions/{self.session['id']}/schedule?inline=1", auth=False).json()["shows"]
        self.assertEqual(["payload" in show for show in listed], [False, False, False])

    def test_coordinator_show_routes_need_the_token(self):
        show = self.create().json()
        for method, path in (("GET", f"/api/sessions/{self.session['id']}/shows"), ("POST", f"/api/sessions/{self.session['id']}/shows"),
                             ("PATCH", f"/api/shows/{show['id']}"), ("DELETE", f"/api/shows/{show['id']}"),
                             ("POST", f"/api/shows/{show['id']}/preview"), ("POST", f"/api/shows/{show['id']}/publish"),
                             ("POST", f"/api/shows/{show['id']}/unpublish")):
            self.assertEqual(self.call(method, path, {}, auth=False).status_code, 401, path)
