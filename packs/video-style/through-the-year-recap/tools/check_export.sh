#!/bin/bash
# Post-export self-check for the "recap mini-vlog" style (style R).
# Usage: bash check_export.sh <exported.mp4> [ffmpeg path]     (ffmpeg: 2nd argument, or FF=..., or the first ffmpeg on PATH)
# Checks: duration/streams, ending really goes to black (incl. 4-px edge strips), intro mattes cover the picture, abrupt changes in the zoom window, loudness.
# Needs an ffmpeg with the scene, ebur128 and scale filters (a standard build; CapCut's bundled one also works).
F="$1"
FF="${2:-${FF:-$(command -v ffmpeg 2>/dev/null)}}"
[ -f "$F" ] || { echo "usage: bash check_export.sh <exported.mp4> [ffmpeg path]   (ffmpeg: 2nd argument, or FF=..., or on PATH)"; exit 2; }
[ -n "$FF" ] && [ -x "$FF" ] || { echo "error: ffmpeg not found; put it on PATH, set FF=..., or pass it as the 2nd argument"; exit 2; }

echo "== 1. duration and streams"
"$FF" -hide_banner -i "$F" 2>&1 | grep -E "Duration|Stream #0:0|Stream #0:1" | sed 's/^ *//'

echo "== 2. ending: average colour of frames near the end (must reach 0 0 0 and stay there)"
for off in 1.2 0.8 0.5 0.3 0.15 0.08; do
  v=$("$FF" -v error -sseof -$off -i "$F" -frames:v 1 -vf "scale=1:1" -f rawvideo -pix_fmt rgb24 - </dev/null | od -An -tu1 | tr -s ' ')
  echo "   ${off}s before end: rgb=${v:- (no frame)}"
done

echo "== 2b. ending: 4-px edge strips of the last frame (R channel; must all be 0 - a whole-frame average cannot show a 2-px edge)"
edge () { "$FF" -v error -sseof -0.08 -i "$F" -frames:v 1 -vf "crop=$1,scale=1:1" -f rawvideo -pix_fmt rgb24 - </dev/null | od -An -tu1 | tr -s ' ' | cut -d' ' -f2; }
echo "   right=$(edge 4:1080:1916:0)  left=$(edge 4:1080:0:0)  top=$(edge 1920:4:0:0)  bottom=$(edge 1920:4:0:1076)   (assumes 1920x1080)"

echo "== 2c. intro 0.1-4.0 s: 3-px edge strips of every frame (the black mattes must cover the picture; 0.0-0.1 s has no matte and is skipped)"
"$FF" -v error -t 4.0 -i "$F" -an -vf "split=4[a][b][c][d];[a]crop=3:1080:1917:0,scale=1:1,format=gray[r];[b]crop=3:1080:0:0,scale=1:1,format=gray[l];[c]crop=1920:3:0:0,scale=1:1,format=gray[t];[d]crop=1920:3:0:1077,scale=1:1,format=gray[bo];[r][l][t][bo]hstack=inputs=4" -f rawvideo - </dev/null \
  | od -An -tu1 -v | awk '{for(i=1;i<=NF;i++){a[k++]=$i; if(k==4){n++; t=(n-1)/30; if (t>=0.1) {tot++; if(a[0]>1||a[1]>1||a[2]>1||a[3]>1){bad++; if(bad<=5) printf "   t=%.2fs right=%d left=%d top=%d bottom=%d\n",t,a[0],a[1],a[2],a[3]}} k=0}}} END {printf "   frames with a non-black edge: %d of %d (must be 0)\n", bad+0, tot}'
# (od -w is GNU-only, so the 4 values per frame are regrouped in awk; works with the BSD od of macOS too)
echo "   (from 4.0 s on the zoom makes the glyph strokes reach the edges: picture at an edge there is normal)"

echo "== 3. zoom-through window 3.0-6.5s: abrupt frame-to-frame changes (scene score > 0.03)"
"$FF" -hide_banner -ss 3 -t 3.5 -i "$F" -an -vf "select='gt(scene,0.03)',metadata=print:file=-" -f null - 2>/dev/null \
  | grep -E "pts_time|scene_score" | paste - - \
  | awk '{for(i=1;i<=NF;i++){ if($i ~ /^pts_time:/){split($i,a,":"); t=a[2]+3} if($i ~ /scene_score=/){split($i,b,"="); sc=b[2]} } printf "   t=%.2fs  score=%s\n", t, sc}'
echo "   (expected: only the zoom start near 4.03s; anything between 4.7s and 5.3s means a glitch)"

echo "== 4. loudness (target about -14 LUFS)"
"$FF" -hide_banner -nostats -i "$F" -vn -af ebur128=peak=true -f null - 2>&1 | awk '/Summary:/{s=1} s' | grep -E "^ *(I|LRA|Peak):" | sed 's/^ */   /'
