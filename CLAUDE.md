@AGENTS.md

## Map

- **No application code yet.** `src/`, `data/`, `examples/`, `schema/`, `shows/` are placeholders holding a `.gitkeep`; delete it once a folder has real files.
- **Source of truth:** `docs/DESIGN.md`. Issue text loses to it. `docs/archive/` is history only; never build from it.
- **Tracker:** `docs/index.html` is a standalone page. It fetches `https://api.github.com/repos/<REPO>/issues` unauthenticated, parses `Owner:` / `Parent:` / `Depends on:` header lines from issue bodies, and caches the last good response in `localStorage`. No build step, no tree file.
- **Static site:** `public/` is the site root (`index.html` is a placeholder until #16; payloads under `public/shows/`). `scripts/build-site.sh` assembles `public/` + `docs/` (minus archive) into gitignored `_site/`; `.github/workflows/pages.yml` runs it and deploys `main` to GitHub Pages, PRs build only. See `docs/hosting.md`.
- **Process docs:** `AGENTS.md` (agent runbook, imported above), `CONTRIBUTING.md` (humans), `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/work-item.md` (markdown, not issue forms, so the tracker parser keeps working), `.github/CODEOWNERS`.
- **Presentation log:** `presentation/<name>.md`, one per person, append only. `.agent-user` (gitignored) names whose file an agent writes to.
- **Tests:** none exist yet; issues that add code add their commands to README.md.
- **Gotchas:** the presentation requires React + FastAPI while DESIGN.md is static-first (see AGENTS.md section 1). Safety cap: at most 3 flashes/sec per phone, validated and clamped again on the phone.
