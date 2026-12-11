#!/bin/bash
# Step 2 of the footage workflow (landscape clips): cut small 1920x1080 / 30 fps / silent slices of the chosen clips. Sources are only read.
#   SRC=<clips folder> OPEN=<index> END=<index> MOMENTS="i j k ..." [OUT=./recap-slices] [WORK=./work] [FF=...] bash make_slices.sh
# Indexes are the numbers on the contact sheet (thumbs.sh -> make_sheets.ps1; 0-based). Print the list with:  LIST=1 SRC=<folder> bash make_slices.sh
#   OPEN     clip for the opening shot (calm, long, not too bright)      OPEN_LEN   seconds, default 12.4 (from the clip start)
#   END      clip for the final shot (calm)                              END_LEN    seconds, default 1.4 (from END_START, default 1.0)
#   MOMENTS  clips for the fast cuts, one slice of SLICE_LEN (default 2.6 s) each, starting at 40% of the clip (clamped).
#            One slice serves two cuts: the first cut uses 0.2 s into the slice, the second 1.6 s into it (tools/gen.js).
# Output files: A_open_<OPEN_LEN>.mp4, Z_end_<END_LEN>.mp4, M_<index, 2+ digits>.mp4 in $OUT.
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
[ -d "${SRC:-}" ] || die "set SRC=<folder with the source clips>"
resolve_ffmpeg
SP="${WORK:-./work}"
load_names "$SRC" "$SP"
if [ -n "${LIST:-}" ]; then
  i=0; for b in "${NAMES[@]}"; do printf "%03d|%s|%s\n" $i "$b" "$(dur_of "$SRC/$b")"; i=$((i+1)); done; exit 0
fi
[ -n "${OPEN:-}" ] && [ -n "${END:-}" ] && [ -n "${MOMENTS:-}" ] || die "set OPEN=<index> END=<index> MOMENTS=\"<indexes>\" (see LIST=1)"
OUT="${OUT:-./recap-slices}"
OPEN_LEN="${OPEN_LEN:-12.4}"; END_LEN="${END_LEN:-1.4}"; END_START="${END_START:-1.0}"; SLICE_LEN="${SLICE_LEN:-2.6}"
mkdir -p "$OUT"
ENC=$(video_encoder)
cut_one () { # idx start len outname
  local f="$SRC/${NAMES[$1]}"
  [ -f "$f" ] || die "no clip with index $1"
  "$FF" -v error -y -ss "$2" -i "$f" -t "$3" -an \
    -vf "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p" \
    $ENC "$OUT/$4.mp4" </dev/null
}
cut_one "$OPEN" 0 "$OPEN_LEN" "A_open_${OPEN_LEN}"; echo "A  idx=$OPEN ${NAMES[$OPEN]}"
cut_one "$END" "$END_START" "$END_LEN" "Z_end_${END_LEN}"; echo "Z  idx=$END ${NAMES[$END]}"
n=0
for i in $MOMENTS; do
  d=$(dur_of "$SRC/${NAMES[$i]}")
  s=$(awk -v d="$d" -v L="$SLICE_LEN" 'BEGIN{s=d*0.4; if (s>d-L-0.2) s=d-L-0.2; if (s<0) s=0; printf "%.2f", s}')
  num=$(printf "%02d" "$i")
  cut_one "$i" "$s" "$SLICE_LEN" "M_$num"
  echo "M_$num ${NAMES[$i]} dur=$d start=$s"
  n=$((n+1))
done
echo "moments: $n   files in $OUT: $(ls "$OUT" | wc -l)"
echo done > "$SP/slices.done"
