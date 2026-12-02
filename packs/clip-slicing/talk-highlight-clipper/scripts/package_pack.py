#!/usr/bin/env python3
"""Build <pack_id>-<version>.zip from this pack folder (id and version come from manifest.json).

Usage:
  python3 -I scripts/package_pack.py [--pack-dir DIR] [--out-dir DIR]

  --pack-dir  the pack folder (default: the folder above scripts/)
  --out-dir   where the zip is written (default: a `dist` folder next to the pack folder)

Steps: run the check_pack validation; refuse if local.json exists; scan text files for absolute personal paths;
write a deterministic zip (sorted entries, fixed timestamps from file mtimes, 0o644 / 0o755 permissions);
reopen it and test it. Zip entry names are `<pack_id>/<relative path>` with forward slashes.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
import zipfile
from pathlib import Path
from typing import List

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _common  # noqa: F401,E402  (makes stdout UTF-8 on Windows)

EXCLUDE_DIRS = {"__pycache__", ".git", "dist"}
EXCLUDE_FILES = {".DS_Store", "Thumbs.db", "local.json"}
EXCLUDE_SUFFIXES = {".pyc"}
TEXT_SUFFIXES = {".md", ".json", ".py", ".txt", ".srt"}
# Absolute personal paths that must never ship (this script and check_pack.py may contain the patterns themselves).
PERSONAL = re.compile(r"/Users/|/home/|C:\\Users\\|~/Movies|~/Downloads", re.I)
SELF_ALLOWED = {"scripts/package_pack.py", "scripts/check_pack.py"}
MIN_ZIP_TIME = (1980, 1, 1, 0, 0, 0)


def fail(msg: str) -> "None":
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def collect(root: Path) -> List[Path]:
    files = []
    for p in root.rglob("*"):
        rel = p.relative_to(root)
        if any(part in EXCLUDE_DIRS for part in rel.parts[:-1]) or (p.is_dir() and p.name in EXCLUDE_DIRS):
            continue
        if not p.is_file() or p.name in EXCLUDE_FILES or p.suffix in EXCLUDE_SUFFIXES:
            continue
        files.append(p)
    return sorted(files, key=lambda p: p.relative_to(root).as_posix())


def scan_paths(root: Path, files: List[Path]) -> List[str]:
    hits = []
    for p in files:
        rel = p.relative_to(root).as_posix()
        if p.suffix.lower() not in TEXT_SUFFIXES or rel in SELF_ALLOWED:
            continue
        try:
            text = p.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as e:
            hits.append(f"{rel}: cannot read as UTF-8 ({e})")
            continue
        for n, line in enumerate(text.splitlines(), 1):
            m = PERSONAL.search(line)
            if m:
                hits.append(f"{rel}:{n}: {m.group(0)}  ...{line.strip()[:60]}")
    return hits


def zip_time(p: Path) -> tuple:
    t = time.localtime(p.stat().st_mtime)[:6]
    return t if t >= MIN_ZIP_TIME else MIN_ZIP_TIME


def build_zip(root: Path, files: List[Path], pack_id: str, out: Path) -> None:
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for p in files:
            name = f"{pack_id}/{p.relative_to(root).as_posix()}"
            info = zipfile.ZipInfo(name, date_time=zip_time(p))
            info.compress_type = zipfile.ZIP_DEFLATED
            mode = 0o755 if p.suffix == ".py" else 0o644
            info.external_attr = (0o100000 | mode) << 16  # regular file + permission bits
            info.create_system = 3  # unix, so the permission bits are honoured
            info.flag_bits |= 0x800  # UTF-8 names
            z.writestr(info, p.read_bytes())


def verify_zip(out: Path, pack_id: str) -> int:
    with zipfile.ZipFile(out) as z:
        bad = z.testzip()
        if bad:
            fail(f"zip test failed at {bad}")
        names = z.namelist()
    for n in names:
        parts = n.split("/")
        if n.startswith("/") or "\\" in n or ".." in parts or not n.startswith(pack_id + "/") or n.endswith("/"):
            fail(f"bad zip entry name: {n!r}")
    return len(names)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--pack-dir", help="pack folder (default: the folder above scripts/)")
    p.add_argument("--out-dir", help="output folder (default: `dist` next to the pack folder)")
    a = p.parse_args()
    root = Path(a.pack_dir).expanduser().resolve() if a.pack_dir else Path(__file__).resolve().parent.parent
    if not root.is_dir():
        fail(f"pack folder not found: {root}")
    out_dir = Path(a.out_dir).expanduser().resolve() if a.out_dir else root.parent / "dist"

    # 1. validation
    import check_pack  # noqa: E402
    problems = check_pack.validate(root)
    if problems:
        fail("check_pack found problems:\n- " + "\n- ".join(problems))
    # 2. local.json must never ship
    if (root / "local.json").exists():
        fail("local.json exists in the pack folder; it holds machine-specific settings. Move or delete it first")
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
    pack_id, version = str(manifest.get("pack") or manifest.get("id", "")), str(manifest.get("version", ""))
    if not pack_id or not version or "/" in pack_id or "\\" in pack_id or ".." in pack_id:
        fail("manifest.json needs a plain `id` and a `version`")
    # 3. personal path scan
    files = collect(root)
    hits = scan_paths(root, files)
    if hits:
        fail("absolute personal paths found:\n- " + "\n- ".join(hits))
    # 4. write and verify
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{pack_id}-{version}.zip"
    build_zip(root, files, pack_id, out)
    n = verify_zip(out, pack_id)
    print(f"wrote {out}")
    print(f"entries: {n}, size: {out.stat().st_size} bytes ({out.stat().st_size / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()
