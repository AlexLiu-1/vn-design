"""A one-colour PNG, standard library only (the background block for a VN project; replaces the old ffmpeg one-liner).

  python3 tools/solid_png.py "#1B2644" 1920 1080 ~/Movies/VN/MCP/inbox/bg.png
"""
from __future__ import annotations

import re
import struct
import sys
import zlib
from pathlib import Path


def _chunk(kind: bytes, body: bytes) -> bytes:
    return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))


def solid_png(color: str, width: int, height: int) -> bytes:
    m = re.fullmatch(r"#?([0-9a-fA-F]{6})", color)
    if not m or width < 1 or height < 1:
        raise ValueError(f"need a #RRGGBB colour and a positive size, got {color!r} {width}x{height}")
    row = b"\x00" + bytes.fromhex(m.group(1)) * width
    return (b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
            + _chunk(b"IDAT", zlib.compress(row * height, 9)) + _chunk(b"IEND", b""))


def main(argv: list[str]) -> int:
    if len(argv) != 4:
        print(__doc__)
        return 2
    try:
        data = solid_png(argv[0], int(argv[1]), int(argv[2]))
    except ValueError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    Path(argv[3]).expanduser().write_bytes(data)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
