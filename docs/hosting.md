# Hosting

Issue #37. The fan-facing site is static (docs/DESIGN.md, "Static hosting"). FastAPI is coordinator-side only and is not hosted here.

- **Live site:** https://arushno1.github.io/terp-lightshow/ (live once the one-time steps below are done)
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

The build also publishes `examples/*.html` under `/examples/` and `src/lib/*.js` under `/src/lib/`, preserving relative module imports. This makes the torch, screen fallback and safety manual checks available on the same HTTPS root and PR previews. Tests, repository metadata and fixture JSON are not copied by these rules. The payload simulator is published at `/sim/` (modules under `/src/sim/`, plus `examples/ripple-small.json`); see [simulator.md](simulator.md).

Build locally: `sh scripts/build-site.sh`, then `python3 -m http.server -d _site 8000`.

The site is a project page, so it lives under `/terp-lightshow/`, not `/`. Site code must use relative URLs (`shows/x.json`, not `/shows/x.json`).

## Host: GitHub Pages now, Cloudflare Pages later

**Now: GitHub Pages, published from the `gh-pages` branch by GitHub Actions.** The repo, CI and issues already live on GitHub, there is no third-party account to manage, and the site is plain files. The repo is public, so Pages is free and the site is public.

**Planned: migrate to Cloudflare Pages** for its larger CDN and real header control (see "Headers for show payloads"). It also builds a preview URL for every PR on its own. The build is already host-neutral (`sh scripts/build-site.sh` -> `_site/`, relative URLs, `public/_headers`), so the migration is a settings change; steps are in the Cloudflare section below. It is not scheduled; do it before the real event if expected traffic or the 10-minute `Cache-Control` becomes a concern.

### Deploys

- Push or merge to `main` -> the workflow builds `_site/` and pushes it to the root of the `gh-pages` branch (`JamesIves/github-pages-deploy-action`), keeping the `pr-preview/` folder. GitHub Pages serves that branch.
- `workflow_dispatch` lets anyone with write access redeploy `main` from the Actions tab.
- Runs are serialized (`concurrency`) because they all push to the same branch.
- Both third-party actions are pinned to commit SHAs. They run with a write-scoped `GITHUB_TOKEN`; no other secrets exist. Bump a pin deliberately when updating.

### PR previews

Every PR opened from a branch in this repo is built and published at

```
https://arushno1.github.io/terp-lightshow/pr-preview/pr-<N>/
```

`rossjrw/pr-preview-action` pushes the build into that folder on `gh-pages` and comments the URL on the PR. It updates on every push to the PR and deletes the folder when the PR closes or merges. Previews are public like the rest of the site; do not put anything in a PR you would not publish. PRs from forks do not get a preview (their token is read-only); CI still checks them.

Allow a minute after the run finishes for Pages to refresh. Previews live under a sub-path, so site code must use relative URLs.

### Rollback

- Preferred: `git revert <bad-commit>` on a branch, merge the PR; the push to `main` redeploys.
- Fast: Actions -> Pages workflow -> open the last good run on `main` -> "Re-run all jobs". It rebuilds from that commit and redeploys it. The next push to `main` overrides it, so revert the bad commit too.

## Headers for show payloads

DESIGN.md wants payloads downloaded once and cached; payloads are immutable once published.

- **GitHub Pages:** serves `.json` as `Content-Type: application/json; charset=utf-8` by file extension. It does not allow custom headers: `Cache-Control` is `max-age=600` on every file, with `ETag`/`Last-Modified`, so a re-request after 10 minutes is a cheap 304. The fan site must therefore cache the payload itself after download (Cache API or IndexedDB) rather than rely on HTTP caching. GitHub Pages also sends `Access-Control-Allow-Origin: *`, so browser clients can fetch the same file.
- **Cloudflare Pages / Netlify:** read [public/_headers](../public/_headers), which sets `application/json`, `Cache-Control: public, max-age=31536000, immutable` and CORS on `/shows/*`. Because of `immutable`, a changed show must be published under a new file name. GitHub Pages ignores this file.

The HTTP `Date` header that playback can use for the clock offset (#15, #21) is sent by both hosts.

## One-time manual steps (a human with admin rights)

1. Merge the PR that adds the workflow (or run it from Actions -> Pages -> "Run workflow" on `main`). The first run on `main` creates the `gh-pages` branch.
2. Settings -> Pages -> "Build and deployment" -> Source: **Deploy from a branch**, branch `gh-pages`, folder `/ (root)`. (The old "GitHub Actions" source no longer applies.)
3. Check the headers:
   ```
   curl -sI https://arushno1.github.io/terp-lightshow/shows/hosting-check.json
   ```
   Expect `HTTP/2 200` and `content-type: application/json; charset=utf-8`.
4. Open a PR and confirm the preview comment appears with a working URL.

### Migration target: Cloudflare Pages (free tier, no repo secrets)

Uses Cloudflare's GitHub app, so nothing is stored in this repo.

1. Cloudflare dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git -> authorize the Cloudflare GitHub app for `terp-lightshow` only.
2. Production branch `main`. Build command `sh scripts/build-site.sh`. Build output directory `_site`.
3. Every push to `main` deploys to `https://<project>.pages.dev`; every PR gets its own preview URL posted on the PR.
4. Put the `pages.dev` URL (or custom domain) in the README and in this file, then delete `.github/workflows/pages.yml` and the `gh-pages` branch so there is one host. Update QR codes (#38) to the final URL first; they must never point at a host we are removing.
5. Rollback: Cloudflare dashboard -> the project -> Deployments -> pick an earlier deployment -> "Rollback to this deployment".

Netlify works the same way (it also reads `_headers`): connect the repo in the Netlify UI with the same build command and publish directory.
