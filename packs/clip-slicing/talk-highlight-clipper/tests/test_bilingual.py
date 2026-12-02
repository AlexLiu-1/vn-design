"""Unit tests for bilingual.py. Run: python3 -I tests/test_bilingual.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import bilingual as bi  # noqa: E402

CFG = bi.bi_cfg(None)


def cue(text, a=0.0, b=3.0):
    return {"start": a, "end": b, "text": text}


class Rules(unittest.TestCase):
    def test_good_mode_a(self):
        r = bi.check([cue("The system will restart in 3 seconds\n系统将在3秒后重启，")], CFG)
        self.assertEqual(r["problems"], [])

    def test_four_lines_fail_in_mode_a(self):
        r = bi.check([cue("The system will restart\nin 3 seconds\n系统将在3秒后\n自动重启。")], CFG)
        self.assertTrue(any("lines in mode A" in p for p in r["problems"]))

    def test_four_lines_ok_in_mode_b(self):
        cfg = bi.bi_cfg(None, "B")
        r = bi.check([cue("The system will restart\nin 3 seconds\n系统将在3秒后\n自动重启。")], cfg)
        self.assertEqual(r["problems"], [])

    def test_zero_plus_three_fails(self):
        r = bi.check([cue("系统将在3秒后\n自动重启，请\n稍候。\nThe system will restart")], CFG)
        self.assertTrue(r["problems"])

    def test_zh_line_bands(self):
        long20 = "一二三四五六七八九十一二三四五六七八九十"
        r = bi.check([cue("Hello there\n" + long20)], CFG)
        self.assertTrue(any(">= 20" in p for p in r["problems"]))
        r = bi.check([cue("Hello there\n" + long20[:18])], CFG)
        self.assertEqual(r["problems"], [])
        self.assertTrue(r["warnings"])

    def test_en_line_bands(self):
        r = bi.check([cue("a" * 46 + "\n你好。")], CFG)
        self.assertTrue(any(">= 46" in p for p in r["problems"]))

    def test_source_first_order(self):
        r = bi.check([cue("你好，\nHello there")], CFG)
        self.assertTrue(any("line order" in p for p in r["problems"]))

    def test_forbidden_on_translation_side(self):
        cues = [cue("Do not enable the cache then wait\n这一步不要", 0, 2), cue("for a while here\n启用缓存。", 2, 4)]
        self.assertTrue(any("forbidden ZH" in p for p in bi.check(cues, CFG)["problems"]))

    def test_missing_negation_warns(self):
        r = bi.check([cue("We do not hire teachers\n我们聘用教师。")], CFG)
        self.assertTrue(any("negation" in w for w in r["warnings"]))


if __name__ == "__main__":
    unittest.main()
