"""Draw every body x arms x legs combination and every prop on contact-sheet SVGs (the pack's own
"stickmanly"): reusable/pose-sheet/poses.svg and props.svg, plus PNGs when macOS qlmanage is available.

  python3 -m engine.pose_sheet [OUT_DIR]
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from . import props, stickman
from .svgkit import Canvas, doc

PACK = Path(__file__).resolve().parent.parent
CELL = (320, 420)

PROP_DEMO = {  # name -> args that make a sensible thumbnail (anchor at the cell centre unless noted)
    "floor": {"w": 260}, "desk": {"w": 240, "h": 120}, "desk_top": {"w": 240}, "chair": {}, "sofa": {"s": 0.6},
    "clock_face": {}, "hand": {"angle": 120}, "timer": {"s": 0.8}, "mountain": {"s": 0.3}, "flag": {},
    "step_block": {}, "stairs": {"s": 0.4}, "door": {"s": 0.5}, "table": {"s": 0.8}, "phone": {}, "phone_flat": {},
    "notebook": {}, "pen": {}, "barbell": {"s": 0.5}, "sticky": {}, "tape": {}, "speech_bubble": {"s": 0.45},
    "thought_bubble": {"s": 0.55}, "dots": {}, "battery": {"level": 1}, "brain": {"s": 0.8}, "bell": {}, "chat": {},
    "window": {}, "phone_icon": {}, "check": {}, "cross": {"size": 160}, "arrow": {}, "rays": {}, "spark": {},
    "question_mark": {}, "exclaim": {}, "drop": {}, "dashed": {}, "lines": {}, "paper_stack": {"s": 0.8}, "room_box": {},
}


def poses_svg() -> str:
    combos = [(b, a, l) for b in stickman.BODIES for a in stickman.ARMS for l in stickman.LEGS
              if (b == "sit") == (l == "sit") and (b == "recline") == (l == "recline")]
    cols = 13
    rows = (len(combos) + cols - 1) // cols
    side = max(CELL[0] * cols, CELL[1] * rows)          # square, so qlmanage's square thumbnail shows it all
    cv = Canvas(side, side, unit=1.0)
    out = []
    for i, (b, a, l) in enumerate(combos):
        cx, cy = (i % cols) * CELL[0] + CELL[0] / 2, (i // cols) * CELL[1]
        hip_y = (cy + 220) / cv.h
        out.append(stickman.figure(cv, cx / cv.w, hip_y, b, a, l, s=0.6))
        out.append(f'<rect x="{cx-150}" y="{cy+400}" width="300" height="1" fill="#000000"/>')
    return doc(cv, "".join(out), background=False), combos


def props_svg() -> str:
    names = sorted(props.PROPS)
    cols = 7
    rows = (len(names) + cols - 1) // cols
    side = max(CELL[0] * cols, CELL[1] * rows)
    cv = Canvas(side, side, unit=1.0)
    out = []
    for i, n in enumerate(names):
        cx, cy = (i % cols) * CELL[0] + CELL[0] / 2, (i // cols) * CELL[1] + CELL[1] / 2
        args = dict(PROP_DEMO.get(n, {}))
        s = args.pop("s", 1.0)
        x, y = cx / cv.w, cy / cv.h
        if n in ("arrow",):
            args["to"] = ((cx + 100) / cv.w, (cy - 60) / cv.h)
            x = (cx - 100) / cv.w
        if n == "dashed":
            args["points"] = [((cx + 120) / cv.w, (cy - 40) / cv.h)]
            x = (cx - 120) / cv.w
        if n == "room_box":
            x, y = (cx - 120) / cv.w, (cy - 100) / cv.h
            args["to"] = ((cx + 120) / cv.w, (cy + 100) / cv.h)
        if n in ("door", "step_block", "stairs"):
            x, y = (cx - 60) / cv.w, (cy + 100) / cv.h
        out.append(props.draw(cv, n, x=x, y=y, s=s, **args))
    return doc(cv, "".join(out), background=False), names


def main(argv: list[str]) -> int:
    out = Path(argv[0]) if argv else PACK / "reusable" / "pose-sheet"
    out.mkdir(parents=True, exist_ok=True)
    p_svg, combos = poses_svg()
    r_svg, names = props_svg()
    (out / "poses.svg").write_text(p_svg, encoding="utf-8")
    (out / "props.svg").write_text(r_svg, encoding="utf-8")
    index = ["# 姿势与道具索引", "", "poses.svg 从左到右、从上到下：", ""]
    index += [f"{i + 1}. body={b} arms={a} legs={l}" for i, (b, a, l) in enumerate(combos)]
    index += ["", "props.svg 从左到右、从上到下：", ""] + [f"{i + 1}. {n}" for i, n in enumerate(names)]
    (out / "INDEX.md").write_text("\n".join(index) + "\n", encoding="utf-8")
    try:
        subprocess.run(["qlmanage", "-t", "-s", "2400", "-o", str(out), str(out / "poses.svg"), str(out / "props.svg")],
                       check=True, capture_output=True, timeout=60)
    except (OSError, subprocess.SubprocessError) as e:
        print(f"PNG skipped: {e}")
    print(f"{len(combos)} poses, {len(names)} props -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
