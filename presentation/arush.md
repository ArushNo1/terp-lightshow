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
- What: Set up static hosting for #37. A GitHub Actions workflow (`.github/workflows/pages.yml`) runs `scripts/build-site.sh`, which assembles `public/` (site root, payloads under `public/shows/`) plus `docs/` (minus the archive) into `_site/`, fails on invalid payload JSON, and deploys `main` to GitHub Pages through `actions/deploy-pages` with OIDC, so the repo holds no secrets. PRs build only and upload the site as a 7-day artifact. Added a `_headers` file giving `/shows/*` `application/json` and `Cache-Control: public, max-age=31536000, immutable` on hosts that honor it, and wrote docs/hosting.md (deploys, previews, rollback, one-time steps).
- Why / alternatives weighed: Kept the fan site static-first and FastAPI coordinator-side only. Chose GitHub Pages because the repo and CI already live on GitHub and it needs no third-party account. Weighed Cloudflare Pages, which gives per-PR preview URLs and custom cache headers, and documented it as a zero-secrets fallback because GitHub Pages on a private repo needs a paid plan. GitHub Pages fixes `Cache-Control` at `max-age=600`, so the decision is that the fan site caches the payload itself (Cache API or IndexedDB) instead of relying on HTTP caching. Used a placeholder index rather than building the site, since the shell is Turo's #16.
- Human vs AI: human made the hosting call (static-first, coordinator-side FastAPI only, try Pages first, no secrets); agent wrote the workflow, build script and docs. Cross-model audit: pending.
- Evidence / how measured: live headers not yet checked; after enabling Pages, run `curl -sI https://arushno1.github.io/terp-lightshow/shows/hosting-check.json`.

Update (2026-12-03):
- Type: decision
- What: Set up GitHub Actions CI for #36 (`.github/workflows/ci.yml`). It runs on every PR and on pushes to main: checkout, Node LTS through `actions/setup-node` with npm cache, `npm ci`, lint, unit tests, and payload validation. Each check runs as `npm run <script> --if-present`, so the payload validator from #9 becomes a merge gate as soon as it adds a `validate` script, with no workflow edit. Job has a hard 3-minute `timeout-minutes`, read-only token permissions, and cancels superseded runs.
- Why / alternatives weighed: Kept the toolchain zero-dependency (built-in `node --test` runner, a lint script that runs `node --check` on JS and parses every JSON file) rather than adding ESLint and a test framework before any app code exists. That keeps install near-instant and matches #9's "Node, no framework" validator. A dependency-free `package-lock.json` makes `npm ci` and the npm cache work today. Conditional steps instead of placeholder scripts mean CI is green now and tightens automatically as #8/#9 land.
- Human vs AI: human scoped the issue and the conditional-step approach; agent wrote the workflow, scripts and docs. Cross-model audit: pending.
- Evidence / how measured: `git diff --stat` for the CI commit: 8 files, 153 insertions, 5 deletions. Local npm runs were not possible in the authoring environment (no Node installed); failing-test and run-time checks are pending the first CI run on the PR.

Update (2026-12-04):
- Type: decision
- What: Rebuilt the progress tracker (#32) from three flat tiers into a left-to-right dependency graph. Each issue is placed in a column by its longest dependency chain, drawn as an SVG with bezier edges from every `Depends on:` target, and colored by state: green = closed, purple = open with all dependencies done (ready), gray = blocked. Hovering or focusing an issue highlights its full upstream and downstream chain and dims the rest. Container issues are not drawn as boxes, except one that others depend on (#1), which becomes a dashed milestone that turns green when its child issues close. Rows are ordered by the barycenter of their dependencies to reduce edge crossings.
- Why / alternatives weighed: The old view grouped by `Parent:` only, so it hid the dependency structure (you could not see #9 depends on #6). Kept the single source of truth (live issue headers, no tree file) and kept it a dependency-free static page, so no graph library was added; layout is about 100 lines of plain JS. Weighed a Mermaid or d3 render but chose hand layout to keep the static-first, zero-dependency constraint.
- Human vs AI: human defined the color semantics and the "see the tree" requirement; agent implemented it and checked layout and status logic against the live issues in Node (no browser available). Cross-model audit: pending.
- Evidence / how measured: Node run against `gh issue list` output: 40 work nodes, 6 done (15%), 9 ready, 9 columns. Visual check in a browser still pending.

Update (2026-12-04):
- Type: decision
- What: Added live per-PR preview deployments to GitHub Pages (#37). The Pages workflow now publishes `main` to the root of a `gh-pages` branch (`JamesIves/github-pages-deploy-action`, with `clean-exclude: pr-preview/` so previews survive production deploys) and each same-repo PR to `pr-preview/pr-<N>/` (`rossjrw/pr-preview-action`), which comments the URL on the PR and deletes the folder on close. Both third-party actions are pinned to commit SHAs because they run with a write-scoped token; runs are serialized with `concurrency` since they share one branch; the build now writes `.nojekyll` so Jekyll does not drop `_headers`.
- Why / alternatives weighed: GitHub Pages' Actions-based deploy supports one site per repo, so previews were impossible; the branch-based model gets them with no new account or secrets. Weighed moving to Cloudflare Pages immediately (native previews, immutable cache headers, bigger CDN) and decided to stay on Pages now and migrate later; the build was already host-neutral, so migration is a settings change. Recorded the plan in docs/hosting.md, DESIGN.md decision #3 and #37. Also removed the stale private-repo caveat since the repo is public.
- Human vs AI: human chose the branch-based previews and the later Cloudflare migration; agent researched the constraints from the issues and docs, wrote the workflow and docs. Cross-model audit: pending.
- Evidence / how measured: `npm run lint` and `npm test` locally; `sh scripts/build-site.sh` builds 10 files. The preview and deploy runs themselves are verified only once the PR's first run completes and Settings -> Pages is switched to the gh-pages branch.

Update (2026-12-06):
- Type: decision
- What: Added an optional server-time offset check for #15 (`getClockOffsetMs()` in `src/lib/clock.js`). It sends one uncached `HEAD` request for a small static file, reads the HTTP `Date` response header, and subtracts the midpoint of the round trip on `Date.now()`; because the header is truncated to whole seconds, it takes the server time as the middle of that second (+500 ms). It returns 0 on a missing or unparseable header and on any network error, and never throws, so a failed check can never block a fan from joining.
- Why / alternatives weighed: Static-first hosting means there is no time endpoint to ask, so the `Date` header that every static host already sends is the zero-infrastructure option. Chose an existing published file (`shows/hosting-check.json`) as the default URL over adding a new `/time.txt`, and kept the URL a parameter. Precision is about 1 s, which is enough to flag badly skewed phones but not to sync flashes; wiring the offset into playback is left to #21.
- Human vs AI: human scoped the issue (header source, return-0 contract, test cases); agent wrote the function, injected `fetch`/clock seams for tests, and the tests. Cross-model audit: pending.
- Evidence / how measured: 3 new `node:test` cases with a mocked `fetch` (header present; header missing or unparseable; network failure as a rejected promise, a synchronous throw and a missing `fetch`). Commit diff: 2 code/test files, 77 insertions. `npm test` and `npm run lint` not run at authoring time; pending on the PR's CI run.

Update (2026-12-06):
- Type: decision
- What: Built the engine side of the accessible reduced-flashing mode (#66): `reduceTimeline()` in `src/lib/reducedMode.js` turns the payload's ON/OFF toggle timeline into brightness keyframes `[{ tMs, level }]`. It cuts the show into fixed windows of at least 1 s from show start, lights a window when the pattern is ON for more than half of it, and joins windows with linear fades that each take at least one whole window, so output changes at most once per second (under the 3/sec cap), starts and ends dark, and keeps keyframes on window multiples of the show clock.
- Why / alternatives weighed: A fixed window grid was chosen over smoothing each toggle (e.g. a moving average or per-flash fade) because it keeps keyframes tied to the show clock with no drift and makes the rate limit provable from the keyframe spacing alone. A 100 ms strobe has a 50% duty cycle, so it reduces to a steady dark light instead of a slow pulse. Options are one-way: a fade under 1000 ms or a cap above 3 changes/sec throws, so the mapping can never flash faster than the default. UI, persistence and torch/screen wiring wait for the site shell (#16).
- Human vs AI: human scoped the slice and the safety rules (window rule, 1 s fade, 3/sec cap, one-way options); agent wrote the function, the doc comment, the DESIGN.md note and the tests. Cross-model audit: pending.
- Evidence / how measured: 8 new `node:test` cases (inline sample, 100 ms strobe, dense 80/20 ms bursts, empty, single toggle pair and lone toggle, sub-window show, one-way options, determinism and malformed input), each checked by a shared assertion that every level change spans at least 1000 ms and at most 3 changes start in any second. Commit diff (`git show --stat`): 3 files, 159 insertions. `npm test` and `npm run lint` not run at authoring time; pending on the PR's CI run.

Update (2026-12-06):
- Type: decision
- What: Reworked reduced flashing mode (#66, engine slice) so strobes stay strobes. `reduceTimeline()` in `src/lib/reducedMode.js` now returns a toggle timeline instead of brightness keyframes: pulses whose ONs are under `ceil(1000 / maxFlashesPerSec)` ms apart (334 ms at 3/sec) are grouped into bursts, and each burst becomes a cap-rate square wave (one 167 ms pulse every 334 ms) spanning the original burst; slower pulses pass through byte-for-byte. Where a burst meets a slow pulse, the wave is clipped so ON times stay at least 334 ms apart, and the slow pulse is never moved. The old window/fade logic and its tests were removed.
- Why / alternatives weighed: The earlier windowed-majority mapping turned a 50% duty-cycle strobe into steady dark, which loses the effect the show designer intended. Downsampling keeps the visual rhythm while staying under the 3 flashes/sec cap, and keeping the output in the payload's own toggle format means the same validator and runtime guard check it. Clipping the wave (not shifting it) keeps every burst's first flash on its original time and guarantees at least one flash per burst.
- Human vs AI: human decided strobes must be preserved and specified the burst/square-wave rule; agent implemented it, rewrote the tests and the DESIGN.md note. Cross-model audit: pending.
- Evidence / how measured: 9 `node:test` cases (slow sample unchanged, 100 ms strobe -> 30 pulses over 10 s, 80/20 ms bursts -> 12 pulses each, slow-burst-slow with clipping, empty, single pair, sub-gap show, one-way options, determinism/malformed input), each checked by a shared assertion (ON gap >= 334 ms, <= 3 ONs per 1 s window, ends dark, inside the show) and by running `scripts/validate-payload.mjs` on the output wrapped in a payload. Expected values and a constant-output mutant (which fails the strobe test) were cross-checked with a Python port of the algorithm. Commit diff (`git diff --stat`): 3 files, 134 insertions, 110 deletions. `npm test` and `npm run lint` not run at authoring time; pending on the PR CI run.
