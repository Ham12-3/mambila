#!/usr/bin/env bash
# Turn video clips into still frames + one contact sheet per clip.
# Claude Code cannot watch video, but it can read these images.
#
# Usage:  bash scripts/clips_to_frames.sh            (every clip in reference/clips/)
#         bash scripts/clips_to_frames.sh 3          (one frame every 3 seconds, default 2)
# Needs:  ffmpeg  (brew install ffmpeg)
set -euo pipefail
cd "$(dirname "$0")/.."
EVERY="${1:-2}"
command -v ffmpeg >/dev/null || { echo "Install ffmpeg first: brew install ffmpeg"; exit 1; }
shopt -s nullglob nocaseglob
clips=(reference/clips/*.{mp4,mov,m4v,webm,mkv})
[ ${#clips[@]} -eq 0 ] && { echo "No clips in reference/clips/. Add .mp4 or .mov files first."; exit 0; }

for clip in "${clips[@]}"; do
  name="$(basename "${clip%.*}")"
  out="reference/frames/$name"
  mkdir -p "$out"
  echo "-> $name"
  # Stills: one every $EVERY seconds, 1280 px wide (big enough to see detail, small enough to read fast)
  ffmpeg -loglevel error -y -i "$clip" -vf "fps=1/$EVERY,scale=1280:-2" -q:v 3 "$out/frame_%03d.jpg"
  # Contact sheet: up to 16 frames spread over the whole clip, 4x4 grid, with timestamps
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$clip" | cut -d. -f1)
  dur=${dur:-16}; step=$(( dur / 16 )); [ "$step" -lt 1 ] && step=1
  ffmpeg -loglevel error -y -i "$clip" \
    -vf "fps=1/$step,scale=480:-2,drawtext=text='%{pts\:hms}':x=8:y=8:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.5,tile=4x4:padding=4:color=white" \
    -frames:v 1 -q:v 3 "$out/contact_sheet.jpg" 2>/dev/null || \
  ffmpeg -loglevel error -y -i "$clip" -vf "fps=1/$step,scale=480:-2,tile=4x4:padding=4:color=white" -frames:v 1 -q:v 3 "$out/contact_sheet.jpg"
  [ -f "$out/notes.md" ] || printf "# %s\n\nWhat this clip shows (where, season, time of day) and what to copy from it:\n\n- \n" "$name" > "$out/notes.md"
  echo "   $(ls "$out"/frame_*.jpg | wc -l | tr -d ' ') frames + contact_sheet.jpg in $out"
done
echo "Done. Fill in reference/frames/<clip>/notes.md, then run: python3 scripts/index_references.py"
