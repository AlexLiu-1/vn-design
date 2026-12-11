#!/bin/bash
# Step 1 of the footage workflow: one numbered thumbnail per source clip (frame at 40% of the clip) + the index list.
#   SRC=<folder with clips> [WORK=./work] [FF=/path/to/ffmpeg] bash thumbs.sh
# Writes: $WORK/chrono.txt (index list, one "key|name" per line, 0-based), $WORK/th/000.jpg ..., $WORK/list.txt (index|name|duration), $WORK/thumbs.done
# Then make the numbered contact sheets:  powershell -File make_sheets.ps1 -ThDir $WORK/th -OutDir $WORK/sheets
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
[ -d "${SRC:-}" ] || die "set SRC=<folder with the source clips>"
resolve_ffmpeg
D="$SRC"
SP="${WORK:-./work}"
mkdir -p "$SP/th"
rm -f "$SP/chrono.txt"
load_names "$D" "$SP"
: > "$SP/list.txt"
i=0
for b in "${NAMES[@]}"; do
  n=$(printf "%03d" $i)
  d=$(dur_of "$D/$b")
  s=$(awk -v d="${d:-0}" 'BEGIN{printf "%.2f", d*0.4}')
  "$FF" -v error -y -ss "$s" -i "$D/$b" -frames:v 1 -vf "scale=-2:200" "$SP/th/$n.jpg" </dev/null
  echo "$n|$b|dur=$d" >> "$SP/list.txt"
  i=$((i+1))
done
echo "done $i" > "$SP/thumbs.done"
echo "thumbnails: $i  (index list: $SP/list.txt)"
