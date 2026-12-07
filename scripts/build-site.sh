#!/bin/sh
# Assemble the static site into _site/ (see docs/hosting.md).
#   public/  -> site root (fan site, show payloads under shows/)
#   docs/    -> /docs/ (design doc, tracker, hosting notes; archive left out)
#   examples/*.html + src/lib/*.js -> manual checks and their browser modules
#   apps/torch-lab + examples/tiny.json -> phone torch/fallback checks
#   src/sim + examples/ripple-small.json -> /sim/ payload simulator (docs/simulator.md)
#   shows/example.plan.json -> coordinator pattern defaults and ripple layout
# Fails if any file under public/shows/ is not valid JSON.
set -eu

cd "$(dirname "$0")/.."
npm run build:coordinator
OUT=_site

rm -rf "$OUT"
mkdir -p "$OUT/docs"
cp -R public/. "$OUT/"
mkdir -p "$OUT/coordinator"
cp -R build/coordinator/. "$OUT/coordinator/"
cp shows/example.plan.json "$OUT/coord/pattern-defaults.json"
cp -R docs/. "$OUT/docs/"
# Preserve relative ES-module imports in both root and PR preview paths.
mkdir -p "$OUT/examples" "$OUT/src/lib"
cp examples/*.html "$OUT/examples/"
cp src/lib/*.js "$OUT/src/lib/"
mkdir -p "$OUT/apps/torch-lab"
cp apps/torch-lab/index.html apps/torch-lab/app.js apps/torch-lab/style.css "$OUT/apps/torch-lab/"
cp examples/tiny.json "$OUT/examples/"
# Simulator: modules keep their source layout so ../lib imports resolve; /sim/ is the
# entry page, with a <base> pointing at them (relative, so PR previews work too).
mkdir -p "$OUT/src/sim" "$OUT/sim"
cp src/sim/index.html src/sim/sim.js src/sim/model.js src/sim/style.css "$OUT/src/sim/"
sed 's|<head>|<head><base href="../src/sim/">|' src/sim/index.html > "$OUT/sim/index.html"
cp examples/ripple-small.json "$OUT/examples/"
rm -rf "$OUT/docs/archive"
find "$OUT" -name .gitkeep -delete
# Serve files as-is when hosted from a branch (otherwise Jekyll drops _headers and similar).
touch "$OUT/.nojekyll"

for f in "$OUT"/shows/*.json; do
  [ -e "$f" ] || continue
  python3 -m json.tool "$f" > /dev/null || { echo "invalid JSON: $f" >&2; exit 1; }
done

echo "built $OUT/ ($(find "$OUT" -type f | wc -l | tr -d ' ') files)"
