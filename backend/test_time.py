import time
import unittest

from fastapi.testclient import TestClient

from backend.main import app


class TimeRouteTest(unittest.TestCase):
    def test_returns_integer_epoch_ms_without_auth_and_is_not_cacheable(self):
        before = int(time.time() * 1000)
        with TestClient(app) as client:
            response = client.get("/api/time")
        after = int(time.time() * 1000)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["cache-control"], "no-store")
        body = response.json()
        self.assertEqual(list(body), ["serverMs"])
        self.assertIs(type(body["serverMs"]), int)
        self.assertTrue(before <= body["serverMs"] <= after)
