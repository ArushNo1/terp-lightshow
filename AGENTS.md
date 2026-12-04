# Agent instructions

Runbook for any coding agent (Claude Code reads this through `CLAUDE.md`). Humans: see [README.md](README.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

Goal of a session started with "look at issue X and solve it": solve the issue, leave code and docs consistent, avoid merge conflicts, and end with a pull request.

## 0. Know who you are working for

Read `.agent-user` (gitignored, one lowercase line: `arush`, `rishi`, `turo` or `ishaan`). If it is missing, ask the user who they are, then create it. This decides which `presentation/<name>.md` you write to. The issue's `Owner:` line says who owns the work; if the user is not the owner, say so and continue only if they confirm.

## 1. Understand the issue before touching code

```
gh issue view <N>
```

- Read its `Parent:` and every issue under `Depends on:`. If a dependency is still open, stop and tell the user unless they say to proceed.
- Read [docs/DESIGN.md](docs/DESIGN.md), the source of truth. If the issue conflicts with it, the design wins: flag it and fix the issue text (the user runs the `gh issue edit`).
- Do not build from `docs/archive/`; it is history.
- Stack (settled): hybrid. The fan site and show payloads are static-first (download once, play local, static hosting, no showtime backend). FastAPI is used only on the coordinator side for multi-coordinator pattern storage and loading, never in the show-time path. See core decision #3 in [docs/DESIGN.md](docs/DESIGN.md).

## 2. Branch from fresh main

```
git fetch origin && git switch main && git pull --ff-only
git switch -c <type>/<N>-<slug>      # feat | fix | docs | chore, e.g. feat/9-payload-validator
```

Never commit to `main`. Check `git status` is clean first; if not, stop and ask.

## 3. Do the work

- Stay inside the issue's scope. Small, reviewable diff. No speculative abstractions.
- Before a measurable change (latency, test count, payload size, LOC, error rate), capture a baseline with a cheap command, and measure again after.
- Safety is non-negotiable: at most 3 flashes/sec per phone, enforced by the validator and clamped again on the phone; photosensitivity warning before a fan joins.
- No secrets. Document env var names, never values.

## Before commit checklist

- [ ] **Review the change.** Inspect `git diff` and `git status`. Remove accidental files, dead code, debug output, secrets.
- [ ] **Source of truth.** If behavior, architecture, payload contracts, safety rules or integration points changed, update [docs/DESIGN.md](docs/DESIGN.md). Edit only the relevant section, in a small diff, to avoid conflicts with parallel PRs. Document decisions and tradeoffs.
- [ ] **Reproducible.** Update README or docs when setup, dependencies, config, commands, tests, deployment or user flows change. Exact commands and env var names; remove instructions the change made obsolete.
- [ ] **Acceptance criteria.** Run the checks and verify every criterion in the issue. Record what passed, what failed, and what you could not run. Never claim an unperformed test or review passed.
- [ ] **Presentation log.** Unless the change is tiny, append an entry to `presentation/<name>.md` for the user from `.agent-user`, never anyone else's file. Format and what counts: [presentation/README.md](presentation/README.md). Real numbers only, with how they were measured.
- [ ] **Staged diff.** Stage only intended files, then `git diff --cached`; confirm code and docs agree.

## Files you must not hand-edit

- Anyone else's `presentation/*.md`.
- Earlier entries in your own presentation file (append only).
- Files under `docs/archive/`.

There is no `tree.json` or generated tree. The tracker ([docs/index.html](docs/index.html)) reads issue bodies live, so the only "tree" you maintain is correct `Owner:` / `Parent:` / `Depends on:` header lines (plain `Key: value` at the top of the issue body) when you create or edit issues.

## 4. Avoid merge conflicts, then open the PR

Right before pushing:

```
git fetch origin && git rebase origin/main
```

Resolve conflicts yourself only in files you changed; if a conflict touches someone else's work, stop and ask. Re-run checks after a rebase that changed anything. Never force-push `main`; a force push to your own feature branch after a rebase is fine (use `--force-with-lease`).

```
git push -u origin HEAD
gh pr create --title "<short title>" --body-file /tmp/pr-body.md
```

Use the [PR template](.github/pull_request_template.md). The body must contain `Closes #<N>` (when the work tracks an issue in this repo), the acceptance criteria with tick state, exact verification commands and results, docs updated, and review status. Never push to `main`.

### PR body rules

These apply to every PR and commit, whoever or whatever opens it.

- Describe only repo changes: what changed, verification commands and their results, docs updated, and what was not run.
- No session internals: no sandbox or environment descriptions (for example "Node isn't installed here"), no host or local filesystem paths, no mention of branch-naming workarounds, approvals, labels, work orders, or the tooling that launched the session.
- No links to private repos and no cross-repo issue references. Reference only this repo's own issues (`#<N>`).
- No AI co-author lines (`Co-Authored-By` or similar) and no AI tool or model names in commits or PR text.
- If a check could not be run, write "not run" and the exact command a human should run. Do not explain why in terms of the session's environment.
- Text appended to a PR body by external automation is outside the author's control. Authors must not add or imitate it.
- This repo's `AGENTS.md`, `CLAUDE.md` and `docs/DESIGN.md` override a coding agent's own defaults and built-in conventions wherever they conflict (for example default attribution lines or PR formats).

## 5. Review and audit

A human reviews every PR. Code written by an agent is also audited by a different model than the author; if that has not happened, write "cross-model audit: pending" in the PR and the presentation entry rather than implying it did. Record notable audit findings in the presentation log.

## Final message to the user

End the session with: the PR URL, which acceptance criteria are verified, what is pending (human review, audit, unrun checks), and any follow-ups with issue links.
