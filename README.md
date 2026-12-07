# Terp Light Show

Every phone in a stadium section becomes one pixel of a light show. An event coordinator schedules a show and picks patterns; fans scan one QR code, tell the site where they sit, and their phones flash in sync to draw ripples and sweeps across the stands. The whole show is one small JSON file downloaded up front, so nothing depends on stadium wifi at showtime.

- **Live site:** https://arushno1.github.io/terp-lightshow/ (GitHub Pages, deployed from `main`; setup, previews and rollback in [docs/hosting.md](docs/hosting.md))
- **Design (source of truth):** [docs/DESIGN.md](docs/DESIGN.md)
- **Progress:** open [docs/index.html](docs/index.html) for the dependency-graph tracker (green done, purple ready, gray blocked), built live from the GitHub issues.
- **Work items:** [GitHub issues](https://github.com/ArushNo1/terp-lightshow/issues). Each has an owner, a parent, dependencies and acceptance criteria.
- **How to contribute:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Working with a coding agent:** [AGENTS.md](AGENTS.md) (Claude Code also reads it through `CLAUDE.md`)

## Run the coordinator mockup

Requires Node.js 22.12 or later. From the repository root:

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173/`. The React coordinator includes current-show seat check-ins, preset buttons, show editing with UTC times, and event setup. Before a show is created, the overview displays a create-show prompt. A single header button opens the full-page event QR code. Sample data and changes stay in this browser. Backend publication, phone output, and live participation are not connected. Use **Reset demo** to start again with an empty classroom event and the default presets.

`npm run build:coordinator` produces `build/coordinator/`. `sh scripts/build-site.sh` assembles the complete static site, including `/coordinator/`, and works under PR preview subdirectories. `npm run preview:coordinator` serves the production coordinator build locally. See [mockup scope and workflow rules](docs/coordinator-mockup.md).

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
fixtures/             test payloads
schema/               payload, show and venue JSON schemas
backend/              FastAPI coordinator API (venue list)
scripts/              build-site.sh (static site into _site/), lint.mjs
test/                 node:test unit tests (`npm test`)
docs/                 DESIGN.md, progress tracker (index.html), whiteboards
presentation/         per-person presentation logs
vercel.json           Vercel services: `site` (`npm run build:site` -> `_site/`) at `/`, `api` (FastAPI in `backend/`) at `/api/`
```

Browser torch setup and device checks are in [docs/torch.md](docs/torch.md).

## Checks

Needs Node 22.12 or newer.

```
npm ci              # install (uses package-lock.json)
npm run lint        # every .js/.mjs/.cjs file parses, every .json file is valid
npm test            # node --test: runs test/**/*.mjs and **/*.test.mjs
```

CI (`.github/workflows/ci.yml`) runs the same commands on every pull request and on pushes to `main`, including `npm run validate` for the sample show payload (#9). Each step uses `npm run <script> --if-present`, so adding a script to `package.json` turns its check on in CI with no workflow edit. The job times out after 3 minutes.

## Why this repo is run the way it is

We are graded on three things:

1. How we applied what we learned in the bootcamp.
2. How we properly used AI.
3. Whether we built an app that is cool and impressive. Cool does not mean technically complex.

The story we want to tell: we understood the problem, made the decisions, and used AI as a tool we steered and audited. We are not vibecoders. The [presentation log](presentation/README.md) is the evidence.

### Pipeline

```
(problem)
  -> [understand problem] + (chat with AI)
  -> (agent works)
  -> [human in the loop + audit with a second agent]
```

- **Understand problem (human).** We write down what we want and why before any agent touches code. Chatting with AI here is for sharpening the problem, not outsourcing it.
- **Agent works.** Scoped issues with acceptance criteria. Pick the tool and model per task, within our spend limit. Do not use one model for everything.
- **Human in the loop + second-agent audit.** A person reviews every result. A different model than the author reviews the code too. Humans own integration points (schema, timing, QR/section flow).

### Tech debt philosophy

We prioritize a good project and a strong technical foundation over raw speed. We want engineers who can spot and stop debt, not just ship fast.

- Small, reviewable changes. Review per subsystem batch, not never.
- Tests and acceptance criteria before merging agent output.
- Cross-model review on code the agent wrote.
- Log debt we caught (duplicated logic, unclear naming, dead code, hidden coupling, speculative abstraction) and what we did about it.
- Record when we said no to something fast and sloppy.

## Safety note for the demo

The 3 flashes/sec cap protects the person holding the phone. It is not a venue-safety sign-off. Public demos run on the laptop simulator. Physical flash stays off unless event staff have reviewed it.
