"""Tests for build_plan.py and build_collections.py. Run: python3 -I tests/test_build_plan.py

The plan must use the calls VN accepts: create_project only takes the canvas, and the clip (trim, crop, fill or
fit) goes in with add_clips. The scripts run in this process (runpy), so the tests stay fast.
"""
import contextlib
import io
import json
import runpy
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EX = ROOT / "examples"


def run_script(name, *args):
    old = sys.argv
    sys.argv = [name, *args]
    out = io.StringIO()
    try:
        with contextlib.redirect_stdout(out):
            try:
                runpy.run_path(str(ROOT / "scripts" / name), run_name="__main__")
            except SystemExit as e:
                if e.code not in (None, 0):
                    raise AssertionError(f"{name} exited with {e.code}: {out.getvalue()}") from e
    finally:
        sys.argv = old
    return out.getvalue()


class Tmp(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory(prefix="vnd-plan-")
        cls.addClassCleanup(cls._tmp.cleanup)
        cls.tmp = Path(cls._tmp.name)
        # One selected clip keeps a plan run short (the caption search is the slow part).
        full = json.loads((EX / "out" / "result_capped.json").read_text(encoding="utf-8"))
        first = True
        for row in full["candidates"]:
            if row.get("disposition") == "selected":
                row["disposition"] = "selected" if first else "gated"
                first = False
        cls.one = cls.tmp / "one.json"
        cls.one.write_text(json.dumps(full), encoding="utf-8")

    @classmethod
    def plan(cls, name, *extra, video="C:/media/source.mp4"):
        out = cls.tmp / name
        run_script("build_plan.py", "--result", str(cls.one), "--srt", str(EX / "master.srt"),
                   "--pack", str(ROOT / "pack.json"), "--video", video, "--width", "1920", "--height", "1080",
                   "--candidates", str(EX / "out" / "snapped.json"), "--out-dir", str(out), *extra)
        return json.loads((out / "plan.json").read_text(encoding="utf-8"))


class BuildCalls(Tmp):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.crop = cls.plan("crop", "--layout", "center_crop", "--cx", "0.5", "--crop-height", "0.85")["clips"]
        cls.blur = cls.plan("blur", "--layout", "fit_blur")["clips"]

    def test_center_crop_uses_create_project_then_add_clips(self):
        for clip in self.crop:
            calls = clip["calls"]
            self.assertEqual(calls[0]["tool"], "create_project")
            self.assertEqual(calls[0]["args"]["aspectRatio"], "9:16")
            self.assertNotIn("clips", calls[0]["args"])
            self.assertNotIn("scaleMode", calls[0]["args"])
            self.assertEqual(calls[1]["tool"], "add_clips")
            args = calls[1]["args"]
            self.assertEqual(args["projectId"], "<id>")
            self.assertEqual(args["scaleMode"], "fill")
            (c,) = args["clips"]
            self.assertEqual(c["path"], "C:/media/source.mp4")
            self.assertAlmostEqual(c["trimEndSec"] - c["trimStartSec"], clip["duration_sec"], places=2)
            self.assertEqual(set(c["crop"]), {"x", "y", "width", "height"})

    def test_fit_blur_fits_and_sets_the_background_after_the_clip(self):
        clip = self.blur[0]
        tools = [c["tool"] for c in clip["calls"]]
        self.assertEqual(tools[:3], ["create_project", "add_clips", "set_background"])
        self.assertEqual(clip["calls"][1]["args"]["scaleMode"], "fit")
        self.assertNotIn("crop", clip["calls"][1]["args"]["clips"][0])

    def test_title_and_captions_still_follow(self):
        tools = [c["tool"] for c in self.blur[0]["calls"]]
        self.assertIn("import_srt", tools)
        self.assertEqual(tools[-1], "preview_frames")


class DiskEstimate(Tmp):
    def test_add_clips_copies_the_source_into_every_project(self):
        video = self.tmp / "source.bin"
        video.write_bytes(b"x" * 1000)
        data = self.plan("disk", "--layout", "fit_blur", video=str(video))
        self.assertEqual(data["source_bytes"], 1000)
        self.assertEqual(data["disk_estimate_bytes"], 1000 * len(data["clips"]))

    def test_a_source_that_is_not_there_gives_no_estimate(self):
        data = self.plan("nodisk", "--layout", "fit_blur", video=str(self.tmp / "missing.mp4"))
        self.assertNotIn("disk_estimate_bytes", data)


class CollectionCalls(Tmp):
    def test_collection_uses_create_project_then_add_clips(self):
        cols = self.tmp / "collections.json"
        cols.write_text(json.dumps({"collections": [
            {"id": "k1", "title": "示例合集", "summary": "两段", "theme": "例", "clips": ["c2", "c3"], "order_reason": ""}]},
            ensure_ascii=False), encoding="utf-8")
        out = self.tmp / "col"
        run_script("build_collections.py", "--collections", str(cols), "--clips", str(EX / "out" / "result_capped.json"),
                   "--srt", str(EX / "master.srt"), "--pack", str(ROOT / "pack.json"), "--video", "C:/media/source.mp4",
                   "--width", "1920", "--height", "1080", "--layout", "fit_blur", "--out-dir", str(out))
        calls = json.loads((out / "collections_plan.json").read_text(encoding="utf-8"))["collections"][0]["calls"]
        self.assertEqual(calls[0]["tool"], "create_project")
        self.assertNotIn("clips", calls[0]["args"])
        self.assertEqual(calls[1]["tool"], "add_clips")
        self.assertEqual(calls[1]["args"]["scaleMode"], "fit")
        self.assertEqual([c["trimStartSec"] for c in calls[1]["args"]["clips"]], [34.85, 96.15])


if __name__ == "__main__":
    unittest.main()
