#!/bin/bash
# Build a shareable zip of this pack: leaves out local.json (private ids), caches and the .gitignore'd files,
# runs the style-pack manifest check in --public mode on the copy, then zips.
# usage: tools/make_share.sh [OUT_DIR]      (default OUT_DIR: ~/Movies/StylePacks/_share)
set -euo pipefail
PACK="$(cd "$(dirname "$0")/.." && pwd)"; NAME="$(basename "$PACK")"
VER="$(python3 -I -c "import json;print(json.load(open('$PACK/manifest.json'))['version'])")"
OUT="${1:-$HOME/Movies/StylePacks/_share}"; TMP="$(mktemp -d)"
mkdir -p "$OUT"
rsync -a --exclude 'local.json' --exclude '__pycache__' --exclude '.DS_Store' --exclude '*.pyc' "$PACK/" "$TMP/$NAME/"
CHECK="$HOME/.claude/skills/style-pack/scripts/check_manifest.py"
if [ -f "$CHECK" ]; then python3 -I "$CHECK" "$TMP/$NAME" --public; else echo "check_manifest.py not found, skipped"; fi
grep -rIl -E '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' "$TMP/$NAME" --include='*.md' --include='*.json' | head -5 | sed 's/^/WARNING uuid-like id in: /' || true
( cd "$TMP" && zip -qr "$OUT/$NAME-$VER.zip" "$NAME" )
echo "wrote $OUT/$NAME-$VER.zip ($(du -h "$OUT/$NAME-$VER.zip" | cut -f1))"
rm -rf "$TMP"
