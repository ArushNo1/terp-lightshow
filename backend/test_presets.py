from datetime import timedelta

from backend.testing import ApiTest

SWEEP = [{"pattern": "rowByRow", "offsetMs": 0, "params": {"direction": "down", "stepMs": 800, "onMs": 400}}]


class PresetTest(ApiTest):
    def create(self, **overrides):
        return self.call("POST", "/api/presets", {"name": "Sweep", "steps": SWEEP, **overrides})

    def test_create_list_patch_delete(self):
        created = self.create()
        self.assertEqual(created.status_code, 201)
        preset = created.json()
        self.assertEqual((preset["name"], preset["steps"]), ("Sweep", SWEEP))
        self.assertEqual(preset["createdAt"], "2026-12-09T23:00:00.000Z")
        self.assertEqual([p["id"] for p in self.call("GET", "/api/presets").json()], [preset["id"]])

        self.now = self.now + timedelta(minutes=5)
        patched = self.call("PATCH", f"/api/presets/{preset['id']}", {"name": "Down sweep"}).json()
        self.assertEqual((patched["name"], patched["steps"]), ("Down sweep", SWEEP))
        self.assertEqual(patched["updatedAt"], "2026-12-09T23:05:00.000Z")
        self.assertEqual(patched["createdAt"], preset["createdAt"])

        self.assertEqual(self.call("DELETE", f"/api/presets/{preset['id']}").status_code, 204)
        self.assertEqual(self.call("GET", "/api/presets").json(), [])

    def test_unknown_ids_are_404(self):
        for method, body in (("PATCH", {"name": "x"}), ("DELETE", None)):
            response = self.call(method, "/api/presets/missing", body)
            self.assertEqual((response.status_code, response.json()), (404, {"code": "not_found"}))

    def test_bad_presets_are_422(self):
        bad_steps = [
            [],
            [{"pattern": "spiral", "offsetMs": 0, "params": {}}],
            [{"pattern": "rowByRow", "offsetMs": -1, "params": {}}],
            [{"pattern": "rowByRow", "offsetMs": 0}],
        ]
        for steps in bad_steps:
            response = self.create(steps=steps)
            self.assertEqual((response.status_code, response.json()["code"]), (422, "invalid_preset"), steps)
        self.assertEqual(self.create(name="  ").json()["code"], "invalid_preset")
        self.assertEqual(self.create(extra=1).json()["code"], "invalid_preset")
        preset = self.create().json()
        response = self.call("PATCH", f"/api/presets/{preset['id']}", {"steps": []})
        self.assertEqual(response.json()["code"], "invalid_preset")
