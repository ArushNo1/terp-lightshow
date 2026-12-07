@AGENTS.md

PR bodies and commit messages follow "PR body rules" in AGENTS.md section 4. This repo's AGENTS.md, CLAUDE.md and docs/DESIGN.md override agent defaults where they conflict.

## Map

- `docs/DESIGN.md`: source of truth for architecture, payload contract, safety rules and ownership. Wins over issue text.
- `docs/index.html`: live progress tracker; parses `Owner:` / `Parent:` / `Depends on:` header lines from GitHub issue bodies. No tree file exists.
- `docs/archive/`: history only; never build from it or edit it.
- `apps/coordinator/`: React + Vite coordinator UI. `apps/torch-lab/`: phone device test page.
- `backend/`: FastAPI coordinator API (pattern/venue storage only, never show-time). See `docs/coordinator-api.md`.
- `src/lib/`: shared phone runtime (clock, playback, safety, torch, screen flash). `src/patterns/`: pattern generators. `src/sim/`: laptop simulator.
- `public/`: static site root; published payloads are under `public/shows/`. `scripts/build-site.sh` assembles it with `docs/`, apps and examples into gitignored `_site/`; `.github/workflows/pages.yml` publishes `main` to gh-pages and PRs to `pr-preview/pr-N/`. See `docs/hosting.md`.
- `schema/`: payload and show JSON schemas. `data/`: venue data. `shows/`: authored show plans. `examples/`: payload fixtures and manual device-check pages.
- `presentation/<name>.md`: per-person append-only logs; write only to the name in gitignored `.agent-user`. Rules in `presentation/README.md`.
- `scripts/`: build, publish, lint (`lint.mjs`) and validation scripts. `test/`: all node:test unit tests.
- `AGENTS.md`: issue-to-PR runbook (this file imports it). `README.md` / `CONTRIBUTING.md`: human docs.

Tests: `npm ci && npm run lint && npm test` (Node >= 22.12, per package.json engines). CI runs the same plus `npm run validate` via `--if-present`, so adding a script enables its check.

Gotchas:
- The fan-facing site and show payloads are static at showtime; FastAPI is only for coordinator-side pattern storage and loading. See DESIGN.md decision #3.
- Safety cap: max 3 flashes/sec per phone, enforced by the validator (#9) and again on the phone (#26).
