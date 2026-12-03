# Hosting

Issue #37. The fan-facing site is static (docs/DESIGN.md, "Static hosting"). FastAPI is coordinator-side only and is not hosted here.

- **Live site:** https://arushno1.github.io/terp-lightshow/ (live once the one-time step below is done)
- **Payload path:** `/shows/<file>.json`, e.g. https://arushno1.github.io/terp-lightshow/shows/hosting-check.json
- **Workflow:** [.github/workflows/pages.yml](../.github/workflows/pages.yml)
- **Build:** [scripts/build-site.sh](../scripts/build-site.sh)

## What gets served

`scripts/build-site.sh` assembles `_site/` (gitignored):

| Source | Served at |
|---|---|
| `public/` | site root. `public/index.html` is a clearly marked placeholder until the fan site shell (#16) replaces it. |
| `public/shows/*.json` | `/shows/`. Published show payloads. The build fails if any file there is not valid JSON. |
| `docs/` (minus `docs/archive/`) | `/docs/`, including the progress tracker at `/docs/index.html`. |

`public/shows/hosting-check.json` is a probe for checking headers, not a show. The top-level `shows/` folder is unchanged; how authored shows get copied into `public/shows/` at publish time belongs to the publish flow, not to hosting.

Build locally: `sh scripts/build-site.sh`, then `python3 -m http.server -d _site 8000`.

The site is a project page, so it lives under `/terp-lightshow/`, not `/`. Site code must use relative URLs (`shows/x.json`, not `/shows/x.json`).

## Host: GitHub Pages, deployed by GitHub Actions

Why: the repo, CI and issues already live on GitHub, deploys need no third-party account and no secrets (the workflow authenticates with the built-in `GITHUB_TOKEN` via OIDC, `id-token: write`), and the site is plain files.

Caveat: the repo is private. GitHub Pages on a private repo needs a paid plan (GitHub Pro, Team or Enterprise) on the owning account. Whether this account has that was **not verified** when this was set up. If Settings -> Pages says Pages is unavailable, use the Cloudflare Pages fallback below; nothing in the repo needs to change for it.

### Deploys

- Push or merge to `main` -> `build` job runs the build script -> `deploy` job publishes with `actions/deploy-pages`. The URL appears on the run and under the `github-pages` environment.
- `workflow_dispatch` lets anyone with write access redeploy `main` from the Actions tab.
- Production deploys are never cancelled halfway (`concurrency`); a newer push queues behind the running one.

### PR previews

GitHub Pages has one site per repo, so there are no per-PR preview URLs. On a pull request the workflow builds the site (a broken build fails the check) and uploads it as the `site-preview` artifact, kept 7 days. To look at it: download the artifact from the PR's workflow run, unzip, and run `python3 -m http.server 8000` in it.

If live preview URLs become worth it, connect Cloudflare Pages too (below); it builds every PR at its own URL.

### Rollback

- Preferred: `git revert <bad-commit>` on a branch, merge the PR; the push to `main` redeploys.
- Fast: Actions -> Pages workflow -> open the last good run on `main` -> "Re-run all jobs". It rebuilds from that commit and redeploys it. The next push to `main` overrides it, so revert the bad commit too.

## Headers for show payloads

DESIGN.md wants payloads downloaded once and cached; payloads are immutable once published.

- **GitHub Pages:** serves `.json` as `Content-Type: application/json; charset=utf-8` by file extension. It does not allow custom headers: `Cache-Control` is `max-age=600` on every file, with `ETag`/`Last-Modified`, so a re-request after 10 minutes is a cheap 304. The fan site must therefore cache the payload itself after download (Cache API or IndexedDB) rather than rely on HTTP caching. GitHub Pages also sends `Access-Control-Allow-Origin: *`, so the iOS app can fetch the same file.
- **Cloudflare Pages / Netlify:** read [public/_headers](../public/_headers), which sets `application/json`, `Cache-Control: public, max-age=31536000, immutable` and CORS on `/shows/*`. Because of `immutable`, a changed show must be published under a new file name. GitHub Pages ignores this file.

The HTTP `Date` header that playback can use for the clock offset (#15, #21) is sent by both hosts.

## One-time manual steps (a human with admin rights)

1. Settings -> Pages -> "Build and deployment" -> Source: **GitHub Actions**. If the page says Pages needs a paid plan for private repos, go to the fallback.
2. Merge the PR that adds the workflow, or run it from Actions -> Pages -> "Run workflow" on `main`.
3. Check the headers:
   ```
   curl -sI https://arushno1.github.io/terp-lightshow/shows/hosting-check.json
   ```
   Expect `HTTP/2 200` and `content-type: application/json; charset=utf-8`.
4. If Pages on the private repo also makes the site private (Enterprise "private Pages"), fans could not open it: Settings -> Pages -> visibility must be **Public**.

### Fallback: Cloudflare Pages (free tier, no repo secrets)

Uses Cloudflare's GitHub app, so nothing is stored in this repo.

1. Cloudflare dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git -> authorize the Cloudflare GitHub app for `terp-lightshow` only.
2. Production branch `main`. Build command `sh scripts/build-site.sh`. Build output directory `_site`.
3. Every push to `main` deploys to `https://<project>.pages.dev`; every PR gets its own preview URL posted on the PR.
4. Put the `pages.dev` URL in the README and in this file, and disable the GitHub Pages workflow (or leave it; it only fails the deploy job when Pages is off).
5. Rollback: Cloudflare dashboard -> the project -> Deployments -> pick an earlier deployment -> "Rollback to this deployment".

Netlify works the same way (it also reads `_headers`): connect the repo in the Netlify UI with the same build command and publish directory.
