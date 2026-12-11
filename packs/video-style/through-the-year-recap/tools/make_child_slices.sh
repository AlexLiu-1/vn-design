#!/bin/bash
# Step 2 of the footage workflow (portrait clips, e.g. phone videos): cut 16:9 1920x1080 / 30 fps / silent slices with the sharp
# portrait picture in the centre and a blurred copy of the same picture behind it. Sources are only read.
#   SRC=<clips folder> OPEN=<index> END=<index> MOMENTS="i j k ..." [OUT=./recap-slices] [WORK=./work] [FF=...] bash make_child_slices.sh
# Indexes are the numbers on the contact sheet (thumbs.sh -> make_sheets.ps1; 0-based), in age/date order if the file names carry dates.
#   OPEN     clip for the opening shot (calm, long)        OPEN_LEN  default 12.4     OPEN_START  default 1.0 (clamped to the clip)
#   END      clip for the final shot (calm)                END_LEN   default 1.4
#   MOMENTS  clips for the fast cuts, one slice of SLICE_LEN (default 1.0 s) each, starting at 30% of the clip (clamped).
#            One slice serves one cut (tools/gen.js uses 0.2 s into the slice).
# Output files: A_open_<OPEN_LEN>.mp4, Z_end_<END_LEN>.mp4, M_<index, 3 digits>.mp4 in $OUT.
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
[ -d "${SRC:-}" ] || die "set SRC=<folder with the source clips>"
resolve_ffmpeg
SP="${WORK:-./work}"
load_names "$SRC" "$SP"
[ -n "${OPEN:-}" ] && [ -n "${END:-}" ] && [ -n "${MOMENTS:-}" ] || die "set OPEN=<index> END=<index> MOMENTS=\"<indexes>\" (index list: $SP/chrono.txt, 0-based)"
OUT="${OUT:-./recap-slices}"
OPEN_LEN="${OPEN_LEN:-12.4}"; END_LEN="${END_LEN:-1.4}"; OPEN_START="${OPEN_START:-1.0}"; SLICE_LEN="${SLICE_LEN:-1.0}"
mkdir -p "$OUT"
ENC=$(video_encoder)
VF="split[a][b];[a]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,scale=96:54,scale=1920:1080:flags=bicubic[bg];[b]scale=-2:1080[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=30,format=yuv420p"
cut_one () { # idx start len outname
  local f="$SRC/${NAMES[$1]}"
  [ -f "$f" ] || die "no clip with index $1"
  "$FF" -v error -y -ss "$2" -i "$f" -t "$3" -an -vf "$VF" $ENC "$OUT/$4.mp4" </dev/null
}
d=$(dur_of "$SRC/${NAMES[$OPEN]}"); s=$(awk -v d="$d" -v L="$OPEN_LEN" -v s0="$OPEN_START" 'BEGIN{s=s0; if (s>d-L-0.2) s=d-L-0.2; if (s<0) s=0; printf "%.2f", s}')
cut_one "$OPEN" "$s" "$OPEN_LEN" "A_open_${OPEN_LEN}"; echo "A  idx=$OPEN ${NAMES[$OPEN]} dur=$d start=$s"
d=$(dur_of "$SRC/${NAMES[$END]}"); s=$(awk -v d="$d" -v L="$END_LEN" 'BEGIN{s=d*0.3; if (s>d-L-0.2) s=d-L-0.2; if (s<0) s=0; printf "%.2f", s}')
cut_one "$END" "$s" "$END_LEN" "Z_end_${END_LEN}"; echo "Z  idx=$END ${NAMES[$END]} dur=$d start=$s"
n=0
for i in $MOMENTS; do
  d=$(dur_of "$SRC/${NAMES[$i]}")
  s=$(awk -v d="$d" -v L="$SLICE_LEN" 'BEGIN{s=d*0.3; if (s>d-L-0.2) s=d-L-0.2; if (s<0) s=0; printf "%.2f", s}')
  num=$(printf "%03d" "$i")
  cut_one "$i" "$s" "$SLICE_LEN" "M_$num"
  echo "M_$num ${NAMES[$i]} dur=$d start=$s"
  n=$((n+1))
done
echo "moments: $n   files in $OUT: $(ls "$OUT" | wc -l)"
echo done > "$SP/child_slices.done"
