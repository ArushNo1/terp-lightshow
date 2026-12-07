import json
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from backend.main import app


class VenueRouteTest(unittest.TestCase):
    def test_lists_demo_sections_with_stable_ids_and_grid_dimensions(self):
        repo_root = Path(__file__).resolve().parents[1]
        fixture = json.loads((repo_root / "shows" / "venue.json").read_text(encoding="utf-8"))

        with TestClient(app) as client:
            response = client.get("/api/venues")

        self.assertEqual(response.status_code, 200)
        venues = response.json()
        self.assertEqual([venue["sectionCode"] for venue in venues], sorted(fixture["sections"]))
        for venue in venues:
            code = venue["sectionCode"]
            section = fixture["sections"][code]
            self.assertEqual(venue, {
                "id": f"demo-{code}",
                "name": section["label"],
                "rows": section["rows"],
                "cols": section["cols"],
                "sectionCode": code,
            })
