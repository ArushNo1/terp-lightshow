import json
import os
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

from backend.compiler import compile_remote
from backend.errors import ApiError

PLAN = {"showId": "s", "startUtc": "2027-05-01T18:00:00Z", "endUtc": "2027-05-01T18:00:10Z",
        "steps": [{"pattern": "rowByRow", "offsetMs": 0, "params": {"direction": "down", "stepMs": 800, "onMs": 400}}]}
SECTIONS = {"P": {"label": "Room", "rows": 5, "cols": 5}}


class StubCompiler(BaseHTTPRequestHandler):
    """Answers like compiler/app.mjs: 200 {payload}, 422 {code, message}, or a 500."""

    reply = (200, {"payload": {"version": 2}})
    received = []

    def do_POST(self):
        StubCompiler.received.append((self.path, json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
        status, body = StubCompiler.reply
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *_):
        pass


class CompilerClientTest(unittest.TestCase):
    def setUp(self):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), StubCompiler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        StubCompiler.received = []
        # A binding URL may or may not end in a slash.
        env = mock.patch.dict(os.environ, {"COMPILER_URL": f"http://127.0.0.1:{self.server.server_port}/"})
        env.start()
        self.addCleanup(env.stop)

    def test_posts_plan_and_venue_and_returns_the_payload(self):
        StubCompiler.reply = (200, {"payload": {"version": 2, "showId": "s"}})
        self.assertEqual(compile_remote(PLAN, SECTIONS), {"version": 2, "showId": "s"})
        self.assertEqual(StubCompiler.received, [("/compile", {"plan": PLAN, "venue": {"sections": SECTIONS}})])

    def test_rejected_plan_is_invalid_plan_with_the_message(self):
        StubCompiler.reply = (422, {"code": "invalid_plan", "message": "step 1: bad"})
        with self.assertRaises(ApiError) as raised:
            compile_remote(PLAN, SECTIONS)
        self.assertEqual((raised.exception.status, raised.exception.code, raised.exception.message), (422, "invalid_plan", "step 1: bad"))

    def test_server_errors_unreachable_and_unset_are_compiler_unavailable(self):
        StubCompiler.reply = (500, {})
        cases = [{}, {"COMPILER_URL": "http://127.0.0.1:9/"}, {"COMPILER_URL": ""}]
        for env in cases:
            with mock.patch.dict(os.environ, env), self.assertRaises(ApiError) as raised:
                compile_remote(PLAN, SECTIONS)
            self.assertEqual((raised.exception.status, raised.exception.code), (502, "compiler_unavailable"), env)


@unittest.skipUnless(os.environ.get("COMPILER_URL"), "set COMPILER_URL (npm run dev:compiler) to compile for real")
class RealCompilerTest(unittest.TestCase):
    def test_real_compile_service_returns_25_seats_for_the_room(self):
        payload = compile_remote(PLAN, SECTIONS)
        self.assertEqual(len(payload["seats"]), 25)
