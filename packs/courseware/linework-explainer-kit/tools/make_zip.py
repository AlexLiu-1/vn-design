#!/usr/bin/env python3
"""Package this pack as a clean, portable zip (macOS and Windows).

  python -I tools/make_zip.py [--out <folder>]        (macOS: python3; Windows: python or py -3)

The archive has one top-level folder named like the pack, forward-slash paths, no hidden or system files
(.DS_Store, __MACOSX, Thumbs.db, .git), fixed timestamps and permissions, and no absolute paths. A .sha256 file is written next to it.
"""
import argparse
import hashlib
import json
import sys
import zipfile
from pathlib import Path

PACK = Path(__file__).resolve().parents[1]
SKIP_NAMES = {".DS_Store", "Thumbs.db", "desktop.ini", "__MACOSX", "__pycache__", ".git", ".gitignore", "local.json"}
STAMP = (2026, 12, 17, 0, 0, 0)          # fixed so the same files always give the same archive


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=None, help="folder for the zip (default: the folder that contains the pack)")
    a = ap.parse_args()
    manifest = json.loads((PACK / "manifest.json").read_text(encoding="utf-8"))
    name, version = manifest["pack"], manifest["version"]
    out_dir = Path(a.out).resolve() if a.out else PACK.parent
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / f"{name}-v{version}.zip"

    files, dirs = [], set()
    for f in sorted(PACK.rglob("*"), key=lambda p: p.relative_to(PACK).as_posix().lower()):
        rel = f.relative_to(PACK)
        if f.resolve() in (target, target.with_name(target.name + ".sha256")):
            continue
        if any(part in SKIP_NAMES or part.startswith("._") for part in rel.parts):
            continue
        if f.is_file():
            files.append(f)
            for parent in rel.parents:
                if parent.as_posix() != ".":
                    dirs.add(parent.as_posix())
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for d in sorted(dirs | {""}):
            arc = f"{name}/{d}/" if d else f"{name}/"
            info = zipfile.ZipInfo(arc, STAMP)
            info.external_attr = (0o40755 << 16) | 0x10
            z.writestr(info, b"")
        for f in files:
            arc = f"{name}/{f.relative_to(PACK).as_posix()}"
            info = zipfile.ZipInfo(arc, STAMP)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            z.writestr(info, f.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    target.with_name(target.name + ".sha256").write_text(f"{digest}  {target.name}\n", encoding="utf-8")
    print(f"wrote {target.name}: {len(files)} files, sha256 {digest}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
