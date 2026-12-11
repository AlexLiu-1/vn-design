#!/usr/bin/env python3
"""Turn selected candidates into a per-clip VN build plan (a list of tool-call specs).

This script does NOT call VN. It writes plan.json + one caption SRT per clip; the Agent then runs the
listed calls ONE PROJECT AT A TIME (get_project first, pass expectedRevision, preview_frames after).
Item ids / revisions are only known at run time, so those fields are left as placeholders.

Layouts (see pack.json -> layouts):
  fit_blur (default)  9:16 canvas, whole frame visible, blurred copy behind
  center_crop         9:16 window cut out of the source around --cx (0-1)
  split_two           two regions (--host-rect/--guest-rect, "x,y,w,h" fractions) stacked top/bottom
  landscape_keep      16:9, whole frame

Usage:
  python3 -I build_plan.py --result result.json --srt master.srt --pack pack.json \
      --video /abs/source.mp4 --width 1920 --height 1080 --out-dir work/plan [--layout fit_blur] [--cx 0.5]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import load_json, read_srt, write_json  # noqa: E402
from caption_split import build as build_captions, cfg_from_pack  # noqa: E402
from _common import write_srt  # noqa: E402


def rect(s: str) -> dict:
    x, y, w, h = [float(v) for v in s.split(",")]
    if not (0 <= x < 1 and 0 <= y < 1 and 0 < w <= 1 and 0 < h <= 1 and x + w <= 1.0001 and y + h <= 1.0001):
        sys.exit(f"bad rect {s!r}: need x,y,w,h as fractions with x+w<=1, y+h<=1")
    return {"x": x, "y": y, "width": w, "height": h}


def vertical_crop(src_w: int, src_h: int, cx: float, h_frac: float = 1.0, y: float = 0.0) -> dict:
    """9:16 window of height h_frac (fraction of source height) centered at cx (fraction of width),
    clamped inside the frame. h_frac < 1 cuts burned-in subtitles / lower-third graphics off the bottom."""
    w_frac = (9.0 / 16.0) * (h_frac * src_h) / src_w
    if w_frac >= 1:  # source is already narrower than 9:16
        return {"x": 0.0, "y": 0.0, "width": 1.0, "height": 1.0}
    x = min(max(cx - w_frac / 2, 0.0), 1.0 - w_frac)
    return {"x": round(x, 4), "y": round(y, 4), "width": round(w_frac, 4), "height": round(h_frac, 4)}


def title_text(c: dict, cfg: dict) -> str:
    t = c.get("title_rows")
    if t:
        return "\n".join(t[: cfg["rows"]])
    return ""


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--result", required=True)
    p.add_argument("--srt", required=True)
    p.add_argument("--pack", required=True)
    p.add_argument("--video", required=True)
    p.add_argument("--width", type=int, required=True)
    p.add_argument("--height", type=int, required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--layout", default=None)
    p.add_argument("--cx", type=float, default=0.5)
    p.add_argument("--crop-height", type=float, default=1.0, help="center_crop: fraction of source height kept (e.g. 0.85 cuts burned-in subtitles)")
    p.add_argument("--crop-y", type=float, default=0.0)
    p.add_argument("--source-burned-captions", action="store_true",
                   help="source already has hard subtitles: no import_srt unless the crop removes them")
    p.add_argument("--host-rect")
    p.add_argument("--guest-rect")
    p.add_argument("--candidates", help="snapped candidates.json (for titles / title_rows)")
    p.add_argument("--overrides", help='JSON {"c8": {"start_shift": 0.9, "end_shift": 0}}: nudge a clip BEFORE the project is built '
                                       "(e.g. after a frame check shows the first 0.9 s is the previous sentence). Never trim afterwards: "
                                       "trim_clip silently shortens attached titles (track linkage)")
    a = p.parse_args()

    pack = load_json(a.pack)
    layout = a.layout or pack["layouts"]["default"]
    if layout not in pack["layouts"]["options"]:
        sys.exit(f"unknown layout {layout!r}")
    result = load_json(a.result)
    cands = {c["id"]: c for c in (load_json(a.candidates)["candidates"] if a.candidates else [])}
    overrides = load_json(a.overrides) if a.overrides else {}
    cues = read_srt(a.srt)
    cap = pack["caption"]
    cap_cfg = cfg_from_pack(a.pack)
    out_dir = Path(a.out_dir).expanduser()
    out_dir.mkdir(parents=True, exist_ok=True)
    plans = []
    for row in result["candidates"]:
        if row.get("disposition") != "selected":
            continue
        cid, start, end = row["id"], row["start"], row["end"]
        ov = overrides.get(cid, {})
        if ov:
            start, end = round(start + ov.get("start_shift", 0.0), 3), round(end + ov.get("end_shift", 0.0), 3)
            if not 0 <= start < end:
                sys.exit(f"{cid}: overrides leave an empty clip ({start}..{end})")
        extra = cands.get(cid, {})
        srt_path = out_dir / f"{cid}.srt"
        caps = build_captions(cues, start, end, cap_cfg)
        write_srt(srt_path, caps)
        dur = round(end - start, 3)
        aspect = "16:9" if layout == "landscape_keep" else "9:16"
        scale = "fill" if layout == "center_crop" else "fit"
        clip = {"path": a.video, "trimStartSec": start, "trimEndSec": end}
        calls = []
        if layout == "center_crop":
            clip["crop"] = vertical_crop(a.width, a.height, a.cx, a.crop_height, a.crop_y)
            scale = "fill"
        if layout == "split_two":
            if not (a.host_rect and a.guest_rect):
                sys.exit("split_two needs --host-rect and --guest-rect")
            scale = "fill"
        # create_project only takes the canvas; the clip (trim, crop, fill or fit) goes in with add_clips.
        calls.append({"tool": "create_project", "args": {"title": f"autoclip {cid} {extra.get('title', row.get('title', ''))}"[:60],
                                                         "aspectRatio": aspect}})
        calls.append({"tool": "add_clips", "args": {"projectId": "<id>", "clips": [clip], "scaleMode": scale}})
        if layout == "fit_blur":
            calls.append({"tool": "set_background", "args": {"projectId": "<id>", "type": "blur", "blur": 60}})
        if layout == "split_two":
            for r, fr in ((rect(a.host_rect), {"x": 0, "y": 0, "width": 1, "height": 0.5}),
                          (rect(a.guest_rect), {"x": 0, "y": 0.5, "width": 1, "height": 0.5})):
                calls.append({"tool": "add_overlay", "args": {"projectId": "<id>", "overlays": [
                    {"path": a.video, "atSec": 0, "trimStartSec": start, "trimEndSec": end, "crop": r, "frame": fr, "fit": "fill"}]}})
            calls.append({"tool": "set_clip_audio", "note": "overlay audio: mute the overlays' own sound, keep the main clip's"})
        hides_burned = layout == "center_crop" and a.crop_height < 0.9
        notes = []
        if a.source_burned_captions and not hides_burned:
            caps_used = False
            notes.append("source has burned-in subtitles and the layout keeps them: import_srt skipped (would double the captions)")
        else:
            caps_used = bool(caps)
            if a.source_burned_captions:
                notes.append("burned-in subtitles are cropped out; new captions replace them")
        if caps_used:
            srt_args = {"projectId": "<id>", "srtPaths": [str(srt_path)]}
            srt_args.update({k: v for k, v in cap["style_start_values"].items() if k != "note"})
            calls.append({"tool": "import_srt", "args": srt_args})
        title = title_text(extra, pack["title"])
        if title:
            calls.append({"tool": "add_text", "args": {"projectId": "<id>", "type": "title", "content": title, "atSec": 0,
                                                       "durationSec": min(3.0, dur), "x": 0.5, "y": 0.12,
                                                       "fontSize": pack["title"].get("font_size", 36)}})
        calls.append({"tool": "preview_frames", "note": "check: opening frame, widest caption screen, last frame"})
        plans.append({"id": cid, "title": extra.get("title", row.get("title", "")), "source_start": start, "source_end": end,
                      "duration_sec": dur, "final_score": row.get("final_score"), "selected_by": row.get("selected_by"),
                      "caption_srt": str(srt_path), "caption_screens": len(caps) if caps_used else 0, "layout": layout, "notes": notes,
                      "title_quote": extra.get("title_quote", ""), "calls": calls})
    doc = {"pack": pack["id"], "video": a.video, "layout": layout,
           "rule": "run one project at a time; get_project first; pass expectedRevision; check frames after",
           "clips": plans}
    try:  # add_clips copies the whole source into every project VN creates
        doc["source_bytes"] = Path(a.video).expanduser().stat().st_size
        doc["disk_estimate_bytes"] = doc["source_bytes"] * len(plans)
    except OSError:
        pass
    write_json(out_dir / "plan.json", doc)
    print(f"{len(plans)} clip plan(s), layout={layout} -> {out_dir / 'plan.json'}")
    if "disk_estimate_bytes" in doc and plans:
        print(f"  note: add_clips copies the source into every project: about {doc['disk_estimate_bytes'] / 1e9:.1f} GB "
              f"for {len(plans)} projects; check the free disk in get_workspace first")
    for pl in plans:
        print(f"  {pl['id']}: {pl['source_start']:.1f}-{pl['source_end']:.1f}s ({pl['duration_sec']:.0f}s) "
              f"score={pl['final_score']} captions={pl['caption_screens']}")


if __name__ == "__main__":
    main()
