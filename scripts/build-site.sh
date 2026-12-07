#!/bin/sh
# Assemble the static site into _site/. The site mirrors the repo layout, so the
# relative imports apps use in the source tree (../../lib/...) work unchanged:
#   apps/      browser apps (coordinator is replaced by its Vite build)
#   lib/       shared modules the apps import
#   shows/     venue, plans and compiled payloads (shows/payloads/<id>.json)
#   fixtures/  test payloads the phone and sim pages load by default
#   docs/      design doc and progress tracker
# Root index.html is apps/index.html. Fails if any shows/payloads/*.json is invalid.
set -eu

cd "$(dirname "$0")/.."
npm run build:coordinator
OUT=_site

rm -rf "$OUT"
mkdir -p "$OUT"
cp -R apps lib shows fixtures docs "$OUT/"
rm -rf "$OUT/docs/archive" "$OUT/apps/coordinator"
cp -R build/coordinator "$OUT/apps/coordinator"
sed -e 's#href="\./#href="apps/#g' -e 's#href="\.\./docs/#href="docs/#g' apps/index.html > "$OUT/index.html"
# Serve files as-is when hosted from a branch (otherwise Jekyll drops underscore files).
touch "$OUT/.nojekyll"

node -e '
const fs = require("fs");
const dir = process.argv[1];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json"))) {
  try { JSON.parse(fs.readFileSync(dir + "/" + f, "utf8")); }
  catch (e) { console.error("invalid JSON: " + dir + "/" + f); process.exit(1); }
}' "$OUT/shows/payloads"

echo "built $OUT/ ($(find "$OUT" -type f | wc -l | tr -d ' ') files)"
