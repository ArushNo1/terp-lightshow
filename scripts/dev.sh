#!/usr/bin/env bash
# Run the whole stack from the working tree, reloading on edits:
#   coordinator  http://127.0.0.1:5173/  (Vite, HMR)
#   fan app      http://127.0.0.1:5174/  (Vite, HMR)
#   static site  http://127.0.0.1:8000/  (repo root: apps/sim/, apps/phone/, shows/, lib/)
#   API          http://127.0.0.1:8001/api  (uvicorn --reload)
#   compiler     http://127.0.0.1:8002/compile  (node --watch on lib/ and schema/)
# Reads .env (MONGODB_URI, COORDINATOR_TOKEN). MONGODB_DB defaults to lightshow-dev so dev data stays
# out of the deployed database (DEV_MONGODB_DB picks another); COORDINATOR_TOKEN defaults to
# local-dev-token. Ctrl-C stops all.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then set -a; . ./.env; set +a; fi
token_note="the COORDINATOR_TOKEN from your environment or .env"
[ -n "${COORDINATOR_TOKEN:-}" ] || token_note="local-dev-token"
export MONGODB_DB="${DEV_MONGODB_DB:-lightshow-dev}"
export COORDINATOR_TOKEN="${COORDINATOR_TOKEN:-local-dev-token}"
export COMPILER_URL="http://127.0.0.1:8002"
if [ -z "${MONGODB_URI:-}" ]; then
  echo "dev: MONGODB_URI is not set (put it in .env, or export it)" >&2
  exit 1
fi

busy=""
for port in 5173 5174 8000 8001 8002; do
  pid=$(lsof -ti "tcp:$port" -sTCP:LISTEN 2>/dev/null | head -1 || true)
  if [ -n "$pid" ]; then busy="$busy  port $port: pid $pid ($(ps -o comm= -p "$pid"))\n"; fi
done
if [ -n "$busy" ]; then
  printf "dev: ports already in use; stop these first:\n$busy" >&2
  exit 1
fi

PY=.venv/bin/python
[ -x "$PY" ] || PY=python3
[ -d node_modules ] || npm ci
[ -d compiler/node_modules ] || npm ci --prefix compiler

# Prefix each service's output with its name; stop every child on exit.
run() {
  local name=$1; shift
  ("$@" 2>&1 | awk -v p="[$name] " '{ print p $0; fflush() }') &
}
trap 'trap - EXIT INT TERM; kill 0 2>/dev/null; wait 2>/dev/null' EXIT INT TERM

"$PY" -m backend.seed | sed 's/^/[seed] /'
run compiler node --watch-path=lib --watch-path=schema --watch-path=compiler scripts/dev-compiler.mjs
run api "$PY" -m uvicorn backend.main:app --host 127.0.0.1 --port 8001 --reload --reload-dir backend
run coord npx vite --config apps/coordinator/vite.config.mjs
run fan npx vite --config apps/mockup/vite.config.mjs
run static "$PY" -m http.server --bind 127.0.0.1 --directory . 8000

cat <<EOF
[dev] coordinator  http://127.0.0.1:5173/   (token: $token_note)
[dev] fan app      http://127.0.0.1:5174/
[dev] simulator    http://127.0.0.1:8000/apps/sim/?payload=/shows/payloads/physics-demo.json
[dev] API          http://127.0.0.1:8001/api   database: $MONGODB_DB
[dev] Ctrl-C stops everything
EOF
wait
