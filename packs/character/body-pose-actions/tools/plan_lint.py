"""Check a VN plan (plan.json) against VN's limits BEFORE spending tool calls on it.

  python3 plan_lint.py plan.json          exit code 1 if there are errors

Plan format: see references/vn-plan.md. In short: {"canvas": [w, h], "total_sec": 20, "operations": [
  {"tool": "add_svg", "key": "shot0_world", "args": {"path": ABS.svg, "atSec": 0, "durationSec": 3.45, "frame": {x, y, width, height}}},
  {"tool": "set_keyframes", "key": "shot0_world", "args": {"replace": true, "keyframes": [{"atSec": .., "x": .., "y": .., "scale": ..}]}}]}
Limits come from the VN MCP tool schemas (2026-12) and from mistakes made with real projects.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

EASING = {"linear", "ease", "ease-in", "ease-out", "cubic", "cubic-in", "cubic-out", "quart", "quart-in", "quart-out",
          "circ", "circ-in", "circ-out", "back", "back-in", "back-out", "stutter-1", "stutter-2", "stutter-3",
          "damp-1", "damp-2", "damp-3", "damp-4", "damp-5", "damp-6", "custom"}
EPS = 1e-6
MAX_FRAME, MAX_KEYFRAMES, MIN_KF_GAP = 10.0, 50, 0.05


def lint(plan: dict[str, Any]) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warns: list[str] = []
    total = plan.get("total_sec")
    if not isinstance(total, (int, float)) or total <= 0:
        errors.append("plan.total_sec is missing: the main track length must be known (overlays cannot end after it)")
        total = float("inf")
    items: dict[str, tuple[float, float]] = {}
    for i, op in enumerate(plan.get("operations", [])):
        where = f"op {i} ({op.get('tool')} {op.get('key')})"
        a = op.get("args", {})
        if op.get("tool") == "add_overlay":                 # a rendered clip (a shot VN cannot draw from SVG: perspective or overhead camera)
            key = op["key"]
            if key in items:
                errors.append(f"{where}: duplicate key")
            at, dur = a.get("atSec"), a.get("durationSec")
            if not isinstance(at, (int, float)) or not isinstance(dur, (int, float)) or at < 0 or dur <= 0:
                errors.append(f"{where}: atSec / durationSec missing or invalid")
                continue
            if at + dur > total + 1e-3:
                errors.append(f"{where}: ends at {at + dur:g} s, after the main track ({total:g} s)")
            items[key] = (float(at), float(dur))
            if not str(a.get("path", "")).endswith((".mp4", ".mov", ".m4v")) or not Path(a["path"]).is_file():
                errors.append(f"{where}: path must be an existing absolute .mp4/.mov/.m4v file")
        elif op.get("tool") == "add_svg":
            key = op["key"]
            if key in items:
                errors.append(f"{where}: duplicate key")
            at, dur = a.get("atSec"), a.get("durationSec")
            if not isinstance(at, (int, float)) or at < 0:
                errors.append(f"{where}: atSec must be >= 0")
                continue
            if not isinstance(dur, (int, float)) or dur <= 0:
                errors.append(f"{where}: durationSec must be > 0")
                continue
            if at + dur > total + 1e-3:
                errors.append(f"{where}: ends at {at + dur:g} s, after the main track ({total:g} s) - VN refuses an overlay that would end after it")
            items[key] = (float(at), float(dur))
            fr = a.get("frame") or {}
            for k in ("x", "y", "width", "height"):
                if not isinstance(fr.get(k), (int, float)):
                    errors.append(f"{where}: frame.{k} missing")
            for k in ("width", "height"):
                v = fr.get(k)
                if isinstance(v, (int, float)) and not 0 < v <= MAX_FRAME:
                    errors.append(f"{where}: frame.{k} = {v} (must be in (0, {MAX_FRAME:g}])")
            lint_svg(where, a.get("path"), errors, warns)
        elif op.get("tool") == "set_keyframes":
            key = op["key"]
            if key not in items:
                errors.append(f"{where}: set_keyframes before add_svg of the same key")
                continue
            at, dur = items[key]
            kfs = a.get("keyframes", [])
            if len(kfs) > MAX_KEYFRAMES:
                errors.append(f"{where}: {len(kfs)} keyframes (max {MAX_KEYFRAMES} per call)")
            last = None
            for kf in kfs:
                t = kf.get("atSec")
                if not isinstance(t, (int, float)) or t < at - EPS or t > at + dur + EPS:
                    errors.append(f"{where}: keyframe at {t} is outside the item's time range [{at:g}, {at + dur:g}]")
                if last is not None and isinstance(t, (int, float)) and t - last < MIN_KF_GAP - EPS:
                    errors.append(f"{where}: keyframes at {last:g} and {t:g} are closer than {MIN_KF_GAP} s")
                last = t if isinstance(t, (int, float)) else last
                for k in ("x", "y"):
                    if k in kf and not 0.0 <= kf[k] <= 1.0:
                        errors.append(f"{where}: keyframe {k}={kf[k]} outside 0-1 (it is the item's CENTRE on screen; to move an item off-screen animate inside the SVG instead)")
                if "scale" in kf and not 0.05 <= kf["scale"] <= 20:
                    errors.append(f"{where}: scale {kf['scale']} outside 0.05-20")
                if "opacity" in kf and not 0 <= kf["opacity"] <= 1:
                    errors.append(f"{where}: opacity outside 0-1")
                if "rotation" in kf and abs(kf["rotation"]) > 3600:
                    errors.append(f"{where}: rotation outside +-3600")
                if kf.get("easing") not in (None, *EASING):
                    errors.append(f"{where}: unknown easing {kf['easing']!r}")
        else:
            errors.append(f"{where}: unsupported tool (supported: add_svg, add_overlay, set_keyframes)")
    spans = list(items.values())
    peak = max((sum(1 for a2, d2 in spans if a2 - EPS <= a < a2 + d2 - EPS) for a, _ in spans), default=0)
    if peak > 12:
        warns.append(f"{peak} overlays are on screen at the same time (VN's layer cap is not documented; check the layers after adding)")
    return errors, warns


def lint_svg(where: str, path: Any, errors: list[str], warns: list[str]) -> None:
    if not isinstance(path, str) or not Path(path).is_absolute() or not path.endswith(".svg"):
        errors.append(f"{where}: path must be an absolute .svg path (VN cannot read relative paths)")
        return
    p = Path(path)
    if not p.exists():
        errors.append(f"{where}: file not found: {path}")
        return
    text = p.read_text(encoding="utf-8", errors="replace")
    if not re.search(r"<svg[^>]*\bviewBox=", text) and not re.search(r"<svg[^>]*\bwidth=", text):
        errors.append(f"{where}: the SVG needs a viewBox (or width and height)")
    if "<script" in text or re.search(r'href="https?:', text):
        errors.append(f"{where}: scripts and external files are ignored by VN")
    if len(text) > 2_000_000:
        warns.append(f"{where}: SVG is {len(text) // 1000} KB (large; animation redraws every frame)")
    if text.count("<animate") > 3000:
        warns.append(f"{where}: {text.count('<animate')} animate elements (heavy; consider fewer frames)")


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        sys.exit(__doc__)
    errors, warns = lint(json.loads(Path(argv[0]).read_text(encoding="utf-8")))
    for w in warns:
        sys.stdout.write(f"warning: {w}\n")
    for e in errors:
        sys.stdout.write(f"ERROR: {e}\n")
    sys.stdout.write(f"{len(errors)} error(s), {len(warns)} warning(s)\n")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
