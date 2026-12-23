#!/usr/bin/env python3
"""Refresh the asset list in manifest.json from the files on disk (macOS and Windows).

  python -I tools/make_manifest.py [--version X.Y.Z]        (macOS: python3; Windows: python or py -3)

Every file under reusable/, example/, sheets/ and 00-style-board/ is listed as an asset (path, what it shows, rights, origin, licence), which is what
`vn-design pack check --public` demands. All other fields of manifest.json (summary, docs, vn, inputs, ...) are kept as they are; edit them by hand.
Run it after adding, removing or renaming a file in those folders, then run tools/make_zip.py.
"""
import argparse
import json
import sys
from pathlib import Path

PACK = Path(__file__).resolve().parents[1]
ORIGIN = "made by the pack authors"
LICENSE = "see LICENSE.md"
SKIP_NAMES = {".DS_Store", "Thumbs.db", "desktop.ini", "__pycache__"}


def describe(rel: str):
    parts = rel.split("/")
    stem = Path(rel).stem
    top = parts[0]
    if rel == "00-style-board/style-board.jpg":
        return "style-board", "three frames of the 30 s sample (heading + figure, chart, notes)", "one picture that explains the style"
    if top == "reusable":
        if parts[1] == "svg":
            return "svg", f"SVG: {stem}", "grid overlay and outline props"
        if parts[1] == "figure-library":
            if len(parts) == 3:
                name = parts[2]
                if name == "README.md":
                    return "figure-library", "figure library guide", "how to use and extend the figure kit"
                if name == "library.json":
                    return "figure-library", "index with parameters and pose data", "machine-readable index of the library"
                return "figure-library", f"contact sheet: {stem.replace('sheet-', '')}", "visual reference for choosing a face, pose, preset or action"
            kind = parts[2].replace("-anim", " (animated)")
            return "figure-library", f"{kind}: {stem}", "figure part for SVG overlays"
    if top == "sheets":
        return "sheets", f"contact sheet: {stem.replace('sheet-', '')}", "visual reference for choosing a face, pose, preset or action"
    if top == "example":
        return "example", f"example file: {'/'.join(parts[1:])}", "worked example for the workflow"
    return top, rel, "support file"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", default=None, help="also set the pack version")
    args = ap.parse_args()
    path = PACK / "manifest.json"
    manifest = json.loads(path.read_text(encoding="utf-8"))
    assets = []
    for f in sorted(PACK.rglob("*"), key=lambda p: p.relative_to(PACK).as_posix()):
        if not f.is_file() or f.name in SKIP_NAMES or f.name.startswith("._"):
            continue
        rel = f.relative_to(PACK).as_posix()
        if rel.split("/")[0] not in ("reusable", "example", "sheets", "00-style-board"):
            continue
        category, shows, use = describe(rel)
        assets.append({"path": rel, "module": "video-style", "category": category, "source_time_sec": None, "shows": shows, "use": use,
                       "rights": "reusable", "for_generation": False, "origin": ORIGIN, "license": LICENSE})
    manifest["assets"] = assets
    if args.version:
        manifest["version"] = args.version
    with open(path, "w", encoding="utf-8", newline="\n") as fh:        # LF line ends on every system
        fh.write(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    print(f"{len(assets)} assets, version {manifest['version']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
