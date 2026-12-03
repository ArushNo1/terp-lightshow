# Presentation log

This folder is the running record of what we did as humans that belongs in the final presentation. It is the same idea as a resume log, pointed at the demo instead. Why we keep it is in the [root README](../README.md); when an agent writes to it is in [AGENTS.md](../AGENTS.md).

## Convention

- One file per person: `arush.md`, `rishi.md`, `turo.md`, `ishaan.md`. Only edit your own file. This avoids merge conflicts. Agents write to the file of the human they are assisting.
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
