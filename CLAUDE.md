@AGENTS.md

## Map

Pre-code scaffold: no application code yet, mostly docs and process.

- `docs/DESIGN.md`: source of truth for architecture, payload contract, safety rules and ownership. Wins over issue text.
- `docs/index.html`: live progress tracker; parses `Owner:` / `Parent:` / `Depends on:` header lines from GitHub issue bodies. No tree file exists.
- `docs/archive/`: history only; never build from it or edit it.
- `docs/images/`: whiteboard photos behind the design.
- `presentation/<name>.md`: per-person append-only logs; write only to the name in gitignored `.agent-user`. Rules in `presentation/README.md`.
- `src/`, `data/`, `examples/`, `schema/`, `scripts/`, `shows/`: empty placeholders (`.gitkeep`) waiting for app code, fixtures, payload schema and scripts.
- `.github/`: PR template, issue template (markdown so the tracker parser can read headers), CODEOWNERS.
- `AGENTS.md`: issue-to-PR runbook (this file imports it). `README.md` / `CONTRIBUTING.md`: human docs.

Tests: none yet; no build or package manager configured at this commit.

Gotchas:
- DESIGN.md and several issues assume static hosting, but the presentation requires React + FastAPI. Raise before stack-level choices.
- Safety cap: max 3 flashes/sec per phone, enforced by the validator (#9) and again on the phone (#26).
