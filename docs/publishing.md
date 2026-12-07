# Publish a show

Save the coordinator's downloaded plan as `shows/<id>.plan.json`, with the same ID in the plan's `showId` field. Build the payload on a feature branch from the repository root. For example, to build the checked-in sample:

```sh
npm ci
npm run publish:show -- example
node lib/compiler/validate-payload.mjs shows/payloads/example.json
```

For your own show, replace `example` in both commands with its ID. The publish command compiles and validates the plan before creating `shows/payloads/<id>.json`. It accepts an exact rerun. If a payload with that ID already exists and the new bytes differ, choose a new ID and update both the plan filename and its `showId` field.

Commit the plan and payload on your branch, then open a pull request. The existing Pages workflow makes a preview at `<site>/pr-preview/pr-<number>/shows/<id>.json`. After review and merge to `main`, the workflow deploys the same payload under `<site>/shows/<id>.json`. For the sample, check the response headers and validate the published body:

```sh
curl -fsSI https://arushno1.github.io/terp-lightshow/shows/example.json
curl -fsS https://arushno1.github.io/terp-lightshow/shows/example.json -o /tmp/terp-example-published.json
node lib/compiler/validate-payload.mjs /tmp/terp-example-published.json
```

Expect HTTP 200, `Content-Type: application/json`, and `Cache-Control: max-age=600` on GitHub Pages. The phone keeps the downloaded payload locally for offline playback. See [hosting and cache behavior](hosting.md) for the policy on other hosts.

Keep previously published payloads in `shows/payloads/`. Each deployment serves all payloads in that directory, so adding a new show leaves earlier URLs in place. Use a new ID for a revised show and distribute its new URL.
