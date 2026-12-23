#!/usr/bin/env python3
"""Self-test: compile the worked example (example/knowledge-forgetting-curve) and fail if any acceptance gate fails;
then rebuild the figure library (lean build) and check its counts and that every SVG file is well-formed XML.

  python -I test/run_selftest.py        (macOS: python3; Windows: python or py -3)

Works from any folder and on macOS and Windows. Output goes to a temporary folder that is removed afterwards.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

PACK = Path(__file__).resolve().parents[1]
FIX = PACK / "example" / "knowledge-forgetting-curve"

with tempfile.TemporaryDirectory() as tmp:
    cmd = [sys.executable, "-I", str(PACK / "engine" / "linework_plan.py"), "compile",
           "--storyboard", str(FIX / "storyboard.json"), "--drawscript", str(FIX / "drawscript.json"),
           "--words", str(FIX / "words.json"), "--script", str(FIX / "script.txt"), "--out", tmp]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8")
    print(res.stdout.strip())
    if res.stderr.strip():
        print(res.stderr.strip(), file=sys.stderr)
    built = {p.name for p in Path(tmp).iterdir()}
    need = {"assets", "captions.srt", "timeline.json", "vn_steps.json", "report.md"}
    if res.returncode != 0 or not need <= built:
        print("SELF-TEST FAILED: exit code", res.returncode, "missing", sorted(need - built))
        sys.exit(1)

# figure library: rebuild into a temporary folder, check counts and XML
import json
import xml.etree.ElementTree as ET

with tempfile.TemporaryDirectory() as tmp:
    res = subprocess.run([sys.executable, "-I", str(PACK / "engine" / "linework_fig.py"), "--out", tmp, "--lean"], capture_output=True, text=True, encoding="utf-8")
    if res.returncode != 0:
        print(res.stderr.strip())
        print("SELF-TEST FAILED: the figure library did not build")
        sys.exit(1)
    lib = json.loads((Path(tmp) / "library.json").read_text(encoding="utf-8"))
    want = {"faces": 37, "arms": 51, "legs": 24, "bodies": 9, "presets": 88, "marks": 21, "hands": 11, "actions": 35}
    bad = {k: (len(lib.get(k, {})), n) for k, n in want.items() if len(lib.get(k, {})) != n}
    broken = []
    for svg in sorted(Path(tmp).rglob("*.svg")):
        try:
            ET.parse(svg)
        except ET.ParseError as exc:
            broken.append(f"{svg.name}: {exc}")
    print(f"figure library: {sum(1 for _ in Path(tmp).rglob('*.svg'))} SVG files, counts {'OK' if not bad else bad}, XML {'OK' if not broken else broken[:3]}")
    if bad or broken:
        print("SELF-TEST FAILED: figure library")
        sys.exit(1)
print("SELF-TEST OK")
