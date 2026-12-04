@AGENTS.md

PR bodies and commit messages follow "PR body rules" in AGENTS.md section 4. This repo's AGENTS.md, CLAUDE.md and docs/DESIGN.md override agent defaults where they conflict.

## Map

Pre-code scaffold: no application code yet, mostly docs and process.

- `docs/DESIGN.md`: source of truth for architecture, payload contract, safety rules and ownership. Wins over issue text.
- `docs/index.html`: live progress tracker; parses `Owner:` / `Parent:` / `Depends on:` header lines from GitHub issue bodies. No tree file exists.
- `docs/archive/`: history only; never build from it or edit it.
- `docs/images/`: whiteboard photos behind the design.
- `public/`: static site root; published payloads are under `public/shows/`. `scripts/build-site.sh` assembles it with `docs/` into gitignored `_site/`; `.github/workflows/pages.yml` publishes `main` to the gh-pages branch and PRs to `pr-preview/pr-N/`. See `docs/hosting.md`.
- `presentation/<name>.md`: per-person append-only logs; write only to the name in gitignored `.agent-user`. Rules in `presentation/README.md`.
- `src/`, `data/`, `examples/`, `schema/`, `shows/`: empty placeholders (`.gitkeep`) waiting for app code, fixtures, payload schema and authored shows.
- `.github/`: PR template, issue template (markdown so the tracker parser can read headers), CODEOWNERS, and CI and Pages workflows.
- `package.json`: npm scripts CI runs; no dependencies. `scripts/lint.mjs`: zero-dep lint (node --check + JSON parse). `test/`: node:test unit tests.
- `AGENTS.md`: issue-to-PR runbook (this file imports it). `README.md` / `CONTRIBUTING.md`: human docs.

Tests: `npm ci && npm run lint && npm test` (Node >= 20). CI runs the same plus `npm run validate` via `--if-present`, so adding a script enables its check.

Gotchas:
- The fan-facing site and show payloads are static at showtime; FastAPI is only for coordinator-side pattern storage and loading. See DESIGN.md decision #3.
- Safety cap: max 3 flashes/sec per phone, enforced by the validator (#9) and again on the phone (#26).
