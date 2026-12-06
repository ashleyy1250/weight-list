#!/usr/bin/env bash
# Download gitignored pose-check / screenshot fixtures from Wikimedia Commons.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
dir="$root/scripts/fixtures"
mkdir -p "$dir"

curl -L -o "$dir/squat-demo.webm" \
  "https://upload.wikimedia.org/wikipedia/commons/5/5c/Squat_-_exercise_demonstration_video.webm"
curl -L -o "$dir/kb-goblet-squat.webm" \
  "https://upload.wikimedia.org/wikipedia/commons/c/c3/Kettlebell_Goblet_Squat.webm"

if command -v ffmpeg >/dev/null 2>&1; then
  ffmpeg -y -ss 2.8 -i "$dir/squat-demo.webm" -frames:v 1 -q:v 4 "$dir/ref-photo.jpg"
  echo "Wrote $dir/ref-photo.jpg (still from squat demo, CC BY 3.0)"
else
  echo "ffmpeg not found; skipped ref-photo.jpg. Install ffmpeg or extract a still from squat-demo.webm."
fi

echo "Fixtures ready in $dir"
