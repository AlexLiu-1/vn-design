#!/usr/bin/env python3
"""Validate Agent-made collections and turn each valid one into a single editable VN project plan.

A collection = 2..N clips from the SAME source, played in order, as ONE VN project (main track = the clip
sequence), not a pre-concatenated file. That keeps it editable and lets the captions follow the timeline.
(autoclip's step 6 concatenates rendered files, which cannot be edited afterwards.)

This script does NOT call VN. It writes <out-dir>/collections_plan.json + one merged caption SRT per
collection (cue times already shifted onto the collection timeline). The Agent runs the listed calls ONE
PROJECT AT A TIME (get_project first, expectedRevision on every edit, preview_frames after).

Inputs
  --collections  {"collections":[{"id","title","summary","theme","clips":["c2","c5"],"order_reason":"","title_quote":""}]}
  --clips        pack result.json (rows with disposition == "selected") OR chapters.json (import_autoclip.py)
  --srt          master transcript (source-absolute times)

Validation (errors drop the collection from the plan; warnings are reported)
  errors:   unknown clip id | duplicate id in a collection | clip count outside [min_clips, max_clips] |
            two clips of one collection overlap in the source | no title
  warnings: title/summary longer than the limit | clip reused in another collection | total length over the
            recommended maximum | order is not chronological and order_reason is empty | very long gap between
            neighbouring clips (the story may jump) | theme coherence cannot be checked by a script: the Agent /
            user must read the clip titles together

Usage
  python3 -I build_collections.py --collections collections.json --clips result.json --srt master.srt \
      --pack pack.json --video /abs/source.mp4 --width 1920 --height 1080 --out-dir work/collections \
      [--layout fit_blur|center_crop|landscape_keep] [--cx 0.5] [--crop-height 1.0] [--source-burned-captions] \
      [--segment-labels] [--transition none|dissolve]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import load_json, read_srt, write_json, write_srt  # noqa: E402
from caption_split import build as build_captions, cfg_from_pack  # noqa: E402
from build_plan import vertical_crop  # noqa: E402

DEFAULTS = {"min_clips": 2, "max_clips": 5, "title_max_chars": 10, "summary_max_chars": 50,
            "recommended_max_total_sec": 300, "max_gap_sec": 600, "allow_reuse": False, "overlap_tolerance_sec": 0.5}


def load_clips(path: str) -> dict:
    data = load_json(path)
    out = {}
    if isinstance(data, dict) and "chapters" in data:
        for c in data["chapters"]:
            out[c["id"]] = {"id": c["id"], "title": c.get("title", ""), "start": c["start"], "end": c["end"],
                            "final_score": c.get("autoclip_score")}
    else:
        for r in data["candidates"]:
            if r.get("disposition") == "selected":
                out[r["id"]] = {"id": r["id"], "title": r.get("title", ""), "start": r["start"], "end": r["end"],
                                "final_score": r.get("final_score")}
    return out


def validate(col: dict, clips: dict, cfg: dict, used: dict) -> tuple:
    errors, warnings = [], []
    ids = col.get("clips") or []
    if not str(col.get("title", "")).strip():
        errors.append("no title")
    if len(set(ids)) != len(ids):
        errors.append("duplicate clip id inside the collection")
    unknown = [i for i in ids if i not in clips]
    if unknown:
        errors.append(f"unknown clip id(s): {', '.join(unknown)} (not selected / not in --clips)")
    if not cfg["min_clips"] <= len(ids) <= cfg["max_clips"]:
        errors.append(f"{len(ids)} clip(s); need {cfg['min_clips']}..{cfg['max_clips']}")
    known = [clips[i] for i in ids if i in clips]
    for a in range(len(known)):
        for b in range(a + 1, len(known)):
            x, y = known[a], known[b]
            if min(x["end"], y["end"]) - max(x["start"], y["start"]) > cfg["overlap_tolerance_sec"]:
                errors.append(f"{x['id']} and {y['id']} overlap in the source")
    if len(str(col.get("title", ""))) > cfg["title_max_chars"]:
        warnings.append(f"title is {len(col['title'])} chars (limit {cfg['title_max_chars']})")
    if len(str(col.get("summary", ""))) > cfg["summary_max_chars"]:
        warnings.append(f"summary is {len(col['summary'])} chars (limit {cfg['summary_max_chars']})")
    if not errors:
        total = sum(c["end"] - c["start"] for c in known)
        if total > cfg["recommended_max_total_sec"]:
            warnings.append(f"total {total:.0f} s exceeds the recommended {cfg['recommended_max_total_sec']:.0f} s")
        starts = [c["start"] for c in known]
        if starts != sorted(starts) and not str(col.get("order_reason", "")).strip():
            warnings.append("order is not chronological and order_reason is empty: say why (narrative arc) or sort by time")
        for p, q in zip(known, known[1:]):
            gap = q["start"] - p["end"]
            if gap > cfg["max_gap_sec"]:
                warnings.append(f"{p['id']} -> {q['id']}: {gap:.0f} s apart in the source; check the story still reads")
        for i in ids:
            if i in used and not cfg["allow_reuse"]:
                warnings.append(f"clip {i} is already in collection {used[i]}")
    warnings.append("theme coherence is not machine-checkable: read the clip titles together before building")
    return errors, warnings


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--collections", required=True)
    p.add_argument("--clips", required=True)
    p.add_argument("--srt", required=True)
    p.add_argument("--pack", required=True)
    p.add_argument("--video", required=True)
    p.add_argument("--width", type=int, required=True)
    p.add_argument("--height", type=int, required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--layout", default=None, choices=["fit_blur", "center_crop", "landscape_keep"])
    p.add_argument("--cx", type=float, default=0.5)
    p.add_argument("--crop-height", type=float, default=1.0)
    p.add_argument("--crop-y", type=float, default=0.0)
    p.add_argument("--source-burned-captions", action="store_true")
    p.add_argument("--segment-labels", action="store_true", help="add a short on-screen label at the start of each clip")
    p.add_argument("--transition", default="none", help="none (hard cut, default) or a VN transition name, e.g. dissolve")
    a = p.parse_args()

    pack = load_json(a.pack)
    cfg = {**DEFAULTS, **(pack.get("collections") or {}).get("rules", {})}
    layout = a.layout or pack["layouts"]["default"]
    if layout not in ("fit_blur", "center_crop", "landscape_keep"):
        sys.exit(f"layout {layout!r} is not supported for collections (use fit_blur, center_crop or landscape_keep)")
    clips = load_clips(a.clips)
    cols = load_json(a.collections).get("collections", [])
    cues = read_srt(a.srt)
    cap = pack["caption"]
    cap_cfg = cfg_from_pack(a.pack)
    out_dir = Path(a.out_dir).expanduser()
    out_dir.mkdir(parents=True, exist_ok=True)
    aspect = "16:9" if layout == "landscape_keep" else "9:16"
    scale = "fill" if layout == "center_crop" else "fit"
    hides_burned = layout == "center_crop" and a.crop_height < 0.9
    skip_caps = a.source_burned_captions and not hides_burned
    title_cfg = pack["title"]

    plans, rejected, used = [], [], {}
    for col in cols:
        errors, warnings = validate(col, clips, cfg, used)
        if errors:
            rejected.append({"id": col.get("id"), "title": col.get("title"), "errors": errors, "warnings": warnings})
            continue
        ids = col["clips"]
        members, offset, merged_caps, junctions, calls_clips = [], 0.0, [], [], []
        for i in ids:
            c = clips[i]
            dur = c["end"] - c["start"]
            entry = {"path": a.video, "trimStartSec": c["start"], "trimEndSec": c["end"]}
            if layout == "center_crop":
                entry["crop"] = vertical_crop(a.width, a.height, a.cx, a.crop_height, a.crop_y)
            calls_clips.append(entry)
            if not skip_caps:
                for cc in build_captions(cues, c["start"], c["end"], cap_cfg):
                    merged_caps.append({"start": cc["start"] + offset, "end": cc["end"] + offset, "text": cc["text"]})
            members.append({"id": i, "title": c["title"], "source_start": c["start"], "source_end": c["end"],
                            "timeline_start": round(offset, 3), "duration_sec": round(dur, 3), "score": c["final_score"]})
            junctions.append(round(offset, 3))
            offset += dur
            used.setdefault(i, col.get("id"))
        total = round(offset, 3)
        srt_path = out_dir / f"{col['id']}.srt"
        if merged_caps:
            write_srt(srt_path, merged_caps)
        # create_project only takes the canvas; the clips (trim, crop, fill or fit) go in with add_clips.
        calls = [{"tool": "create_project", "args": {"title": f"Collection {col['title']}"[:60], "aspectRatio": aspect}},
                 {"tool": "add_clips", "args": {"projectId": "<id>", "clips": calls_clips, "scaleMode": scale}},
                 {"tool": "get_project", "note": "read back: main-track clip count == len(clips), duration ~= total_sec; "
                                                 "note each main-track itemId for transitions/labels"}]
        if layout == "fit_blur":
            calls.append({"tool": "set_background", "args": {"projectId": "<id>", "type": "blur", "blur": 60}})
        if merged_caps:
            args = {"projectId": "<id>", "srtPaths": [str(srt_path)]}
            args.update({k: v for k, v in cap["style_start_values"].items() if k != "note"})
            calls.append({"tool": "import_srt", "args": args,
                          "note": "ONE call with the merged SRT (a project that already has captions refuses a second import)"})
        else:
            calls.append({"tool": "(skip import_srt)", "note": "source has burned-in subtitles and the layout keeps them"})
        calls.append({"tool": "add_text", "args": {"projectId": "<id>", "type": "title", "content": col["title"], "atSec": 0,
                                                    "durationSec": min(3.0, members[0]["duration_sec"]), "x": 0.5, "y": 0.12,
                                                    "fontSize": title_cfg.get("font_size", 36)},
                      "note": "collection title; one line, short. No claim that is not in the clips"})
        if a.segment_labels:
            for m in members:
                calls.append({"tool": "add_text", "args": {"projectId": "<id>", "type": "subtitle", "content": m["title"][:12],
                                                            "atSec": m["timeline_start"], "durationSec": min(2.0, m["duration_sec"]),
                                                            "x": 0.5, "y": 0.2},
                              "note": "optional segment label; skip if it covers a face (check the frame)"})
        if a.transition != "none":
            for m in members[:-1]:
                calls.append({"tool": "set_transition", "args": {"projectId": "<id>", "itemId": f"<main-track item of {m['id']}>",
                                                                  "type": a.transition},
                              "note": "UNVERIFIED whether a transition shortens the timeline; re-read get_project duration and re-check "
                                      "caption timing around each junction"})
        calls.append({"tool": "set_cover", "args": {"projectId": "<id>", "atSec": 0.5}, "note": "optional; pick a frame with a face"})
        calls.append({"tool": "preview_frames",
                      "note": "frames at 0 / 1.0, and for every junction at offset-0.3 and offset+0.3 (no half-sentence, "
                              "no black frame, caption not over the face), the widest caption screen, the last frame"})
        plans.append({"id": col["id"], "title": col["title"], "summary": col.get("summary", ""), "theme": col.get("theme", ""),
                      "order_reason": col.get("order_reason", ""), "layout": layout, "total_sec": total,
                      "clips": members, "junction_offsets_sec": junctions[1:], "caption_srt": str(srt_path) if merged_caps else None,
                      "caption_screens": len(merged_caps), "warnings": warnings, "calls": calls})
    write_json(out_dir / "collections_plan.json", {
        "pack": pack["id"], "video": a.video, "layout": layout, "transition": a.transition,
        "rule": "one project at a time; get_project first; expectedRevision on every edit; preview_frames after. "
                "Each main-track clip copies the media into the project: check the VN workspace size on long sources.",
        "collections": plans, "rejected": rejected})
    print(f"{len(plans)} collection plan(s), {len(rejected)} rejected -> {out_dir / 'collections_plan.json'}")
    for pl in plans:
        print(f"  {pl['id']} [{pl['title']}] {len(pl['clips'])} clips, {pl['total_sec']:.0f} s, captions={pl['caption_screens']}")
        for w in pl["warnings"]:
            print(f"     warn: {w}")
    for r in rejected:
        print(f"  REJECTED {r['id']} [{r['title']}]: {'; '.join(r['errors'])}")


if __name__ == "__main__":
    main()
