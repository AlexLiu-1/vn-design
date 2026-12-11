#!/usr/bin/env python3
"""Copy a media file into a destination folder (normally the VN inbox reported by VN get_workspace).

VN can only read the Movies and Pictures folders and its own workspace. If a source video lives elsewhere,
copy it into the inbox first and open the copy. This script does that on macOS, Windows and Linux.

Usage:
  python3 -I scripts/stage_media.py <source> --dest <folder> [--name NEW_NAME] [--force]

  <source>   media file (spaces are fine; ~ is expanded)
  --dest     destination folder, e.g. the inbox folder from VN get_workspace.
             Created only if its parent folder already exists.
  --name     file name for the copy (default: the source file name)
  --force    overwrite an existing destination file (default: refuse)

On macOS an APFS clone (cp -c) is tried first (instant, no extra disk space); otherwise shutil.copy2 is used.
Prints the absolute destination path and size. Exit code is non-zero on any failure.
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Optional

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _common  # noqa: F401,E402  (makes stdout UTF-8 on Windows)


def fail(msg: str) -> "None":
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def try_clone(src: Path, dst: Path) -> bool:
    """macOS only: copy-on-write clone with `cp -c`. Returns True on success."""
    if sys.platform != "darwin":
        return False
    try:
        r = subprocess.run(["cp", "-c", str(src), str(dst)], capture_output=True, text=True,
                           encoding="utf-8", errors="replace")
    except OSError:
        return False
    if r.returncode == 0 and dst.exists():
        return True
    if dst.exists():  # a failed clone may leave a partial file; remove it before the fallback
        try:
            dst.unlink()
        except OSError:
            pass
    return False


def stage(source: str, dest: str, name: Optional[str] = None, force: bool = False) -> Path:
    src = Path(source).expanduser()
    if not src.is_file():
        fail(f"source is not a file: {src}")
    src = src.resolve()
    dest_dir = Path(dest).expanduser()
    if not dest_dir.exists():
        parent = dest_dir.parent
        if not parent.is_dir():
            fail(f"destination folder {dest_dir} does not exist and neither does its parent; "
                 f"use the folder reported by VN get_workspace")
        dest_dir.mkdir()
    elif not dest_dir.is_dir():
        fail(f"destination is not a folder: {dest_dir}")
    dest_dir = dest_dir.resolve()
    if name is not None and (Path(name).name != name or name in ("", ".", "..")):
        fail(f"--name must be a plain file name, not a path: {name!r}")
    dst = dest_dir / (name or src.name)
    if dst.exists():
        if dst.resolve() == src:
            fail("source and destination are the same file")
        if not force:
            fail(f"destination already exists: {dst} (use --force to overwrite)")
        if dst.is_dir():
            fail(f"destination is a folder: {dst}")
        dst.unlink()
    if not try_clone(src, dst):
        try:
            shutil.copy2(str(src), str(dst))
        except OSError as e:
            fail(f"copy failed: {e}")
    if not dst.is_file() or dst.stat().st_size != src.stat().st_size:
        fail(f"copy looks incomplete: {dst}")
    return dst


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("source", help="media file to copy")
    p.add_argument("--dest", required=True, help="destination folder (the VN inbox from get_workspace)")
    p.add_argument("--name", help="file name for the copy (default: source name)")
    p.add_argument("--force", action="store_true", help="overwrite an existing destination file")
    a = p.parse_args()
    dst = stage(a.source, a.dest, a.name, a.force)
    size = dst.stat().st_size
    print(f"copied to: {dst}")
    print(f"size: {size} bytes ({size / 1048576:.1f} MiB)")


if __name__ == "__main__":
    main()
