from backend.testing import ApiTest


class SessionTest(ApiTest):
    def test_create_snapshots_the_venue_sections(self):
        response = self.call("POST", "/api/sessions", {"name": "Classroom demo", "leadTimeS": 15})
        self.assertEqual(response.status_code, 201)
        session = response.json()
        self.assertEqual(session["sections"], {"P": {"label": "Physics Demo Room (5x5)", "rows": 5, "cols": 5}})
        self.assertEqual(session["layout"], {"P": {"row": 0, "col": 0}})
        self.assertEqual((session["state"], session["leadTimeS"], session["activatedAt"]), ("draft", 15, None))
        self.assertEqual(session["joinUrl"], f"/app/mockup/?session={session['id']}")
        self.assertEqual(self.call("GET", f"/api/sessions/{session['id']}").json(), session)
        self.assertEqual(self.call("GET", "/api/sessions").json(), [session])

    def test_several_sections_sit_left_to_right_on_one_grid(self):
        session = self.call("POST", "/api/sessions", {"name": "Two blocks", "sections": ["A", "P"]}).json()
        self.assertEqual(session["layout"], {"A": {"row": 0, "col": 0}, "P": {"row": 0, "col": 20}})
        self.assertEqual(session["leadTimeS"], 120)

    def test_activate_is_idempotent(self):
        session = self.call("POST", "/api/sessions", {"name": "Demo"}).json()
        first = self.call("POST", f"/api/sessions/{session['id']}/activate").json()
        self.assertEqual((first["state"], first["activatedAt"]), ("active", "2026-12-09T23:00:00.000Z"))
        self.now = self.now.replace(hour=23, minute=30)
        self.assertEqual(self.call("POST", f"/api/sessions/{session['id']}/activate").json(), first)

    def test_errors(self):
        for body in ({"name": "x", "sections": ["Z"]}, {"name": "x", "leadTimeS": 30}, {"name": ""}, {"name": "x", "sections": []}):
            response = self.call("POST", "/api/sessions", body)
            self.assertEqual((response.status_code, response.json()["code"]), (422, "invalid_session"), body)
        for method, path in (("GET", "/api/sessions/missing"), ("POST", "/api/sessions/missing/activate")):
            self.assertEqual(self.call(method, path).status_code, 404)
        self.assertEqual(self.call("GET", "/api/sessions", auth=False).status_code, 401)
