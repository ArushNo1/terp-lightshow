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
apps/plan-editor/     form that downloads a show plan for `npm run publish:show`
apps/sim/             laptop simulator: payload as a seat grid
apps/index.html       site landing page
lib/runtime/          phone-side modules: playback, torch, screen, clock, seat
lib/patterns/         pattern generators (row/col sweep, ripple, snake)
lib/compiler/         plan -> payload compiler and payload validator
shows/venue.json      venue sections and grid sizes
shows/plans/          authored show plans (compiler input)
shows/payloads/       compiled payloads phones download (compiler output)
data/game.json        shared mock game for the phone and coordinator
fixtures/             test payloads
schema/               payload and venue JSON schemas
backend/              FastAPI coordinator API (venue list)
scripts/              build-site.sh (static site into _site/), lint.mjs
test/                 node:test unit tests (`npm test`)
docs/                 DESIGN.md, progress tracker (index.html), whiteboards
presentation/         per-person presentation logs
vercel.json           Vercel services: `site` (`npm run build:site` -> `_site/`) at `/`, `api` (FastAPI in `backend/`) at `/api/`
```

## Run it

Node 22.12 or newer. Run everything from the repository root after `npm ci`.

```sh
# Coordinator UI at http://127.0.0.1:5173/
npm run dev

# Fan mockup at http://127.0.0.1:5174/
npm run dev:mockup

# Coordinator API at http://127.0.0.1:8001/api/venues
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8001

# Whole static site at http://localhost:8000/
npm run build:site
python3 -m http.server -d _site 8000
#   /apps/phone/  /apps/sim/?payload=../../fixtures/ripple-small.json  /apps/plan-editor/  /apps/coordinator/  /app/mockup/

# Publish a show: download a plan from /apps/plan-editor/, save it as
# shows/plans/<id>.plan.json, then compile it to shows/payloads/<id>.json
npm run publish:show -- <id>

# QR code and printable one-page sheet: writes qr.svg, qr.png and qr-sheet.html
# to out/qr/ (gitignored). Print qr-sheet.html from a browser or save it as PDF.
# --show <id> is optional; there is no default URL, pass the deployed site.
npm run make:qr -- https://<deployed-site-url>/ --show <id>

# Checks (CI runs these on every PR)
npm run lint && npm test && npm run build:site && npm run validate
```

The phone needs HTTPS for camera (torch) access. Use a deploy preview or a trusted tunnel, not plain LAN HTTP.

## Deploy

Vercel deploys the repo as one project with two services ([vercel.json](vercel.json)). `site` runs `npm run build:site` and serves `_site/` for every path except `/api/*`. `api` is the FastAPI app in `backend/` (`main:app`); FastAPI sees the full path, so routes keep their `/api` prefix. The api build copies `shows/venue.json` into `backend/` (gitignored) because files outside a service root are not bundled. Run both locally with `vercel dev`. There are no env vars.

The index’s Phone link opens `/app/mockup/`. Both apps load `data/game.json` from the site’s `/data/game.json` URL in local development and in the static build. Edit the file in the repository to change the shared mock game. The phone uses it for section and seat selection. The coordinator uses it in a fresh browser and when you choose **Reset demo**. Coordinator edits stay in browser storage. The previous `/apps/mockup/` URL also serves the mockup.

## How we work

We are graded on applying what we learned, using AI well, and building something cool. Agents do scoped issues with acceptance criteria. A person reviews every PR, and a different model audits code an agent wrote. The [presentation logs](presentation/README.md) record what we decided and caught.
