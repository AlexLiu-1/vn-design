#!/usr/bin/env python3
"""Black / blank frame check from frames that VN MCP extracted (no ffmpeg needed).

Recipe:
  1. VN `extract_frame` on the exported mp4: inputPath, timesSec every 0.5 s (max 100 per call), maxSize 192,
     outputDir = a folder under Movies. It writes <name>_frames/frame_NNN_T.TTTs.png.
  2. python3 check_black_frames.py <that _frames folder> [--dark 100] [--blank 0.0005]

For a white-background video: a black or fading frame has a low mean luminance (--dark, 0-255, default 100);
a blank frame has almost no dark pixels (--blank = fraction of pixels < 128, default 0.0005).
Exit code 1 when a frame is flagged. Needs Pillow (python3 -c "import PIL"); use a plain python3, not -I,
if Pillow lives in the user site-packages. Dark-background styles (A1 dark, B3): swap the two tests.
"""
import glob
import re
import sys
from pathlib import Path

from PIL import Image, ImageStat

a = sys.argv[1:]
folder = Path(a[0])
dark = float(a[a.index("--dark") + 1]) if "--dark" in a else 100
blank = float(a[a.index("--blank") + 1]) if "--blank" in a else 0.0005
rows = []
for f in sorted(glob.glob(str(folder / "frame_*.png"))):
    t = float(re.search(r"_(\d+\.\d+)s", f).group(1))
    im = Image.open(f).convert("L")
    mean = ImageStat.Stat(im).mean[0]
    ink = sum(im.histogram()[:128]) / (im.width * im.height)
    rows.append((t, mean, ink))
if not rows:
    sys.exit("no frame_*.png in " + str(folder))
bad = [(t, m, i) for t, m, i in rows if m < dark or i < blank]
print(f"{len(rows)} frames, mean luminance {min(r[1] for r in rows):.1f}-{max(r[1] for r in rows):.1f}")
print("flagged:", ", ".join(f"{t:.1f}s (mean {m:.0f}, ink {i*100:.2f}%)" for t, m, i in bad) or "none")
sys.exit(1 if bad else 0)
