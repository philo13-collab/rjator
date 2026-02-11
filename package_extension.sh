#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
OUT_NAME="anchor-range-extractor-mv3.zip"
OUT_PATH="$ROOT_DIR/$OUT_NAME"

cd "$ROOT_DIR"
rm -f "$OUT_PATH"

zip -r "$OUT_PATH" \
  manifest.json \
  background.js \
  content.js \
  options.html \
  options.css \
  options.js \
  README.md >/dev/null

echo "완료: $OUT_PATH"
