@AGENTS.md

PR bodies and commit messages follow "PR body rules" in AGENTS.md section 4. This repo's AGENTS.md, CLAUDE.md and docs/DESIGN.md override agent defaults where they conflict.

## Map

Pre-code stage: the repo is docs, process and empty placeholder folders. No build, no package manifest, no test suite yet.

- `docs/DESIGN.md`: source of truth for the design (payload, seat model, timing, safety). Issues and code follow it.
- `docs/index.html`: standalone progress tracker page; reads GitHub issues live and parses the `Owner:` / `Parent:` / `Depends on:` header lines. No build step; open it in a browser.
- `docs/archive/`: superseded docs, history only. Do not edit or build from it.
- `docs/images/`: whiteboard photos referenced by DESIGN.md.
- `AGENTS.md`: agent runbook (branching, checklist, PR rules). `CONTRIBUTING.md`: the human flow. `README.md`: overview and layout.
- `presentation/<name>.md`: per-person append-only logs; format in `presentation/README.md`. Write only to the file named in `.agent-user`.
- `.github/`: PR template, work-item issue template, CODEOWNERS.
- `src/`, `data/`, `examples/`, `schema/`, `scripts/`, `shows/`: empty placeholders (`.gitkeep` only).

Tests: none yet. Verify doc changes by reading `git diff`.

Gotchas:
- `.agent-user` is gitignored and must never be committed.
- `.gitignore` is a Next.js template; it does not mean a Next.js app exists.
- Issue numbers referenced in DESIGN.md (#6, #7, #9, ...) are this repo's issues.
