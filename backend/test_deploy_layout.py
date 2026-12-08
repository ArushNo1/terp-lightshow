"""The Vercel api service deploys backend/ flat; build.sh must make the `backend.` imports resolve."""

import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

BACKEND = Path(__file__).resolve().parent
ROOT = BACKEND.parent

CHECK = (
    "from fastapi.testclient import TestClient; import main;"
    "r = TestClient(main.app).get('/api/venues');"
    "assert r.status_code == 200 and r.json(), r.text"
)


class DeployLayoutTest(unittest.TestCase):
    def test_flat_service_root_imports_after_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            service = Path(tmp) / "backend"
            service.mkdir()
            for source in [*BACKEND.glob("*.py"), BACKEND / "build.sh"]:
                shutil.copy(source, service)
            (Path(tmp) / "shows").mkdir()
            shutil.copy(ROOT / "shows" / "venue.json", Path(tmp) / "shows")
            subprocess.run(["sh", "build.sh"], cwd=service, check=True)
            # cwd is the only import root, as at /var/task: the repo root is not on the path.
            done = subprocess.run([sys.executable, "-c", CHECK], cwd=service, capture_output=True, text=True)
            self.assertEqual(done.returncode, 0, done.stderr)


if __name__ == "__main__":
    unittest.main()
