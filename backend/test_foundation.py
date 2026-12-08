import os
import unittest
from unittest import mock

from backend.deps import get_db
from backend.errors import ApiError
from backend.main import app
from backend.seed import seed
from backend.testing import ApiTest


class ErrorShapeTest(ApiTest):
    def test_api_errors_are_a_code_with_an_optional_message(self):
        @app.get("/api/_test/error/{status}")
        def fail(status: int):
            raise ApiError(status, f"reason_{status}", "detail" if status == 422 else None)

        self.addCleanup(lambda: app.router.routes.pop())
        for status in (404, 409):
            response = self.client.get(f"/api/_test/error/{status}")
            self.assertEqual((response.status_code, response.json()), (status, {"code": f"reason_{status}"}))
        response = self.client.get("/api/_test/error/422")
        self.assertEqual(response.json(), {"code": "reason_422", "message": "detail"})

    def test_malformed_json_is_invalid_request(self):
        response = self.client.post("/api/presets", content=b"{", headers={"Authorization": "Bearer test-token", "Content-Type": "application/json"})
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["code"], "invalid_request")


class TokenTest(ApiTest):
    def test_coordinator_routes_need_the_bearer_token(self):
        self.assertEqual(self.call("GET", "/api/presets", auth=False).json(), {"code": "unauthorized"})
        for header in ("Bearer wrong", "test-token", "Basic test-token"):
            response = self.client.get("/api/presets", headers={"Authorization": header})
            self.assertEqual(response.status_code, 401, header)
        self.assertEqual(self.call("GET", "/api/presets").status_code, 200)

    def test_server_without_a_token_refuses_coordinator_calls(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            response = self.call("GET", "/api/presets")
        self.assertEqual((response.status_code, response.json()), (503, {"code": "token_not_configured"}))

    def test_venues_are_public(self):
        self.assertEqual(self.call("GET", "/api/venues", auth=False).status_code, 200)


class DatabaseConfigTest(unittest.TestCase):
    def test_missing_mongodb_uri_is_503(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(ApiError) as raised:
                get_db()
        self.assertEqual((raised.exception.status, raised.exception.code), (503, "database_not_configured"))


class SeedTest(ApiTest):
    def test_seed_adds_the_default_presets_once(self):
        self.assertEqual(seed(self.db, self.now), 6)
        self.assertEqual(seed(self.db, self.now), 0)
        names = [preset["name"] for preset in self.call("GET", "/api/presets").json()]
        self.assertEqual(names, ["Row sweep", "Column sweep", "Ripple", "Snake", "Strobe", "Morse"])
