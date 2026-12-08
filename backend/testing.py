"""Test harness: a fresh mongomock database, a fixed clock and the coordinator token per test."""

import os
import unittest
from datetime import datetime, timezone
from unittest import mock

import mongomock
from fastapi.testclient import TestClient

from backend.deps import get_db, get_now
from backend.main import app

TOKEN = "test-token"
AUTH = {"Authorization": f"Bearer {TOKEN}"}


class ApiTest(unittest.TestCase):
    now = datetime(2026, 12, 9, 23, 0, tzinfo=timezone.utc)

    def setUp(self):
        self.db = mongomock.MongoClient(tz_aware=True).db
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[get_now] = lambda: self.now
        env = mock.patch.dict(os.environ, {"COORDINATOR_TOKEN": TOKEN})
        env.start()
        self.addCleanup(env.stop)
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)

    def call(self, method: str, path: str, body=None, auth=True):
        return self.client.request(method, path, json=body, headers=AUTH if auth else {})
