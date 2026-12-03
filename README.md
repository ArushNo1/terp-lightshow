# presentation-material

This folder is the running record of what we did as humans that belongs in the final presentation. It is the same idea as a resume log, pointed at the demo instead.

## Why it exists

We are graded on three things:

1. How we applied what we learned in the bootcamp.
2. How we properly used AI.
3. Whether we built an app that is cool and impressive. Cool does not mean technically complex.

The story we want to tell: we understood the problem, made the decisions, and used AI as a tool we steered and audited. We are not vibecoders. This folder is the evidence.

## Pipeline

```
(problem)
  -> [understand problem] + (chat with AI)
  -> (agent works)
  -> [human in the loop + audit with a second agent]
```

- **Understand problem (human).** We write down what we want and why before any agent touches code. Chatting with AI here is for sharpening the problem, not outsourcing it.
- **Agent works.** Scoped issues with acceptance criteria. Pick the tool and model per task, within our spend limit. Do not use one model for everything.
- **Human in the loop + second-agent audit.** A person reviews every result. A different model than the author reviews the code too. Humans own integration points (schema, timing, QR/section flow).

## Tech debt philosophy

We prioritize a good project and a strong technical foundation over raw speed. We want engineers who can spot and stop debt, not just ship fast.

- Small, reviewable changes. Review per subsystem batch, not never.
- Tests and acceptance criteria before merging agent output.
- Cross-model review on code the agent wrote.
- Log debt we caught (duplicated logic, unclear naming, dead code, hidden coupling, speculative abstraction) and what we did about it.
- Record when we said no to something fast and sloppy.

## BEFORE COMMIT DO: documentation and handoff checklist

Every human and agent follows this checklist for each change. Keep documentation current in the same change as the code so the next person can build on it. Before starting a measurable change, capture the baseline described in the Convention below.

- [ ] **Review the change.** Read the relevant issue and [design](docs/DESIGN.md), then inspect `git diff` and `git status`. Keep the change scoped; remove accidental files, dead code, debug output, and secrets.
- [ ] **Update the source of truth.** When behavior, architecture, payload contracts, safety rules, or integration points change, update [docs/DESIGN.md](docs/DESIGN.md). If an issue conflicts with the design, fix the issue as the design doc directs. Document decisions and tradeoffs where the next contributor will find them.
- [ ] **Make the work reproducible.** Update the relevant README or other docs when setup, dependencies, configuration, commands, tests, deployment, or user flows change. Include exact commands and required environment variable names, never secret values. Remove or correct instructions made obsolete by the change.
- [ ] **Record notable work.** Append an entry to the responsible person's file in [`presentation/`](presentation/) using the existing template and conventions below. Only edit your own file; agents should use the file of the human they are assisting, not another teammate's. Skip tiny changes. Record actual evidence, human/AI roles, decisions, debt, and before/after measurements when applicable; never invent results.
- [ ] **Verify and hand off.** Run the relevant available checks and acceptance criteria; record what passed and any failures or checks not run in the handoff or PR. Document known limitations and follow-up work, linking an issue when one exists. Do not claim an unperformed test or review passed.
- [ ] **Check the staged diff.** Stage only intended files, then run `git diff --cached` and confirm the code and documentation agree before committing.

Before merging agent-written code, a human reviews the result and a different model audits it, as described in the Pipeline. Record notable audit findings in the presentation log. If a review or check is still pending, say so in the handoff rather than marking it complete.

## Convention

- One file per person: `arush.md`, `rishi.md`, `turo.md`, `ishaan.md`. Only edit your own file. This avoids merge conflicts.
- Append only. Add a new entry under `## Raw` headed `Update (YYYY-MM-DD):`. Never edit or delete earlier entries. Fix mistakes with a new entry.
- Skip tiny things (typo, config tweak, one-line fix).
- Before changing something measurable (latency, test count, coverage, bundle size, LOC, payload size, error rate), capture a baseline with a cheap command. Measure again after. A before/after pair can't be recovered later.
- Numbers only from real output (git log/diff stats, wc, test runs, benchmarks, CI results) or that you stated. Never estimate or round up. Say how it was measured.
- Phrase entries concretely and technically. Name the real technologies and mechanisms. "Designed a single-JSON-per-show payload with a section-to-on/off timeline so phones play offline" beats "worked on the data format".

## What counts

Log notable work even with no number, written as what you built, decided, or learned:

- **Design decisions**, with the reasoning and the alternatives you weighed.
- **Human vs AI split.** What you kept, what you delegated, and why.
- **Bootcamp concepts applied.** Name the concept and where it showed up.
- **Reviews and audits.** What you reviewed, which second agent or model audited, what it caught.
- **Tech debt caught or prevented.**
- **Pitfalls and challenges.** What went wrong, how you root-caused it, what you changed.
- **Tool and model choices.** Which tool or model for which task, and the cost.
- **New tech** you used for the first time (React, FastAPI, etc.).
- **Things that make the app cool.** Demo moments, UX choices, the "wow".

## Entry template

```
Update (YYYY-MM-DD):
- Type: decision | split | bootcamp | audit | debt | pitfall | tool | metric | wow
- What: one or two concrete sentences.
- Why / alternatives weighed:
- Human vs AI: who did what.
- Evidence / how measured: (command, PR, issue #)
```

## Safety note for the demo

The 3 flashes/sec cap protects the person holding the phone. It is not a venue-safety sign-off. Public demos run on the laptop simulator. Physical flash stays off unless event staff have reviewed it.
