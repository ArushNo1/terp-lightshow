#!/bin/sh
# Copy the shared compiler, patterns, runtime helpers and schemas into the service root.
set -eu
cd "$(dirname "$0")"
rm -rf lib schema
mkdir -p lib
cp -R ../lib/compiler ../lib/patterns ../lib/runtime lib/
cp -R ../schema .
