"""Unit tests for caption_split.py. Run: python3 -I tests/test_caption_split.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import caption_split as cs  # noqa: E402

CFG = cs.cfg_from_pack(None)


def run(texts, dur=4.0):
    cues = [{"start": i * dur, "end": (i + 1) * dur, "text": t} for i, t in enumerate(texts)]
    caps = cs.build(cues, 0, len(texts) * dur, CFG)
    return caps, cs.check(caps, CFG)


class Rules(unittest.TestCase):
    def test_english_one_line_and_limit(self):
        caps, res = run(["It is not recommended to use the Application Programming Interface when the timeout is under 3 seconds"])
        self.assertEqual(res["problems"], [])
        for c in caps:
            self.assertNotIn("\n", c["text"])
            self.assertLessEqual(len(c["text"]), 42)

    def test_no_forbidden_pairs(self):
        caps, _ = run(["It is not recommended to wait 3 seconds for two key parameters from Mr. Smith at the Department of Education today"])
        joined = [c["text"] for c in caps]
        for i in range(len(joined) - 1):
            a, b = joined[i].split()[-1].lower(), joined[i + 1].split()[0].lower()
            self.assertNotIn(a, {"it", "is", "not", "the", "a", "to", "mr."}, joined)
            self.assertNotIn(b, {"seconds", "parameters", "smith", "education"}, joined)

    def test_short_condition_kept_together(self):
        caps, res = run(["If so, the system will restart and everything will be fine for the rest of the day"])
        self.assertEqual(res["problems"], [])
        self.assertTrue(caps[0]["text"].startswith("If so, the"))

    def test_chinese_limits(self):
        caps, res = run(["这一步不要启用缓存，否则系统会在3秒后自动停止，并且需要两个关键参数才能恢复"])
        self.assertEqual(res["problems"], [])
        for c in caps:
            self.assertLessEqual(cs.line_measure(c["text"], True), 19)
            self.assertNotIn("不要\n", c["text"])
        text = "".join(c["text"] for c in caps)
        self.assertIn("3秒", text.replace("\n", ""))

    def test_a_pause_between_source_cues_is_a_caption_break(self):
        cues = [
            {"start": 0.0, "end": 2.06, "text": "生命权跟财产权 哪个更重要"},
            {"start": 3.72, "end": 5.18, "text": "1998年"},
            {"start": 5.18, "end": 7.94, "text": "大庆建设银行有一个叫姚莉的女员工"},
        ]
        caps = cs.build(cues, 0.0, 8.0, CFG)
        for c in caps:
            flat = c["text"].replace("\n", "")
            self.assertFalse("重要" in flat and "1998" in flat, caps)
        self.assertEqual(caps[0]["text"].replace(" ", ""), "生命权跟财产权哪个更重要")

    def test_a_caption_does_not_borrow_a_fragment_of_the_next_cue(self):
        cues = [
            {"start": 19.0, "end": 21.04, "text": "最后把两万块钱给了歹徒"},
            {"start": 21.04, "end": 23.5, "text": "成功的保护了国家三十万元财产"},
        ]
        caps = cs.build(cues, 19.0, 23.5, CFG)
        self.assertEqual(caps[0]["text"], "最后把两万块钱给了歹徒", caps)
        self.assertTrue(caps[1]["text"].startswith("成功"), caps)

    def test_a_negation_does_not_forbid_a_break_after_a_pause(self):
        cues = [
            {"start": 23.86, "end": 25.26, "text": "大家觉得姚莉做的对不对"},
            {"start": 26.16, "end": 27.88, "text": "该不该点赞"},
            {"start": 27.88, "end": 29.68, "text": "后来姚莉被开除了"},
        ]
        caps = cs.build(cues, 23.86, 29.68, CFG)
        self.assertEqual(caps[0]["text"], "大家觉得姚莉做的对不对", caps)
        self.assertTrue(caps[1]["text"].startswith("该不该点赞"), caps)

    def test_checker_accepts_a_break_after_a_pause(self):
        srt = [
            {"start": 0.0, "end": 1.8, "text": "大家觉得姚莉做的对不对"},
            {"start": 2.7, "end": 4.4, "text": "该不该点赞"},
        ]
        self.assertEqual(cs.check(srt, CFG)["problems"], [])
        no_pause = [
            {"start": 0.0, "end": 1.8, "text": "大家觉得姚莉做的对不对"},
            {"start": 1.8, "end": 3.5, "text": "该不该点赞"},
        ]
        self.assertTrue(cs.check(no_pause, CFG)["problems"])

    def test_checker_measures_the_pause_between_captions_as_it_is(self):
        # Captions 0.1 s apart are not separated by a pause, so a negation split between them is a problem.
        srt = [
            {"start": 0.0, "end": 1.4, "text": "大家觉得姚莉做的对不对"},
            {"start": 1.5, "end": 3.0, "text": "该不该点赞"},
        ]
        self.assertTrue(cs.check(srt, CFG)["problems"])

    def test_a_short_caption_before_a_pause_keeps_the_pause_for_the_checker(self):
        # The builder stretches a caption shorter than min_cue_sec; that must not eat the pause it broke on.
        cues = [
            {"start": 0.0, "end": 0.3, "text": "不对"},
            {"start": 0.8, "end": 3.5, "text": "该不该点赞后来姚莉被开除了"},
        ]
        caps = cs.build(cues, 0.0, 3.5, CFG)
        self.assertEqual(caps[0]["text"], "不对", caps)
        self.assertEqual(cs.check(caps, CFG)["problems"], [], caps)

    def test_a_pause_lifts_every_grammar_rule_not_only_the_negation_one(self):
        # '老' ends the first cue and '师' starts the next after a pause: a name prefix is not split from its name.
        cues = [
            {"start": 0.0, "end": 1.4, "text": "不是这位老"},
            {"start": 2.4, "end": 4.0, "text": "师说的话"},
        ]
        caps = cs.build(cues, 0.0, 4.0, CFG)
        self.assertEqual([c["text"] for c in caps], ["不是这位老", "师说的话"], caps)

    def test_chinese_line_fits_a_vertical_canvas(self):
        # VN shows about 13 Chinese characters per line at font size 22 on a 9:16 canvas; a longer line wraps.
        cues = [{"start": 0.0, "end": 6.0, "text": "有一天歹徒来抢劫她保险柜里面有三十万元现金抽屉里面有两万元现金"}]
        caps = cs.build(cues, 0.0, 6.0, CFG)
        for c in caps:
            for line in c["text"].split("\n"):
                self.assertLessEqual(cs.line_measure(line, True), 13, caps)

    def test_checker_flags_bad_srt(self):
        bad = [{"start": 0, "end": 2, "text": "It\nis not recommended"}]
        res = cs.check(bad, CFG)
        self.assertTrue(any("forbidden break" in p or "two lines" in p for p in res["problems"]))


if __name__ == "__main__":
    unittest.main()
