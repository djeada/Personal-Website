#!/usr/bin/env bash
# Render the Der Die Das quiz reel with VideoGenome's social.quiz-challenge template.
# Usage: scripts/reels/der_die_das/render.sh [FORMAT]   (all | 9x16 | 16x9 | 1x1; default all)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../out/der_die_das"
command -v videogenome >/dev/null || { echo "videogenome is not installed; see README.md" >&2; exit 1; }
mkdir -p "$out"
# make writes produced media next to the job, so render a copy inside the ignored out/ folder.
cp "$here/job.json" "$out/job.json"
videogenome validate "$out/job.json"
videogenome make "$out/job.json" --pipeline procedural --format "${1:-all}" \
  -o "$out/der-die-das.mp4" --receipt "$out/receipt.json"
