# Arush: presentation material

**Role:** coordinator and plumber, outreach. Owns how the pieces connect, the issue tree, and the docs.

## Raw

Update (2026-12-02):
- Type: decision
- What: Whiteboard design settled by the team. One QR code per event. The user enters a section code and taps their seat on a rectangle seat map. Each show is one small JSON payload containing a section -> on/off timeline. Shows start at pre-scheduled times, so phones play offline with no live sync.
- Why / alternatives weighed: A live-streamed sync would need a server and a good connection in a crowded venue. Pre-scheduled starts with a tiny payload need neither. (Fill in any other options the team actually weighed.)
- Human vs AI: humans made these calls on the whiteboard before any agent work.
- Evidence: whiteboard photos (full resolution) in docs/images of the repo.

Update (2026-12-02):
- Type: decision
- What: Torch output goes through Rishi's iOS app, with a screen-flash fallback when the torch is not available.
- Why / alternatives weighed: Torch is the more impressive effect, but it depends on the native app. The screen fallback keeps the show working for anyone without it.
- Human vs AI: human decision, hardware owner is Rishi.

Update (2026-12-02):
- Type: decision
- What: Photosensitivity safety. Flash rate is capped at 3 flashes/sec and the app shows a photosensitivity warning. We treat the cap as protection for the person holding the phone, not as a venue-safety sign-off. The public demo runs on the laptop simulator. Physical flash and the off-schedule flash button (issue #42) stay out of anything public unless event staff have reviewed it.
- Why: The WCAG three-flashes criterion is written for web content. Synchronized bright torches across a venue are different, and bystanders cannot opt out.
- Human vs AI: the agent raised the concern; the humans decide the demo plan.

Update (2026-12-02):
- Type: split
- What: The 44-issue decomposition. The team specified intent and every load-bearing decision (QR flow, section codes, payload shape, who owns what). The agent then decomposed that into a 44-issue tree with dependency order, owners and acceptance criteria. Humans decide, agent decomposes. We review the results against criteria we agreed to.
- Why: The agency is in the decisions that constrain the issues, not in typing them up. Be honest in the talk: the agent did the splitting and refining; we set the intent.
- Evidence: docs/issue-tree.md and tree.json in the repo (44 issues, counted from the delivered tree).

Update (2026-12-02):
- Type: decision
- What: Presentation requirement is React and FastAPI. The first tree and docs were written static-first, so they need a stack pass. Offline playback stays. FastAPI owns the payload and coordination side.
- Human vs AI: human requirement; revision pending his go-ahead.

Update (2026-12-02):
- Type: decision (process)
- What: Model and tool routing plan. Mechanical issues (scaffold, fixtures, simple screens) go to cheap or free models. Design-heavy ones (payload schema, playback timing, pattern compiler) go to the strong model. If a cheap model fails an issue twice, escalate the tier. A different model reviews code than the one that wrote it. Humans stay on integration points. Review in batches per subsystem. All within a set spend limit.
- Why: Avoids one-model-for-everything, keeps spend down, and gives a slide on cost per task tier.
- Evidence to add later: actual spend per tier and escalation counts, from real usage logs.

## To log going forward

- Spend per tier and number of escalations (from logs, not guesses).
- Bugs the second-agent audit caught that the author model missed.
- Tech debt you caught while reviewing agent output.
- Outreach results and what they changed in the design.

Update (2026-12-02):
- Type: decision
- What: Built the agent infrastructure so a fresh contributor can tell their Claude "look at issue X and solve it" and get a PR with docs and log updated. Split audiences: README.md is human-only, AGENTS.md is the issue-to-PR runbook (CLAUDE.md imports it), CONTRIBUTING.md is the human flow, plus a PR template, markdown issue template and CODEOWNERS. A gitignored `.agent-user` file tells the agent whose presentation log to write to.
- Why / alternatives weighed: Removed `tree.json` and `issue-tree.md` instead of adding a sync script (#31). They were derived copies that had already drifted (44 issues listed, 45 existed). The tracker now parses `Owner:/Parent:/Depends on:` lines from live issue bodies, so issues are the single source of truth. Used a markdown issue template rather than GitHub issue forms because forms render fields as headings and would break that parser. Archived the superseded Fan-Dashboard-Design.md instead of merging it, so DESIGN.md stays the one source of truth.
- Human vs AI: human set the goal and answered scope questions (agent pushes and opens PRs, identity via local file, issue bodies as the tree source); agent audited the repo, drafted the files, and checked the parser regex against the 45 live issues in Python.
- Evidence / how measured: branch chore/agent-infrastructure; parser check showed 44 of 45 issues carry an Owner header (#45 does not).

Update (2026-12-02):
- Type: decision
- What: Finished the repo scaffold from #35: created `src/`, `data/`, `examples/`, `schema/`, `scripts/` and `shows/` (each tracked with a `.gitkeep`), added an MIT LICENSE ("2026 Terp Light Show team"), and updated the README repository-layout block to match.
- Why / alternatives weighed: Deliberately did not create `tracker/`, even though #35 still lists it. DESIGN.md's "Progress tracker" section says there is no tree file and the tracker reads issues live, and DESIGN.md wins over issue text. Flagged the conflict so #35 gets edited rather than recreating a derived copy we had just removed.
- Human vs AI: human-scoped, AI-assisted. Scoped the work (which folders, which license, skip `tracker/`) and owned the change. Cross-model audit: pending.
- Evidence / how measured: `git ls-files '*/.gitkeep'` lists 6 placeholder files; `git diff --stat` on the branch.

Update (2026-12-03):
- Type: decision
- What: Set up GitHub Actions CI for #36 (`.github/workflows/ci.yml`). It runs on every PR and on pushes to main: checkout, Node LTS through `actions/setup-node` with npm cache, `npm ci`, lint, unit tests, and payload validation. Each check runs as `npm run <script> --if-present`, so the payload validator from #9 becomes a merge gate as soon as it adds a `validate` script, with no workflow edit. Job has a hard 3-minute `timeout-minutes`, read-only token permissions, and cancels superseded runs.
- Why / alternatives weighed: Kept the toolchain zero-dependency (built-in `node --test` runner, a lint script that runs `node --check` on JS and parses every JSON file) rather than adding ESLint and a test framework before any app code exists. That keeps install near-instant and matches #9's "Node, no framework" validator. A dependency-free `package-lock.json` makes `npm ci` and the npm cache work today. Conditional steps instead of placeholder scripts mean CI is green now and tightens automatically as #8/#9 land.
- Human vs AI: human scoped the issue and the conditional-step approach; agent wrote the workflow, scripts and docs. Cross-model audit: pending.
- Evidence / how measured: `git diff --stat` for the CI commit: 8 files, 153 insertions, 5 deletions. Local npm runs were not possible in the authoring environment (no Node installed); failing-test and run-time checks are pending the first CI run on the PR.
