#!/usr/bin/env bash
# Check that every assets/ path in index.html and main.js exists.
# Covers data-full attributes and paths in JS, which lychee doesn't read.
# Paths built at runtime (e.g. template literals) show up as missing on purpose.
set -euo pipefail
cd "$(dirname "$0")/.."

missing=0
while IFS= read -r f; do
  if [ ! -f "$f" ]; then
    echo "::error::Missing file: $f"
    missing=1
  fi
done < <(grep -ohE "assets/[^\"'\`)[:space:]]+" index.html assets/js/main.js | sort -u)
exit "$missing"
