# Contributing

Work is tracked as GitHub issues. Pick one you own (the `Owner:` line), or ask the owner. Humans and coding agents follow the same flow; the agent runbook is in [AGENTS.md](AGENTS.md).

## Flow

1. Read the issue, its parent, and everything under `Depends on:`. Do not start an issue whose dependencies are still open without agreeing it with the owner.
2. Read [docs/DESIGN.md](docs/DESIGN.md). If the issue and the design disagree, the design wins; fix the issue.
3. Branch from fresh `main`: `git switch main && git pull && git switch -c <type>/<issue#>-<slug>` (types: `feat`, `fix`, `docs`, `chore`). Example: `feat/9-payload-validator`.
4. Keep the change small and scoped to the issue.
5. Before committing, finish the [pre-commit checklist](AGENTS.md#before-commit-checklist). Docs are updated in the same PR as the code.
6. Rebase on `main` right before opening the PR, then open it with `Closes #<issue>` in the body. The [PR template](.github/pull_request_template.md) lists what reviewers need.
7. A human reviews, and a different model than the author audits agent-written code. Merge to `main` only after both, or say in the PR what is still pending.

## Rules of thumb

- Never push to `main`. Open a PR.
- No secrets in the repo. Name env vars in docs, never their values.
- Do not claim a test or review passed unless it ran.
- Safety work (the 3 flashes/sec cap, the photosensitivity warning) is never "fix later".

## Issue format

Issues carry three header lines, because the progress tracker parses them:

```
Owner: <name or "A + B">
Parent: #<issue> | none
Depends on: #<issue>, #<issue> | none
```

Use the "Work item" issue template, which has these lines pre-filled. Keep them as plain `Key: value` lines at the top of the body (not form headings), or the tracker will not see the issue.
