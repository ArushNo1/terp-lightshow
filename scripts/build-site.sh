#!/bin/sh
# Assemble the static site into _site/ (see docs/hosting.md).
#   public/  -> site root (fan site, show payloads under shows/)
#   docs/    -> /docs/ (design doc, tracker, hosting notes; archive left out)
# Fails if any file under public/shows/ is not valid JSON.
set -eu

cd "$(dirname "$0")/.."
OUT=_site

rm -rf "$OUT"
mkdir -p "$OUT/docs"
cp -R public/. "$OUT/"
cp -R docs/. "$OUT/docs/"
rm -rf "$OUT/docs/archive"
find "$OUT" -name .gitkeep -delete
# Serve files as-is when hosted from a branch (otherwise Jekyll drops _headers and similar).
touch "$OUT/.nojekyll"

for f in "$OUT"/shows/*.json; do
  [ -e "$f" ] || continue
  python3 -m json.tool "$f" > /dev/null || { echo "invalid JSON: $f" >&2; exit 1; }
done

echo "built $OUT/ ($(find "$OUT" -type f | wc -l | tr -d ' ') files)"
