# Terp Light Show

Every phone in a stadium section becomes one pixel of a light show. An event coordinator schedules a show and picks patterns; fans scan one QR code, tell the site where they sit, and their phones flash in sync to draw ripples and sweeps across the stands. The whole show is one small JSON file downloaded up front, so nothing depends on stadium wifi at showtime.

- **Design (source of truth):** [docs/DESIGN.md](docs/DESIGN.md)
- **Progress:** [docs/index.html](docs/index.html), a dependency-graph tracker built live from the [GitHub issues](https://github.com/ArushNo1/terp-lightshow/issues).
- **Working with a coding agent:** [AGENTS.md](AGENTS.md) (Claude Code reads it through `CLAUDE.md`).

## Team

| Person | GitHub | Focus |
|---|---|---|
| Arush | [@ArushNo1](https://github.com/ArushNo1) | Coordination, ops (repo, CI, hosting, QR codes), venue outreach |
| Rishi | [@rishi-vinod](https://github.com/rishi-vinod) | Hardware: browser torch control, playback, device testing |
| Turo | [@TgTuro4](https://github.com/TgTuro4) | Frontend and fullstack: site, coordinator UI, deploy plumbing |
| Ishaan | | Patterns and coordinator-side pattern tooling |

## Repository layout

```
apps/coordinator/     React + Vite coordinator UI (`npm run dev`)
apps/mockup/          React + Vite fan UI preview (`npm run dev:mockup`)
apps/phone/           phone app: load a payload, pick a seat, flash torch or screen
apps/sim/             laptop simulator: payload as a seat grid
apps/index.html       site landing page
lib/runtime/          phone-side modules: playback, torch, screen, clock, seat
lib/patterns/         pattern generators (row/col sweep, ripple, snake, strobe, morse, frames)
lib/compiler/         plan -> payload compiler and validators (compile.mjs and check-*.mjs have no Node imports; build-show.mjs and validate-payload.mjs are the CLIs)
compiler/             private Node compile service the API calls (POST /compile)
shows/venue.json      venue sections and grid sizes
shows/plans/          authored show plans (compiler input)
shows/payloads/       compiled payloads phones download (compiler output)
shows/presets.json    default coordinator presets (`python -m backend.seed`)
data/game.json        mock game the fan mockup loads
fixtures/             test payloads
schema/               payload and venue JSON schemas
backend/              FastAPI coordinator API on MongoDB (venues, presets, sessions, shows, publish)
scripts/              build-site.sh (static site into _site/), lint.mjs
test/                 node:test unit tests (`npm test`)
docs/                 DESIGN.md, progress tracker (index.html), whiteboards
presentation/         per-person presentation logs
vercel.json           Vercel services: `site` (`npm run build:site` -> `_site/`) at `/`, `api` (FastAPI in `backend/`) at `/api/`
```

## Run it

Node 22.12 or newer. Run everything from the repository root after `npm ci`.

```sh
# Everything below at once, from the working tree, reloading on edits (Ctrl-C stops all).
# Reads MONGODB_URI and COORDINATOR_TOKEN from .env (token defaults to local-dev-token) and uses
# database lightshow-dev (DEV_MONGODB_DB to change), never the deployed one. The static site serves
# the repo root live on 8000 (simulator at /apps/sim/); the compiler runs on lib/ without build.sh.
npm run dev:all

# Coordinator UI at http://127.0.0.1:5173/
npm run dev

# Fan mockup at http://127.0.0.1:5174/
npm run dev:mockup

# Compile service at http://127.0.0.1:8002/compile (the API calls it for preview and publish)
npm run dev:compiler

# Coordinator API at http://127.0.0.1:8001/api/venues
# Needs a MongoDB: a free Atlas cluster, or a local one (mongodb://127.0.0.1:27017).
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
export MONGODB_URI='<connection string>' COORDINATOR_TOKEN='<any secret>' COMPILER_URL='http://127.0.0.1:8002'
.venv/bin/python -m backend.seed      # default presets into an empty database
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
.venv/bin/python -m unittest discover -s backend -t .   # tests use mongomock, no database needed

# Whole static site at http://localhost:8000/
npm run build:site
python3 -m http.server -d _site 8000
#   /apps/phone/  /apps/sim/?payload=../../fixtures/ripple-small.json  /apps/coordinator/  /app/mockup/

# Check a show into the repo: in the coordinator's show editor choose Download plan,
# save it as shows/plans/<id>.plan.json, then compile it to shows/payloads/<id>.json
npm run publish:show -- <id>

# QR code and printable one-page sheet: writes qr.svg, qr.png and qr-sheet.html
# to out/qr/ (gitignored). Print qr-sheet.html from a browser or save it as PDF.
# --show <id> is optional; there is no default URL, pass the deployed site.
npm run make:qr -- https://<deployed-site-url>/ --show <id>

# Checks (CI runs these on every PR, plus the backend tests above)
npm run lint && npm test && npm run build:site && npm run validate
```

The phone needs HTTPS for camera (torch) access. Use a deploy preview or a trusted tunnel, not plain LAN HTTP.

## Deploy

Vercel deploys the repo as one project with three services ([vercel.json](vercel.json)). `site` runs `npm run build:site` and serves `_site/` for every path except `/api/*`. `api` is the FastAPI app in `backend/` (`main:app`); FastAPI sees the full path, so routes keep their `/api` prefix. Vercel deploys `backend/` flat, so the api build (`backend/build.sh`) assembles the `backend` package the imports expect inside `backend/backend/` (gitignored) and copies `shows/venue.json` into it, because files outside a service root are not bundled. `compiler` (Express, `compiler/server.mjs`) has no public route; its build (`compiler/build.sh`) copies `lib/` and `schema/` into the service root, and `api` reaches it through a service binding that injects `COMPILER_URL`. Run them locally with `vercel dev`. Env vars for `api` (set in the Vercel project, never committed): `MONGODB_URI` (MongoDB connection string; the Vercel MongoDB Atlas integration sets it), `MONGODB_DB` (optional, default `terp_lightshow`) and `COORDINATOR_TOKEN` (shared secret the coordinator sends as `Authorization: Bearer`). Run `python -m backend.seed` once against a new database. Contract: [Coordinator API](docs/DESIGN.md#coordinator-api).

The coordinator (`npm run dev`, which proxies `/api` to the local API on port 8001; set `API_ORIGIN` to use another) asks once for the coordinator token, then creates and activates events, edits and publishes shows through the API. Its event QR code links fans to `/app/mockup/?session=<id>`: the fan app (`npm run dev:mockup`, same proxy) loads that session's schedule, the fan picks a section and seat, taps **Turn on my light** (camera torch, or the white-screen fallback), and the phone downloads each published show's payload and plays it at its UTC start. The previous `/apps/mockup/` URL also serves the fan app.
The coordinator (`npm run dev`, which proxies `/api` to the local API on port 8001; set `API_ORIGIN` to use another) asks once for the coordinator token, then creates and activates events, edits and publishes shows through the API. Its event QR code links fans to `/app/mockup/?session=<id>`. The index’s Phone link opens `/app/mockup/`, which still loads the mock game from `data/game.json`. The previous `/apps/mockup/` URL also serves the mockup.

## How we work

We are graded on applying what we learned, using AI well, and building something cool. Agents do scoped issues with acceptance criteria. A person reviews every PR, and a different model audits code an agent wrote. The [presentation logs](presentation/README.md) record what we decided and caught.
