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
- What: Added fixture show payloads for development and tests (#8): `examples/tiny.json` (one 3x3 section, 10 s), `examples/ripple-small.json` (two 2x3 sections side by side on a shared grid, generated by `ripple()`), and `examples/edge-cases.json` (an empty timeline, a single ON/OFF pulse, and a seat flashing at exactly the 3-per-second cap with ON transitions 334 ms apart). Added `scripts/validate-fixtures.mjs` (`npm run validate:fixtures`), which runs the existing payload validator on every `examples/*.json` and names each file that fails, plus a `node:test` suite that covers it.
- Why / alternatives weighed: The fixture script spawns `scripts/validate-payload.mjs` per file instead of copying or re-exporting its checks, so the schema and runtime safety rules stay in one place and the validator file is untouched. The schema forbids extra fields, so the edge cases are labelled in `docs/fixtures.md` instead of with `_note` fields. A lone toggle would end ON and is invalid, so "single toggle" is the smallest valid timeline, one pair. The exact `ripple()` parameters for the ripple fixture are recorded in the docs, and a test regenerates it with `ripple()` and deep-compares, so the fixture cannot silently drift from the generator.

Update (2026-12-06):
- Type: decision
- Human vs AI: human scoped the fixtures and the reuse-not-fork rule; agent wrote the fixtures, script, test and docs. Cross-model audit: pending.
- Evidence / how measured: `git diff --cached --stat` for the fixture commit: 7 files, 236 insertions, 1 deletion. 3 new test cases (all fixtures pass; a copy of `tiny.json` with an odd-length timeline makes the script exit 1 and name `broken.json`; `ripple-small.json` equals `ripple()` output). `npm run validate:fixtures`, `npm test` and `npm run lint` not run at authoring time; pending on the PR's CI run. The validator's runtime rules were checked against all four `examples/*.json` with a throwaway Python mirror, which passed.

Update (2026-12-07):
- Type: decision
- What: Audited the whole project against the demo goals and restructured the issue tree into release stages: a new v0 epic (#78, one static host, one hardcoded payload, one phone blinking, via the join screen #79), v1 as the full Physics-room classroom, and v2 for extras. Filed 14 issues (#78 to #91) with `Owner:`/`Parent:`/`Depends on:` headers so the tracker picks them up: payload v2 with per-seatcode `{time, action}` events (#80), a shared seatcode module so compiler, simulator and site use one seat source (#82), an unlocated-phone fallback for missing seat data (#83), the Physics demo room in `venue.json` (#81), a show-plan spec with a merge rule (#84), the snake pattern (#85), the authored demo show (#86), beat-map audio alignment (#87), a decision record with technical backing (#88), Mermaid architecture and state-machine graphs plus a slide outline (#89), measurements and a runbook (#90), and the FastAPI store deferred to v2 (#91). Patched DESIGN.md with the stages, the planned payload change, the fallback, audio and the demo room.
- Why / alternatives weighed: Payload v2 explicit events cost payload size, so #80 requires measuring size against the 500 KB target before and after, and is sequenced after the open fixture and pattern PRs to avoid double rebases. Audio stays on the venue PA with phones silent, rejecting per-phone audio (autoplay unlocks, drift, loudness). Seat data stays build-time only to preserve decision #3 (no showtime backend). FastAPI deferred because DESIGN.md promised it while #27 to #29 were written file-based with no server; the gap had no issue. The Maryland flag stays in v2 (#67) because a torch cannot show four colors.
- Human vs AI: human set the v0/v1 split, the payload shape, the audio, flag and FastAPI decisions, and asked for the audit; agent read all 67 issues, the open PRs and `origin/main`, found the gaps (no FastAPI issue, no plan spec, no unlocated-phone path, local main stale) and drafted the issues and DESIGN.md patch. Cross-model audit: pending.
- Evidence / how measured: `gh issue list` and `gh pr list` over the repo (67 issues, 14 new filed); `git diff --stat`: 1 file, 22 insertions, 2 deletions in DESIGN.md; `npm run lint` 35 files ok and `npm test` 92 pass, 0 fail.

Update (2026-12-06):
- Type: decision
- What: Built the laptop show simulator (#30): `src/sim/index.html` draws every seat of every section as a dot on a canvas, laid out on the same shared grid the ripple generator uses, and lights dots in real time with Play/Pause and a scrubber. Payloads load from a file picker or a same-origin `?payload=` URL; nothing is sent anywhere. `scripts/build-site.sh` publishes it at `/sim/`.
- Why / alternatives weighed: Reused the real phone engine (`createPlayback`) instead of re-implementing timeline lookup, so the preview shows exactly what phones would do, including the per-phone flash guard. One engine instance per seat, each with its own flash guard, all driven by one injected fake clock whose elapsed time equals the simulator time; pause is a clock that does not move and scrub is a rebuild at the target time (the engine cannot restart, and a guard must not remember a future ON after scrubbing back). The drawing and timeline math sit in a pure `model.js` so `node --test` covers them without a DOM. Kept one copy of the modules under `_site/src/` and gave `/sim/` a relative `<base>` so PR preview paths work, rather than duplicating `src/lib`. The "linked from /coord" criterion stays open: no coordinator UI exists yet.
- Human vs AI: human scoped the issue (fake clock, one playback per seat, pure model, build path); agent wrote the model, page, tests and docs. Cross-model audit: pending.
- Evidence / how measured: `git diff --cached --stat` for the simulator commit: 9 files, 369 insertions, 1 deletion; 5 new `node:test` cases in `test/sim-model.test.mjs` (layout, ripple order by distance from origin, scrub forward and back, paused clock, empty and missing cells). `npm test`, `npm run lint` and `sh scripts/build-site.sh` not run at authoring time; pending on the PR's CI run. Not viewed in a browser.

Update (2026-12-06):
- Type: decision
- What: Built the snake pattern generator (#85): `src/patterns/snake.js` moves a lit segment of `length` seats one seat every `stepMs` along a path through the shared section grid that the ripple uses, so the snake crosses from one section into the next. `snakePath()` orders every seat as a serpentine (alternating direction per shared-grid row) or row-major walk and rejects sections that overlap on the grid. `loops` wraps the snake back to the start and `durationMs` clips it. Documented in `docs/snake.md` with a 10-frame ASCII sequence on the 3x3 tiny fixture.
- Why / alternatives weighed: A looping snake revisits each seat once per pass (`seats * stepMs`). When that is under 334 ms the generator throws a `RangeError` naming the seat and the gap instead of quietly thinning flashes, so a coordinator sees unsafe parameters at build time. The one exception is a snake at least as long as the path: the seat is still lit when the head returns, so the passes merge into one steady pulse (no new ON transition) instead of being rejected. Serpentine is the default because the head never jumps across the venue.
- Human vs AI: human scoped the issue (params, serpentine default, reject-or-merge rule, shared grid); agent wrote the generator, tests and docs. Cross-model audit: pending.
- Evidence / how measured: `git diff --cached --stat` for the snake commit: 4 files, 227 insertions, 1 deletion. 8 new `node:test` cases in `test/snake.test.mjs` (serpentine head order on the tiny fixture matching the doc frames, row-major order, crossing two sections, a 3-pass loop under the cap, a 270 ms revisit rejected, merged passes, clipping, invalid input); generated sections run through the real `validatePayload()`. `npm test`, `npm run lint` and `npm run validate` not run at authoring time; pending on the PR's CI run.

Update (2026-12-06):
- Type: decision
- What: Built slice 1 of payload v2 (#80): `schema/payload-v2.schema.json` (explicit `{time, action}` event lists keyed by `<section>-<row>-<col>` seatcode), `src/lib/payloadV2.js` (`seatcode`, `parseSeatcode`, `v1ToV2`), and a version dispatch in `scripts/validate-payload.mjs` that leaves v1 untouched and enforces the v2 rules: section and grid bounds, strictly increasing times before show end, on/off alternation starting with on, final off, a 334 ms minimum ON gap, and at most 3 ONs in any 1000 ms.
- Why / alternatives weighed: Seatcodes are parsed from the right with one anchored regex so a section code like `UPPER-2` still works, instead of banning dashes in section codes. The validator checks the 1000 ms window before the 334 ms gap: with the gap rule alone a fourth ON can never land within 1000 ms (3 × 334 = 1002), so the window test would be dead code and removing either rule would go unnoticed. Checking the window first makes each rule fail its own test. v1 stays valid so the slices for playback, patterns and fixtures can each migrate separately before v1 is dropped. Measured the size cost of explicit actions against the 500 KB target: compact JSON, gzip level 6, `sample-show.json` goes from 1051 B raw / 217 B gzip (v1) to 3489 B / 349 B (v2), and `ripple-small.json` from 400 / 226 to 978 / 272. That is 2.4 to 3.3 times larger raw but only 1.2 to 1.6 times larger gzipped, since the repeated keys compress well.
- Human vs AI: human set the v2 shape, seatcode format, rule list and the 5-slice split of #80; agent wrote the schema, helpers, validator, tests and docs. Cross-model audit: pending.
- Evidence / how measured: `git diff --cached --stat`: 5 files, 354 insertions, 6 deletions. New `test/payload-v2.test.mjs` with 17 `node:test` cases (round-trip including dashed section codes, malformed seatcodes, `v1ToV2` output, every `examples/*.json` passing as v1 and as v2, CLI accepting `v1ToV2(sample-show.json)`, unsupported versions, 10 v2 rejection cases, an at-cap seat accepted). Sizes measured with a Python script equivalent to `v1ToV2`; the Node reproduce command is in `docs/payload-schema.md`. `npm test`, `npm run lint` and `npm run validate` not run at authoring time; pending on the PR's CI run.

Update (2026-12-06):
- Type: decision
- What: Built slice 2 of payload v2 (#80): `createPlayback` in `src/lib/playback.js` now takes a whole v1 or v2 `payload` plus a `seat` (seatcode or `{ section, row, col }`), explicit `events`, or the legacy v1 `timeline`. v1 is converted once at load with `v1ToV2`, so the scheduler binary-searches explicit `{time, action}` events and turns ON only when the latest event at or before the current time is `on`. Structural checks moved into a new `checkEvents(events, durationMs)` in `src/lib/safety.js` (alternation starting with on, final off, strictly increasing integer times inside the show). The 334 ms flash guard is unchanged and still clamps ON commands at runtime.
- Why / alternatives weighed: Converting at load instead of branching on version in the scheduler keeps one code path for timing, so v1 and v2 cannot drift apart. The legacy `timeline` option stays so the torch lab and safety example keep working until their own migration, rather than being changed in this slice.
- Human vs AI: human set the slice scope and acceptance criteria; agent wrote the code, tests and docs. Cross-model audit: pending.
- Evidence / how measured: `git diff --stat`: 6 files, 122 insertions, 14 deletions before this log entry. 5 new playback `node:test` cases (the same show as v1 and v2 giving identical on/off schedules, including late join and `{section,row,col}` seats; a missing seat stays OFF; explicit events; v2 flash clamp spacing and 3 per rolling second; 6 malformed v2 timelines and an unknown version rejected) and 2 new safety cases (`checkEvents`, 334 ms guard refusal). `npm test`, `npm run lint` and `npm run validate` not run at authoring time; pending on the PR CI run.

Update (2026-12-07):
- Type: decision
- What: Configured Vercel to deploy the repo as one project with two services in `vercel.json`: `site` (root `.`, `npm run build:site` -> `_site/`) at `/` and `api` (FastAPI `main:app` in `backend/`) public at `/api/*`. `backend/main.py` now reads a `venue.json` copied into `backend/` by the api service build, falling back to `shows/venue.json` in local dev and tests. GitHub Pages stays as a static-only backup.
- Why / alternatives weighed: The auto-suggested config used `framework: "vite"` for the frontend, which would build only the coordinator; the real site is assembled by `build-site.sh`, so that build moved into the `site` service with `framework: null`. Vercel passes the original path to a service, so FastAPI keeps its `/api/venues` route with no prefix stripping. The backend read `../shows/venue.json`, outside a `backend/` service root, so the build copies it in instead of duplicating the file in git. No service-to-service bindings: the coordinator calls the API from the browser through the public rewrite, and bindings only resolve in server-side functions.
- Human vs AI: human chose to make the API public at `/api/*`, keep GitHub Pages as a backup and open the PR; agent wrote the config, backend change and docs. Cross-model audit: pending.
- Evidence / how measured: `npm run lint` (280 files ok), `npm test` (166 pass, 0 fail), `python -m unittest backend.test_venues` (OK), and `/api/venues` returning 200 when `venue.json` is copied into `backend/`. `vercel dev` and a real Vercel deploy not run.

Update (2026-12-07):
- Type: pitfall
- What: Correction to the Vercel services entry above: Vercel rejects `framework: null` in a service, so the `site` service now sets `framework: "vite"`. Its `buildCommand` (`npm run build:site`) and `outputDirectory` (`_site`) override the Vite preset defaults, so the full assembled site is still what gets deployed.
- Human vs AI: human caught the invalid value; agent applied the fix.
- Evidence / how measured: PR #119.

Update (2026-12-07):
- Type: debt
- What: Restructured the repo in a series of three PRs. (1) Folder restructure (#116): every browser page moved under `apps/` (`coordinator`, `phone` (formerly torch-lab), `plan-editor` (formerly `public/coord`), `sim`), shared code under `lib/` (`runtime`, `patterns`, `compiler`), the show pipeline under `shows/` (`venue.json`, `plans/` compiler input, `payloads/` compiler output), and test payloads under `fixtures/`. `scripts/build-site.sh` now mirrors the repo layout into `_site/`, so source-tree relative imports work unchanged (this removed the simulator's `<base href>` rewrite), and a `vercel.json` builds the same site. (2) Safety strip (parallel PR): removed the consent modals, runtime flash guards and coordinator minimums. The one remaining flash rule is the compiler validator rejecting ON transitions under 334 ms apart. (3) Docs diet: deleted 17 per-feature docs, `docs/archive/`, `CONTRIBUTING.md` and the torch-lab README, folded the run commands into one README section, and made `scripts/lint.mjs` enforce a markdown allowlist and check every relative markdown link.
- Why / alternatives weighed: Parallel PRs had each grown their own folders (five places held pages, libraries were mixed with pages in `src/`, the compiler sat in `scripts/`), and the agent instructions declared a "non-negotiable" 3 flashes/sec rule, so every agent session re-added safety code. I chose to encode repo rules as deterministic lint checks instead of prose: an agent can ignore a paragraph, but it can't merge a PR that fails CI. I kept the plain-HTML plan editor because it is currently the only UI that produces a plan the real compiler accepts. The React coordinator is a better UI but its publish step only changes local state.
- Human vs AI: human diagnosed the layout problem, chose the target structure, the single 334 ms check, the markdown ban and the PR split (folder rewire first, so it could deploy to Vercel while the rest continued). Agents did the moves, rewiring, lint checks and docs edits. Cross-model audit: pending.
- Evidence / how measured: `git ls-files '*.md' | wc -l` 31 -> 11 and `git ls-files '*.md' | xargs wc -l` 1743 -> 801 lines. Root entries 28 -> 26 after PR 1 (`ls -A | wc -l`, including gitignored dirs). `npm test` 166 passing before and after the folder restructure, and 169 after adding 3 lint tests (`test/lint.test.mjs`: allowlisted markdown passes, a stray `.md` fails, a broken relative link fails). A served `_site/` returned 200 on every app route, and a scan of 38 relative imports and links in `_site/` found none missing.

Update (2026-12-07):
- Type: audit
- What: Audited the whole repo against what the project actually is now, then reconciled issues, docs and code in five PRs (#122, #123, #125, #126, #127). Five parallel read-only audits covered code, deploy and docs, issues, branches, and frontends. They found that #117 (markdown diet) and #118 (safety strip) showed as merged on GitHub but never reached `main`: both merged into `chore/restructure-repo` 2-3 minutes after #116 had already merged that branch. Also found: GitHub Pages was still deploying on every push alongside Vercel; DESIGN.md described payload v2 as unbuilt when the validator and playback already accepted it; and 21 open issues cited the pre-restructure paths (`src/`, `examples/`, `data/venue.json`), Pages/Cloudflare hosting or the removed photosensitivity gate. The fixes:
  - #122 re-landed #117 and #118.
  - #123 made DESIGN.md match the code (shipped vs planned v2, Vercel-only decision #3, the validator as the single 3 flashes/sec check) and removed the Pages workflow.
  - #125 added shared CSS tokens (`lib/ui/tokens.css`, `lib/ui/components.css`) so the phone, simulator, plan editor and landing pages use the coordinator's design language.
  - #126 split the coordinator's 744-line `App.jsx` into state and routing hooks, an app shell and per-modal components.
  - #127 factored the duplicated shared-grid check out of ripple and snake.
  - On GitHub: closed #8, #30 and #85 as done with evidence, closed #58 (Cloudflare) and stale PR #115, rewrote 39 issue bodies and titles, deleted `gh-pages` and the stale branches, and opened #128 to decide coordinator storage before the API slices #105-#112 start.
- Why / alternatives weighed: Made the code the ground truth and DESIGN.md its mirror, rather than patching issues one at a time. Kept the 3 flashes/sec rule in exactly one place (`MIN_ON_GAP_MS` in the payload validator), instead of in the validator plus runtime clamps. Restyled the static pages through a shared tokens file rather than porting them to React, so the phone stays a no-build ES module page. Paused the coordinator API slices behind a storage decision because Vercel functions have no persistent disk, which made the planned SQLite backend unworkable as written. Merging plan-editor into the coordinator and pointing the join QR at the phone app are left as follow-ups: both are feature work, not cleanup.
- Human vs AI: human set the ground rules (Vercel only, one 3/s check, minimal markdown, coordinator UI as the visual target), made every keep/close/pause decision and reviewed and merged the PRs. Agents ran the audits, drafted the issue rewrites and wrote the PRs. Cross-model audit: pending.
- Evidence / how measured: `git diff --shortstat c6f61df 5d4836e` (main before and after #122-#126): 80 files changed, 1310 insertions, 2419 deletions. Non-presentation markdown `git ls-files '*.md'`: 26 files / 1266 lines -> 6 files / 325 lines. Tracked files 125 -> 117 (`git ls-files | wc -l`). `npm test` 166 -> 154 passing, 0 failing (safety tests removed, lint tests added). `apps/coordinator/src/App.jsx` 744 -> 166 lines (`wc -l`). Phone CSS 30 -> 12 lines and plan-editor CSS 70 -> 11 lines. Issues (`gh issue list`): 49 open / 24 closed -> 46 open / 28 closed, with 39 bodies rewritten and 1 new decision issue. Headless Chromium screenshots of every page were checked after the restyle and the App split.

Update (2026-12-07):
- Type: decision
- What: Slice 3/5 of #80: the pattern generators and the show compiler now emit payload v2. Each pattern returns a flat seat map `{ [seatcode]: [{time, action}, ...] }` keyed with `seatcode()` from `lib/runtime/payloadV2.js`, with each pulse as an `on`/`off` pair. `build-show.mjs` collects pulses per seat, merges overlapping and touching ones, writes explicit events, and validates against the v2 rules before writing. Registered `snake` in the compiler's pattern table (it was only reachable from its own tests).
- Why / alternatives weighed: Patterns no longer return per-section `{rows, cols, cells}` because the compiler already owns the section list from the venue, so patterns only say which seats pulse when. Kept the pulse merge on `[on, off]` pairs instead of merging event lists, so alternation holds by construction. Left the committed `shows/payloads/` and `fixtures/` as v1 because the phone and simulator cannot load v2 until slice 4/5; regenerating them here would break the live phone page.
- Human vs AI: agent implemented and measured; cross-model audit: pending.
- Evidence / how measured: payload size, raw `wc -c` / gzip `gzip -c f | wc -c`, example plan compiled against `shows/venue.json` from a scratch directory: `fixtures/sample-show.json` v1 3128 raw / 316 gzip (compact 1051 / 240) -> v2 3489 / 364 (via `v1ToV2`, compact); full-venue example 42074 raw / 8227 gzip -> 206760 raw / 12842 gzip (500 KB target). The v2 compiler output matched `v1ToV2` of the old compiler output for all 1152 seats. `npm test`: 154 -> 156 passing, 0 failing.

Update (2026-12-07):
- Type: decision
- What: Wrote the decision record (#88) as a "Decisions" section in `docs/DESIGN.md`: 10 entries (D1-D10), each with the choice, alternatives, evidence and known weakness, with anchor links from the core decisions list. Evidence is limited to repo files, tests, merged PRs and the open issues that will produce measurements (payload size #80, torch matrix and clock offset on real phones #33, show-day runbook #90, fallback #83, storage #128). No performance numbers were written because none have been measured yet.
- Why / alternatives weighed: Put it in DESIGN.md instead of a new file because lint enforces a markdown allowlist and DESIGN.md is the source of truth. Pointed unmeasured claims at issues instead of guessing.
- Human vs AI: human set the rule that every cited number must link to its producing command and that gaps point to an issue. Agent drafted and cross-checked entries against code and merged PRs. Cross-model audit: pending.
- Evidence / how measured: `grep -c "^### D" docs/DESIGN.md` for the entry count; `npm run lint && npm test`.

Update (2026-12-07):
- Type: decision
- What: Slice 4/5 of #80: the phone app and simulator now load payload v2, and every committed payload migrated (`fixtures/*.json`, `shows/payloads/example.json`). Both apps read a seat's events through one accessor, `getTimeline(payload, seat)` in the new `lib/runtime/timeline.js` (seatcode string or `{ section, row, col }`; returns `[]` for a seat the payload does not list). The phone validates v2 shape (section keys, seatcode bounds, per-seat event checks) before playing; the simulator lays out seats from `sections` and pulls each seat's events through the accessor. `playback.js` still converts v1 once in its own wrapper until slice 5/5.
- Why / alternatives weighed: A single accessor means the fan-flow work in `apps/phone` (#19) calls one function and does not depend on the payload layout. Kept the phone diff to the payload-reading code and left the UI untouched. Migrated fixtures by running `v1ToV2` and keeping one seat per line for readable diffs, instead of regenerating, because no plan produces them; `edge-cases.json` keeps its meaning (an empty seat is now an absent seat, and the 3 flash/sec boundary seat is unchanged).
- Human vs AI: agent implemented and measured; cross-model audit: pending.
- Evidence / how measured: `npm test` 156 -> 159 passing, 0 failing (3 new tests in `test/timeline.test.mjs`, including the simulator playing the migrated 1152-seat `shows/payloads/example.json`). `npm run lint`, `npm run validate`, `npm run validate:fixtures` (4 fixtures) and `npm run build:coordinator` pass.

Update (2026-12-07):
- Type: debt
- What: Slice 5/5 of #80: removed payload v1 everywhere. Deleted `schema/show.schema.json` (the v1 structural schema) and `validatePayloadV1`, so `validatePayload` accepts only version 2 and names the version when it rejects another. Removed `v1ToV2` from `lib/runtime/payloadV2.js`, and the v1 conversion and the legacy `timeline` option from `createPlayback` (it now takes a v2 `payload` plus a seat, or explicit `events`). Rewrote the "Show payload" section of `docs/DESIGN.md` to describe only v2 and dropped "show" from the README schema list. Ported the remaining tests off v1 (playback, playbackClock, validator) and added rejection tests for a v1 payload in the validator and in playback.
- Why / alternatives weighed: Kept `payload-v2.schema.json` under its current name instead of renaming it to `show.schema.json`, to keep the diff reviewable and avoid breaking anything that already references it. Removed `v1ToV2` instead of leaving it as a migration helper because every committed payload is already v2 and a dead converter would keep a second payload shape alive in the codebase. `shows/venue.json` keeps its own `"version": 1` since that is the venue format.
- Human vs AI: agent implemented and measured; cross-model audit: pending.
- Evidence / how measured: `npm test` 159 -> 155 passing, 0 failing (v1-only cases removed, v1-rejection tests added). `grep -rnE "\.cells|v1ToV2|version === 1" apps lib` returns nothing. Payload size table is in PR #132.
