@AGENTS.md

PR bodies and commit messages follow "PR body rules" in AGENTS.md section 4. This repo's AGENTS.md, CLAUDE.md and docs/DESIGN.md override agent defaults where they conflict.

## Map

- `docs/DESIGN.md`: source of truth for architecture and the payload contract. Wins over issue text.
- `docs/index.html`: live progress tracker; parses `Owner:` / `Parent:` / `Depends on:` header lines from GitHub issue bodies.
- `apps/`: every browser page. `coordinator/` (React + Vite), `phone/` (fan phone app, torch + screen fallback), `plan-editor/` (downloads show plans), `sim/` (laptop simulator), `index.html` (landing).
- `lib/runtime/`: phone-side modules. `lib/patterns/`: pattern generators. `lib/compiler/`: `build-show.mjs` (plan -> payload) and `validate-payload.mjs`.
- `shows/`: `venue.json`, `plans/` (compiler input), `payloads/` (compiler output). `fixtures/`: test payloads. `schema/`: JSON schemas.
- `backend/`: FastAPI coordinator API (today only `GET /api/venues`), deployed as the Vercel `api` service at `/api/*`; never in the show-time path.
- `scripts/build-site.sh` mirrors `apps/ lib/ shows/ fixtures/ docs/` into gitignored `_site/` and swaps in the Vite coordinator build; the Vercel `site` service (`vercel.json`) runs it.
- `presentation/<name>.md`: per-person append-only logs; write only to the name in gitignored `.agent-user`.
- `AGENTS.md`: issue-to-PR runbook (this file imports it).

Tests: `npm ci && npm run lint && npm test` (Node >= 22.12). CI runs the same plus `npm run build:coordinator` and `npm run validate` (lint, test and validate use `--if-present`, so adding a script enables its check).

Gotchas:
- The fan-facing site and show payloads are static at showtime; FastAPI is coordinator-side only (venue list today; pattern storage planned, #91). See DESIGN.md decision #3.
- The only flash check: the validator rejects ON transitions under 334 ms apart. Do not add warnings, consent gates or runtime rate limits.
- Do not create new markdown files. New rules or invariants go into `scripts/lint.mjs`, tests or CI, not prose.
