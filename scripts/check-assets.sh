#!/usr/bin/env bash
# Check that every assets/ path in index.html and main.js exists, and that
# every relative import in assets/js/ points to an existing file.
# Covers data-full attributes and paths in JS, which lychee doesn't read.
# Paths built at runtime (e.g. template literals) show up as missing on purpose.
set -euo pipefail
cd "$(dirname "$0")/.."

# Query strings and fragments are dropped; percent-encoded names are not decoded.
paths=$(grep -ohE "assets/[^\"'\`)?#[:space:]]+" index.html assets/js/main.js | sort -u)
if [ -z "$paths" ]; then
  echo "::error::No assets/ paths found"
  exit 1
fi

missing=0
while IFS= read -r f; do
  if [ ! -f "$f" ]; then
    echo "::error::Missing file: $f"
    missing=1
  fi
done <<< "$paths"

# Relative ES module imports (`from './events.js'`), resolved from assets/js/.
imports=$(grep -ohE "from '\./[^']+'" assets/js/*.js | sed -E "s#from '\./(.*)'#assets/js/\1#" | sort -u || true)
while IFS= read -r f; do
  if [ -n "$f" ] && [ ! -f "$f" ]; then
    echo "::error::Missing module: $f"
    missing=1
  fi
done <<< "$imports"
exit "$missing"
