"""Shared helpers for this pack's scripts: SRT parsing/writing, sentence building, text width."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path


def configure_stdio() -> None:
    """Make stdout/stderr UTF-8 (undecodable characters replaced) so Chinese text never crashes a Windows console."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except (ValueError, OSError):
                pass


configure_stdio()

TS = re.compile(r"(\d+):(\d{2}):(\d{2})[,.](\d{1,3})")
# Sentence-ending punctuation: CJK full-width (。！？…, closing quotes/brackets) and ASCII (! ? .)
TERMINAL = "。！？!?…”」』）)."
TERMINAL_RE = re.compile(r"[。！？!?…”」』）).]\s*$")
QUESTION_RE = re.compile(r"[？?]\s*$")


def load_json(path):
    return json.loads(Path(path).expanduser().read_text(encoding="utf-8"))


def write_text_lf(path, text: str) -> None:
    """Write UTF-8 text with LF newlines on every OS (no CRLF on Windows)."""
    with open(Path(path).expanduser(), "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def write_json(path, data):
    write_text_lf(path, json.dumps(data, ensure_ascii=False, indent=2))


def parse_ts(s: str) -> float:
    m = TS.search(s)
    if not m:
        raise ValueError(f"bad timestamp: {s!r}")
    h, mi, se, ms = m.groups()
    return int(h) * 3600 + int(mi) * 60 + int(se) + int(ms.ljust(3, "0")) / 1000.0


def fmt_ts(sec: float) -> str:
    sec = max(0.0, sec)
    ms = int(round(sec * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def fmt_clock(sec: float) -> str:
    """H:MM:SS.s for prompt rows."""
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    return f"{h}:{m:02d}:{sec % 60:04.1f}"


def parse_srt(text: str) -> list:
    text = text.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n")
    cues = []
    for block in re.split(r"\n\s*\n", text.strip()):
        lines = [l for l in block.split("\n")]
        ti = next((i for i, l in enumerate(lines) if "-->" in l), None)
        if ti is None:
            continue
        a, b = lines[ti].split("-->")[:2]
        body = " ".join(l.strip() for l in lines[ti + 1:] if l.strip())
        if not body:
            continue
        cues.append({"start": parse_ts(a), "end": parse_ts(b), "text": body})
    cues.sort(key=lambda c: c["start"])
    return cues


def read_srt(path) -> list:
    return parse_srt(Path(path).expanduser().read_text(encoding="utf-8"))


def write_srt(path, cues):
    out = []
    for i, c in enumerate(cues, 1):
        out.append(f"{i}\n{fmt_ts(c['start'])} --> {fmt_ts(c['end'])}\n{c['text']}\n")
    write_text_lf(path, "\n".join(out))


def is_terminal(text: str) -> bool:
    return bool(TERMINAL_RE.search(text.strip()))


def is_question(text: str) -> bool:
    return bool(QUESTION_RE.search(text.strip()))


def punct_ratio(cues: list) -> float:
    return sum(is_terminal(c["text"]) for c in cues) / max(1, len(cues))


def sentence_mode(cues: list, silences=None) -> str:
    """How sentence boundaries can be found: punctuation | pause (silences) | cue (nothing reliable)."""
    if punct_ratio(cues) >= 0.05:
        return "punctuation"
    return "pause" if silences else "cue"


def _pause_between(end: float, nxt_start: float, sil: list) -> bool:
    return any(s["start"] <= nxt_start + 0.15 and s["end"] >= end - 0.15 for s in sil)


def build_sentences(cues: list, gap_break: float = 0.8, silences=None, min_pause: float = 0.35) -> list:
    """Merge cues into sentence units.

    A unit ends at terminal punctuation, a transcript gap >= gap_break, or (if `silences` is given) a real
    silence >= min_pause across the cue boundary. VN's whisper output often has NO punctuation and no gaps;
    then silences are the only evidence, and without them every cue is its own unit (mode "cue").
    """
    sil = [x for x in (silences or []) if x["end"] - x["start"] >= min_pause]
    cue_mode = sentence_mode(cues, silences) == "cue"
    sents, cur = [], None
    for i, c in enumerate(cues):
        if cur is None:
            cur = {"start": c["start"], "end": c["end"], "text": c["text"], "cues": [i]}
        else:
            cur["end"], cur["text"] = c["end"], cur["text"] + c["text"]
            cur["cues"].append(i)
        nxt = cues[i + 1] if i + 1 < len(cues) else None
        if (cue_mode or is_terminal(c["text"]) or nxt is None or (nxt["start"] - c["end"]) >= gap_break
                or (sil and _pause_between(c["end"], nxt["start"], sil))):
            sents.append(cur)
            cur = None
    return sents


def char_width(ch: str, rule: dict) -> float:
    if ch.isspace():
        return rule["space"]
    if ch.isdigit():
        return rule["digit"]
    if ord(ch) < 0x250:
        return rule["latin"]
    return rule["cjk"]


def text_width(s: str, rule: dict) -> float:
    return sum(char_width(c, rule) for c in s)


def load_silences(path) -> list:
    """Read silences in any of these shapes and return a sorted [{start, end}] list (absolute source seconds):
      - [{"start":1.2,"end":1.9}, ...]                      (plain start/end seconds)
      - [{"startSec":1.2,"endSec":1.9}, ...]                (VN analyze_audio, silence list)
      - {"silence":[{"startSec":..,"endSec":..}], ...}      (a VN analyze_audio result pasted as-is)
      - {"windows":[<VN result or list>, ...]} or [<VN result>, ...]   (several windowed VN calls; merged, de-duplicated)
    VN's own result can therefore be saved verbatim with the Write tool; no conversion step.
    """
    data = json.loads(Path(path).expanduser().read_text(encoding="utf-8"))

    def spans(x) -> list:
        if isinstance(x, dict):
            if "windows" in x:
                return [s for w in x["windows"] for s in spans(w)]
            if "silence" in x:
                return spans(x["silence"])
            return []
        out = []
        for s in x or []:
            if isinstance(s, dict) and ("silence" in s or "windows" in s):
                out += spans(s)
            elif isinstance(s, dict):
                a, b = s.get("start", s.get("startSec")), s.get("end", s.get("endSec"))
                if isinstance(a, (int, float)) and isinstance(b, (int, float)) and b > a:
                    out.append({"start": float(a), "end": float(b)})
        return out

    items = sorted(spans(data), key=lambda s: (s["start"], s["end"]))
    merged = []
    for s in items:  # windows overlap: drop exact/near duplicates, join touching spans
        if merged and s["start"] <= merged[-1]["end"] + 0.02:
            merged[-1]["end"] = max(merged[-1]["end"], s["end"])
        else:
            merged.append(dict(s))
    return merged


def normalize(s: str) -> str:
    """Drop whitespace, ASCII and CJK punctuation/quotes so quotes can be matched verbatim against the transcript."""
    return re.sub(r"[\s，。！？、；：,.!?;:\"“”‘’'「」『』（）()…\-—]+", "", s)
