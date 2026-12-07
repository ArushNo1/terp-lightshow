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
apps/coordinator/     coordinator web app (React + Vite: `npm run dev`)
apps/torch-lab/       phone torch/fallback device test page
backend/              FastAPI coordinator API, never in the show-time path (docs/coordinator-api.md)
src/lib/              shared phone runtime: clock, playback, safety, torch, screen flash, seat
src/patterns/         pattern generators (ripple, snake, sweeps)
src/sim/              laptop show simulator, published at /sim/
public/               static site root; public/shows/ holds published payloads
schema/               show and payload JSON schemas
data/                 venue data and its schema
shows/                authored show plans
examples/             payload fixtures and manual device-check pages (*.html)
scripts/              build, publish, lint and validation scripts
test/                 unit tests, run by `npm test`
docs/DESIGN.md        design and source of truth
docs/index.html       progress tracker (reads issues live from GitHub)
docs/archive/         superseded docs, history only
docs/images/          whiteboards
presentation/         per-person presentation log (see presentation/README.md)
.github/              PR/issue templates, CODEOWNERS, CI and Pages workflows
AGENTS.md             instructions for coding agents
CONTRIBUTING.md       human contribution flow
LICENSE               MIT
.agent-user           gitignored, one line: whose presentation log agents write to
```

Browser torch setup and device checks are in [docs/torch.md](docs/torch.md).

## Checks

Needs Node 20 or newer. There are no npm dependencies yet.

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
