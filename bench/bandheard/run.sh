#!/usr/bin/env bash
# Versions and measurements of the takes in WORK, in batches on every core: run.sh WORK OUT.jsonl
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(realpath "$1")
out=$2
n=$((($(wc -l < "$work/manifest.jsonl") + 7) / 8))
export here work n
seq 0 $((n - 1)) | xargs -P "$(nproc)" -I{} bash -c '
  set -euo pipefail
  d="$work/batch{}"
  python3 -I "$here/versions.py" "$work" "$d" {} "$n"
  node "$here/measure.mjs" "$d/manifest.jsonl" "$work/out.{}.jsonl"
  rm -rf "$d"'
cat "$work"/out.*.jsonl >"$out"
wc -l <"$out"
