#!/bin/sh
# Vercel deploys this directory flat at /var/task, so the `backend.` imports need a package
# there. Rebuild one from the sources and the shared venue file (both gitignored output).
set -eu
cd "$(dirname "$0")"
rm -rf backend
mkdir backend
for file in *.py; do
  case "$file" in test_*|testing.py) continue ;; esac
  cp "$file" backend/
done
cp ../shows/venue.json backend/venue.json
