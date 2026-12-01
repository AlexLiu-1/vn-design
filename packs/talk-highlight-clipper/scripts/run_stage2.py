#!/usr/bin/env python3
"""One call for everything after the Agent has picked highlights: merge -> assign -> snap -> score -> cap -> coverage.

Why this exists: each separate command used to need its own permission click (13 clicks in one real run), so a whole stage is ONE call.
This driver runs the existing scripts in order as sub-processes (python3 -I), so a whole stage is ONE tool call.
It never asks anything and never edits the other scripts' behaviour; it only chains them and prints a short summary.

Steps
  0 transcript_health.py             master.srt              -> health.json     (grade A/B/C: how exact are the cut points)
  1 windows.py merge-candidates      cands/*.json            -> candidates.json
  2 chapters.py assign               candidates.json         -> candidates_ch.json
  3 snap_boundaries.py               candidates_ch.json      -> snapped.json   (optional --chapter-notes are added to it)
  4 build_scoring_pack.py --chapters                         -> merged_pack.json
  5 scoring module score_select.py     snapped.json            -> result.json
  6 chapters.py cap                  result.json             -> result_capped.json
  7 chapters.py coverage             result_capped.json      -> coverage.json   (exit code 1 = FAIL)
  8 score_spread.py                  result.json             (diagnostic)

Usage
  python3 -I scripts/run_stage2.py --out-dir RUN/work --srt RUN/work/master_fixed.srt --chapters RUN/work/chapters.json \
      --cands RUN/work/cands.json [more.json ...] --silences RUN/work/silences.json \
      --source-duration 2013.634 [--chapter-notes RUN/work/notes.json] [--pack pack.json]
chapter-notes JSON: {"chapter_notes":[{"chapter_id":"ch1","none_reason":"..."}]}  (a bare list also works)
"""
from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PACK_DIR = HERE.parent
sys.path.insert(0, str(HERE))
from _common import load_json, write_json  # noqa: E402

KEEP = ("MISMATCH", "PAYOFF MISSING", "NO payoff_quote", "below the minimum", "WARN", "WARNING", "PASS", "FAIL", "MISS",
        "NOT EXPLAINED", "NEEDS REVIEW")


def run(label: str, args: list, show_all: bool = False) -> subprocess.CompletedProcess:
    r = subprocess.run([sys.executable, "-I"] + [str(a) for a in args], capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    print(f"[{label}] exit={r.returncode}")
    lines = (r.stdout + r.stderr).splitlines()
    shown = lines if show_all else ([l for l in lines if any(k in l for k in KEEP)] or ["(nothing to report)"])
    if r.returncode and not show_all:  # a failing step must never hide its error
        shown = lines[-15:]
    for l in shown[:40]:
        print("   ", l)
    return r


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--srt", required=True)
    p.add_argument("--chapters", required=True)
    p.add_argument("--cands", nargs="+", required=True)
    p.add_argument("--silences")
    p.add_argument("--source-duration", type=float, required=True)
    p.add_argument("--chapter-notes")
    p.add_argument("--pack", default=str(PACK_DIR / "pack.json"))
    p.add_argument("--score-select", default=str(PACK_DIR / "selection" / "scoring" / "scripts" / "score_select.py"))
    a = p.parse_args()
    missing = [p_ for p_ in [a.srt, a.chapters, a.pack, a.score_select, *a.cands, a.silences, a.chapter_notes]
               if p_ and not Path(p_).expanduser().exists()]
    if missing:  # say it in one line instead of a traceback from the middle of a step
        sys.exit("missing input file(s): " + ", ".join(missing))
    out = Path(a.out_dir).expanduser()
    out.mkdir(parents=True, exist_ok=True)
    f = lambda n: str(out / n)  # noqa: E731

    run("0 transcript health", [HERE / "transcript_health.py", "--srt", a.srt, "--out", f("health.json")], show_all=True)
    steps = [("1 merge-candidates", [HERE / "windows.py", "merge-candidates", *a.cands, "--source-duration", a.source_duration,
                                     "--out", f("candidates.json")]),
             ("2 assign", [HERE / "chapters.py", "assign", "--candidates", f("candidates.json"), "--chapters", a.chapters,
                           "--out", f("candidates_ch.json")])]
    for label, args in steps:
        r = run(label, args, show_all=True)
        if r.returncode:
            sys.exit(f"stopped at step {label}")

    snap = [HERE / "snap_boundaries.py", "--srt", a.srt, "--candidates", f("candidates_ch.json"), "--pack", a.pack,
            "--out", f("snapped.json")]
    if a.silences:
        snap += ["--silences", a.silences]
    if run("3 snap", snap).returncode:
        sys.exit("stopped at step 3 snap")
    if a.chapter_notes:
        extra = load_json(a.chapter_notes)
        extra = extra.get("chapter_notes", []) if isinstance(extra, dict) else extra
        d = load_json(f("snapped.json"))
        d["chapter_notes"] = d.get("chapter_notes", []) + extra
        write_json(f("snapped.json"), d)
        print(f"    added {len(extra)} chapter note(s)")

    rest = [("4 scoring pack", [HERE / "build_scoring_pack.py", a.pack, "--source-min", round(a.source_duration / 60, 2),
                                "--chapters", a.chapters, "--out", f("merged_pack.json")], True),
            ("5 score_select", [a.score_select, f("merged_pack.json"), f("snapped.json"), "--out", f("result.json")], False),
            ("6 cap", [HERE / "chapters.py", "cap", "--result", f("result.json"), "--candidates", f("snapped.json"),
                       "--pack", a.pack, "--out", f("result_capped.json")], True)]
    for label, args, show in rest:
        r = run(label, args, show_all=show)
        if r.returncode:
            sys.exit(f"stopped at step {label}")
    res = load_json(f("result.json"))
    print("    score_select:", res["counts"], "| selected before cap:", len(res["selected"]))
    cov = run("7 coverage", [HERE / "chapters.py", "coverage", "--chapters", a.chapters, "--result", f("result_capped.json"),
                             "--candidates", f("snapped.json"), "--pack", a.pack, "--out", f("coverage.json")], show_all=True)
    run("8 score_spread", [HERE / "score_spread.py", f("result.json")], show_all=False)
    capped = load_json(f("result_capped.json"))
    print(f"\nSELECTED {len(capped['selected'])}: {', '.join(capped['selected'])} | coverage {'PASS' if cov.returncode == 0 else 'FAIL'}")
    print(f"files in {out}: candidates.json candidates_ch.json snapped.json merged_pack.json result.json result_capped.json coverage.json")
    sys.exit(cov.returncode)


if __name__ == "__main__":
    main()
