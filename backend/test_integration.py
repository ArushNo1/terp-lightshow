"""Runs against a real MongoDB only when MONGODB_URI is set; uses and drops a throwaway database."""

import os
import unittest
from uuid import uuid4

from pymongo import MongoClient

from backend.deps import get_db
from backend.main import app
from backend.testing import ApiTest


@unittest.skipUnless(os.environ.get("MONGODB_URI"), "set MONGODB_URI to run against a real MongoDB")
class RealMongoTest(ApiTest):
    def setUp(self):
        super().setUp()
        client = MongoClient(os.environ["MONGODB_URI"], serverSelectionTimeoutMS=5000, tz_aware=True)
        self.db = client[f"terp_lightshow_test_{uuid4().hex[:8]}"]
        app.dependency_overrides[get_db] = lambda: self.db
        self.addCleanup(client.close)
        self.addCleanup(lambda: client.drop_database(self.db.name))

    def test_preset_and_session_round_trip(self):
        steps = [{"pattern": "colByCol", "offsetMs": 0, "params": {"direction": "left", "stepMs": 700, "onMs": 350}}]
        preset = self.call("POST", "/api/presets", {"name": "Left sweep", "steps": steps}).json()
        self.assertEqual(self.call("GET", "/api/presets").json(), [preset])
        session = self.call("POST", "/api/sessions", {"name": "Demo", "leadTimeS": 15}).json()
        self.assertEqual(self.call("POST", f"/api/sessions/{session['id']}/activate").json()["state"], "active")
