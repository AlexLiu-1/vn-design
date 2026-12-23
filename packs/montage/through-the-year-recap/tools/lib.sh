#!/bin/bash
# lib.sh - shared helpers for the shell tools. Source it; do not run it.
#   . "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
# Nothing here points at a particular machine. Everything is found on PATH or given by environment variables:
#   FF    ffmpeg executable (default: the first "ffmpeg" on PATH)
#   SRC   folder with the source clips
#   WORK  work folder (default ./work)
#   OUT   output folder
# Use paths that bash understands (/c/<your-folder>/clips on Git Bash for Windows; no backslashes).

die () { echo "error: $*" >&2; exit 2; }

resolve_ffmpeg () {
  FF="${FF:-$(command -v ffmpeg 2>/dev/null || true)}"
  [ -n "$FF" ] && [ -x "$FF" ] || die "ffmpeg not found. Put it on PATH or set FF=/path/to/ffmpeg"
}

# Video encoder arguments. Prefer libx264; some bundled ffmpeg builds (e.g. CapCut's) lack it and only have the
# Windows Media Foundation encoder h264_mf. Override with VENC="-c:v ... " if you want something else.
video_encoder () {
  if [ -n "${VENC:-}" ]; then echo "$VENC"; return; fi
  if "$FF" -hide_banner -encoders 2>/dev/null </dev/null | grep -q " libx264 "; then
    echo "-c:v libx264 -preset fast -b:v 16M"
  elif "$FF" -hide_banner -encoders 2>/dev/null </dev/null | grep -q " h264_mf "; then
    echo "-c:v h264_mf -b:v 16M"
  else
    die "no H.264 encoder (libx264 / h264_mf) in this ffmpeg; set VENC"
  fi
}

# Source file names, one per line, in the order the contact sheet uses.
# Names that carry a date sort by that date (VID_YYYYMMDD_hhmmss, TG-YYYYMMDD-..., lv_0_YYYYMMDDhhmmss, YYYY-MM-DD hh.mm.ss);
# everything else sorts by name. thumbs.sh writes the result to $WORK/chrono.txt as "key|name"; the other tools read it back
# so that "index N" means the same file everywhere.
build_chrono () { # $1 = source dir, $2 = output file
  ls -1 "$1" | while IFS= read -r b; do
    [ -f "$1/$b" ] || continue
    case "$b" in
      VID_*)  k="${b:4:8}${b:13:6}" ;;
      TG-*)   k="${b:3:4}${b:8:2}${b:11:2}${b:14:6}" ;;
      lv_0_*) k="${b:5:14}" ;;
      20*-*)  k="${b:0:4}${b:5:2}${b:8:2}${b:11:6}" ;;
      *)      k="00000000000000" ;;
    esac
    echo "$k|$b"
  done | LC_ALL=C sort > "$2"
}

load_names () { # $1 = source dir, $2 = work dir ; fills the array NAMES (0-based)
  mkdir -p "$2"
  [ -f "$2/chrono.txt" ] || build_chrono "$1" "$2/chrono.txt"
  NAMES=()
  while IFS= read -r line; do NAMES+=("${line#*|}"); done < "$2/chrono.txt"
}

dur_of () { # $1 = file ; prints duration in seconds (2 decimals)
  "$FF" -hide_banner -i "$1" 2>&1 </dev/null | grep -o "Duration: [0-9:.]*" | head -1 | cut -d' ' -f2 \
    | awk -F: '{printf "%.2f", $1*3600+$2*60+$3}'
}
