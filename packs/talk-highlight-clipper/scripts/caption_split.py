#!/usr/bin/env python3
"""Split a transcript range into clip-relative caption cues with semantic-safe breaks.

Rules (pack caption rules v2):
  Length   English: <= 42 characters per line (spaces and punctuation included).
           Chinese: <= 16 full-width characters per line, tolerated overflow +3 (hard cap 19).
           Default is ONE line per caption; a second line is used only when no allowed single-line split exists.
  Never break (a break here is a FAIL):
           negation and what it negates, number and unit, quantifier and noun, inside a proper noun / term,
           subject pronoun and its verb, title and name, a condition clause shorter than 8 characters.
  Prefer   after sentence punctuation > after a comma > before a conjunction / clause word
           > before a preposition > other phrase boundaries.
           Never end a line on an article / lone function word (a, an, the, 的, 了, 着, 过 ...).

How it works: the transcript range is flattened into word (or character) units with interpolated times,
then a dynamic program picks the caption boundaries with the lowest total cost under the rules above.
Forbidden breaks cost 1000, so they appear only when a protected span is longer than a whole caption;
`check` reports every such case.

Usage:
  python3 -I caption_split.py build --srt master.srt --start 169.9 --end 236.6 --out clip.srt [--pack pack.json]
  python3 -I caption_split.py check --srt clip.srt [--pack pack.json]
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import load_json, parse_ts, read_srt, write_srt  # noqa: E402

try:  # optional: better Chinese word boundaries when the user happens to have it installed
    import jieba  # type: ignore
except Exception:  # pragma: no cover
    jieba = None

DEFAULTS = {
    "en": {"max_chars_per_line": 42, "min_chars_soft": 12, "max_cps": 20.0},
    # VN shows about 13 Chinese characters per line at font size 22 on a 9:16 canvas; a wider line wraps.
    "zh": {"max_width_per_line": 12, "overflow_tolerance": 1, "min_width_soft": 6, "max_cps": 9.0},
    "max_lines": 2,
    "min_cue_sec": 0.8,
    "hold_sec": 0.4,
    "strip_speaker_prefix": True,
    "strip_leading_filler": True,
    "strip_inline_filler": True,
}

# A gap between source cues of at least this long is a pause: the speaker or the recogniser ended the phrase there.
PAUSE_SEC = 0.35

CJK = re.compile(r"[぀-ヿ㐀-鿿豈-﫿＀-￯]")
CJK_PUNCT = "，。、；：！？…）」』”》】"
SENT_END = set(".?!。？！…")
SOFT_END = set(";:；：")
COMMA_END = set(",，、")
TRAIL_QUOTES = "\"')”’」』）)]"
SPEAKER = re.compile(r"^[\w一-鿿]{1,8}[:：]\s*")
FILLERS = {"um", "uh", "uhm", "umm", "er", "erm", "hmm", "mm", "mhm", "mm-hmm", "uh-huh", "mm-mm"}

ARTICLES = {"a", "an", "the", "my", "your", "his", "her", "its", "our", "their", "this", "these", "those", "each",
            "every", "another", "any", "some", "no", "such"}
SUBJECTS = {"i", "you", "he", "she", "it", "we", "they", "who", "there", "one"}
CONTRACTION = re.compile(r"^(i|you|he|she|it|we|they|who|that|there|what|here)['’](m|re|s|ve|ll|d)$")
NEG_WORDS = {"not", "never", "no", "nor", "cannot", "neither", "without"}
AUX = {"is", "are", "was", "were", "am", "be", "been", "being", "have", "has", "had", "will", "would", "can", "could",
       "should", "shall", "may", "might", "must", "do", "does", "did"}
CONJ = {"but", "because", "although", "though", "when", "if", "which", "that", "and", "so", "or", "while", "where",
        "who", "whom", "whose", "then", "since", "unless", "until", "after", "before", "as", "once", "whereas",
        "however", "than", "yet", "whether", "whenever"}
PREP = {"in", "on", "at", "for", "with", "from", "by", "about", "into", "through", "over", "under", "between",
        "against", "during", "within", "across", "toward", "towards", "upon", "among", "around", "of", "to"}
TIGHT_AFTER = {"to", "of"}  # never end a line on these
LINE_END_BAD = (CONJ | PREP) - {"then", "however"}
NUMBER_WORDS = {"one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
                "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
                "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety", "hundred", "thousand",
                "million", "billion", "trillion", "couple", "few", "several", "many", "both", "half", "dozen"}
MAGNITUDE = {"hundred", "thousand", "million", "billion", "trillion", "dozen"}
FUNCTION_WORDS = (ARTICLES | SUBJECTS | AUX | CONJ | PREP | {"to", "and", "or", "of", "is", "than", "not", "just",
                  "also", "very", "really", "now", "here", "there", "all", "more", "most", "even", "still"})
TITLES = {"mr", "mrs", "ms", "dr", "mister", "secretary", "senator", "president", "governor", "representative",
          "congressman", "congresswoman", "professor", "judge", "chairman", "chairwoman", "general", "mayor",
          "sir", "madam", "miss", "superintendent", "commissioner", "vice", "attorney", "speaker", "dean"}
CAP_LINK = {"of", "for", "the", "and", "de", "on", "in"}
STOP_CAP = {"well", "so", "and", "but", "yeah", "yes", "no", "now", "then", "i", "the", "a", "it", "if", "when",
            "that", "this", "we", "you", "they", "he", "she", "what", "why", "how", "oh", "okay", "right", "because",
            "there", "as", "or", "my", "our", "your", "his", "her", "their", "its", "is", "are", "do", "did",
            "let", "look", "sure", "thank", "thanks", "hey", "uh", "um", "mm"}
COND_EN = {"if", "when", "unless", "once", "whenever"}

# Chinese
ZH_CONJ = ("但是", "所以", "因为", "如果", "而且", "然后", "并且", "不过", "虽然", "可是", "同时", "另外", "其实",
           "当", "若", "而", "但", "并", "还有", "以及", "或者", "要是", "一旦", "只要", "即使", "除非")
ZH_PREP = ("在", "对", "从", "向", "给", "用", "把", "被", "将", "为", "跟", "和", "与", "关于", "通过", "按照")
ZH_PARTICLES_BEFORE = "的了着过地得吗呢吧啊么嘛呀"
ZH_ORPHAN_END = "的了着过地得"
ZH_NEG = "不没别未无非勿莫"
ZH_NEG_EXCEPT = ("不过", "不但", "不仅", "不管", "不然", "无论", "无非", "未来", "无数", "非常", "没错")
ZH_NUM = set("0123456789０１２３４５６７８９一二两三四五六七八九十百千万亿零〇半几")
ZH_UNIT = set("秒分钟时天周月年元块倍度米台家岁%％")
ZH_CLASS = set("个次条项位名种件只张套层级步页行份组批双对")
ZH_TITLES = ("工程师", "老师", "医生", "先生", "女士", "经理", "博士", "教授", "部长", "局长", "主任", "总统", "书记",
             "总监", "主席", "总理", "院长", "校长", "律师")
ZH_COND = ("如果", "要是", "若", "假如", "一旦", "只要", "当")


def is_zh_unit(t: str) -> bool:
    return bool(t) and bool(CJK.search(t))


def core(t: str) -> str:
    return re.sub(r"^[^\w$%]+|[^\w$%]+$", "", t.lower())


ABBREV = {"mr", "mrs", "ms", "dr", "st", "jr", "sr", "vs", "etc", "prof", "gov", "sen", "rep", "gen", "u.s", "d.c", "inc", "co"}


def trail(t: str) -> str:
    t = t.rstrip(TRAIL_QUOTES)
    if t.endswith(".") and t[:-1].lower().lstrip("\"'(“") in ABBREV:
        return ""  # "Mr." is not a sentence end
    return t[-1] if t else ""


def is_cap(t: str) -> bool:
    c = re.sub(r"^[^\w]+", "", t)
    return len(core(t)) > 1 and c[:1].isupper()


def has_digit(t: str) -> bool:
    return any(ch.isdigit() for ch in t)


# ----------------------------------------------------------------------------------------------- units

def tokenize(text: str) -> list:
    """Whitespace words for latin text, single characters for CJK; CJK punctuation sticks to the previous unit."""
    text = re.sub(r"\s+", " ", text.strip())
    toks = []  # [text, space_after]
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == " ":
            if toks:
                toks[-1][1] = True
            i += 1
        elif is_zh_unit(ch):
            if ch in CJK_PUNCT and toks:
                toks[-1][0] += ch
            else:
                toks.append([ch, False])
            i += 1
        else:
            j = i
            while j < len(text) and text[j] != " " and not (is_zh_unit(text[j])):
                j += 1
            toks.append([text[i:j], False])
            i = j
    # a lone quote mark joins its neighbour
    out = []
    pend = ""
    for t, sp in toks:
        if re.fullmatch(r"[\"“”]+", t):
            if out and not out[-1][1] is False and False:
                pass
            if pend == "" and (not out or out[-1][1]):
                pend = t  # opener: prefix the next word
            elif out:
                out[-1][0] += t  # closer: suffix the previous word
                out[-1][1] = sp
            continue
        out.append([pend + t, sp])
        pend = ""
    if pend and out:
        out[-1][0] += pend
    return [{"t": t, "sp": sp} for t, sp in out]


def flatten(cues: list, start: float, end: float, cfg: dict) -> list:
    """Units with interpolated times, kept only when their midpoint lies inside [start, end]."""
    units = []
    first_in_clip = True
    for c in cues:
        if c["end"] <= start or c["start"] >= end:
            continue
        text = c["text"]
        if cfg.get("strip_speaker_prefix", True):
            text = SPEAKER.sub("", text)
        toks = tokenize(text)
        if not toks:
            continue
        toks[-1]["sp"] = not is_zh_unit(toks[-1]["t"][-1:])  # a cue edge is a word edge for latin text
        toks[-1]["ce"] = True  # last unit of a source cue: a place the speaker or the recogniser already broke
        weights = [len(u["t"]) + (1 if u["sp"] else 0.2) for u in toks]
        toks[0]["cs"] = True  # first word of a source cue (a capital here usually starts a sentence)
        total, t0 = sum(weights), c["start"]
        for u, w in zip(toks, weights):
            d = (c["end"] - c["start"]) * w / total
            u["s"], u["e"] = t0, t0 + d
            t0 += d
            mid = (u["s"] + u["e"]) / 2
            if not (start <= mid <= end):
                continue
            units.append(u)
    # fillers
    out = []
    for u in units:
        word = core(u["t"])
        is_filler = word in FILLERS and not has_digit(u["t"])
        if is_filler and (cfg.get("strip_inline_filler", True) or (cfg.get("strip_leading_filler", True) and not out)):
            if out and trail(out[-1]["t"]) not in SENT_END | COMMA_END and trail(u["t"]) in SENT_END:
                out[-1]["t"] += trail(u["t"])
            continue
        out.append(dict(u))
    for u in out:
        u["s"] = max(start, u["s"]) - start
        u["e"] = min(end, u["e"]) - start
    return out


# ----------------------------------------------------------------------------------------------- rules

def zh_boundaries(units: list) -> set:
    """Indices i where a word boundary lies between unit i and i+1 (only with jieba; otherwise empty = unknown)."""
    if jieba is None:
        return set()
    text = "".join(u["t"] for u in units)
    spans, pos = [], 0
    for w in jieba.cut(text):
        pos += len(w)
        spans.append(pos)
    idx, acc = set(), 0
    for i, u in enumerate(units):
        acc += len(u["t"])
        if acc in spans:
            idx.add(i)
    return idx


def analyze(units: list) -> tuple:
    """Return (forbid, cost, why) for the boundary after each unit; forbid[i] is a reason string or ''."""
    n = len(units)
    forbid, cost, why, sb = [""] * n, [0.0] * n, [""] * n, [0] * n
    zh_words = zh_boundaries(units) if any(is_zh_unit(u["t"]) for u in units) else set()

    # condition clause shorter than 8: no break inside or right after it
    cond_forbid = set()
    cs = 0
    for i, u in enumerate(units):
        tr = trail(u["t"])
        if tr in COMMA_END or tr in SENT_END or tr in SOFT_END:
            clause = units[cs:i + 1]
            text = "".join(x["t"] + (" " if x["sp"] else "") for x in clause).strip()
            head = core(clause[0]["t"]) if clause else ""
            zh_head = "".join(x["t"] for x in clause[:2])
            starts_cond = head in COND_EN or any(zh_head.startswith(w) for w in ZH_COND)
            width = sum(1.0 if is_zh_unit(ch) else 0.5 for ch in text.rstrip(",，、.;:"))
            if starts_cond and tr in COMMA_END and (len(text.rstrip(",，")) < 8 if not any(is_zh_unit(x["t"]) for x in clause) else width < 8):
                cond_forbid.update(range(cs, i + 1))
            cs = i + 1

    for i in range(n - 1):
        a, b = units[i]["t"], units[i + 1]["t"]
        ca, cb = core(a), core(b)
        tr = trail(a)
        zh = is_zh_unit(a[-1:]) or is_zh_unit(b[:1])
        gap = units[i + 1]["s"] - units[i]["e"]
        reason, c = "", 22.0
        if i in cond_forbid:
            reason = "short condition clause (< 8 chars) split from its main clause"
        sentence_start = b[:1].isupper() and cb in STOP_CAP and cb != "i" and tr not in (SENT_END | SOFT_END | COMMA_END)
        if sentence_start and not reason:
            c = 0.0
            sb[i] = 1
        elif tr in SENT_END:
            c = 0.0
            sb[i] = 1
        elif tr in SOFT_END:
            c = 2.0
        elif tr in COMMA_END:
            c = 3.0
        elif zh:
            ach, bch = a[-1:], b[:1]
            win = "".join(u["t"] for u in units[max(0, i - 3):i + 1])
            nxt = "".join(u["t"] for u in units[i + 1:i + 3])
            if bch in ZH_PARTICLES_BEFORE and not reason:
                reason = f"particle '{bch}' separated from the word before it"
            m = None
            for k, ch in enumerate(win):
                if ch in ZH_NEG and not any(("".join(x["t"] for x in units[max(0, i - 3):i + 1 + 2])[k:]).startswith(e) for e in ZH_NEG_EXCEPT):
                    m = k
                    break
            if m is not None and not reason and not any(p in win[m:] for p in CJK_PUNCT):
                reason = "negation split from what it negates"
            if not reason and (has_digit(a) or ach in ZH_NUM) and (bch in ZH_UNIT or bch in ZH_CLASS or has_digit(b[:1]) or bch in "%％.,"):
                reason = "number split from its unit / classifier"
            if not reason and ach in ZH_CLASS and i > 0 and (has_digit(units[i - 1]["t"]) or units[i - 1]["t"][-1:] in ZH_NUM):
                reason = "number + classifier split from its noun"
            if not reason and any(nxt.startswith(t) for t in ZH_TITLES) and i > 0:
                reason = "name split from its title"
            if not reason and ach in "老小阿" and is_zh_unit(bch):
                reason = "name prefix split from the name"
            if reason and units[i].get("ce") and gap >= PAUSE_SEC and reason.startswith(("negation", "number", "name")):
                reason = ""  # a pause after a source cue already ends the phrase; the look-behind window crosses it
            if not reason and zh_words and i not in zh_words:
                c += 30.0  # inside a word (only known when jieba is available)
            if any(nxt.startswith(w) for w in ZH_CONJ):
                c = 8.0
            elif any(nxt.startswith(w) for w in ZH_PREP):
                c = 12.0
            elif bch in ZH_NEG:
                c = 6.0
            if ach in ZH_ORPHAN_END:
                c += 40.0
            elif units[i].get("ce") and not reason:
                # A source cue edge is a natural break. After a pause it is a sentence break (a caption must not run
                # across it); without a pause it is as good as a comma.
                if gap >= PAUSE_SEC:
                    c = 0.0
                    sb[i] = 1
                else:
                    c = min(c, 3.0)
        else:
            if not reason:
                if ca in ARTICLES:
                    reason = f"article/determiner '{ca}' at line end"
                elif ca in TIGHT_AFTER:
                    reason = f"'{ca}' at line end"
                elif ca in SUBJECTS or CONTRACTION.match(ca):
                    reason = f"subject '{ca}' split from its verb"
                elif ca in NEG_WORDS or ca.endswith("n't") or ca.endswith("n’t"):
                    reason = f"negation '{ca}' split from what it negates"
                elif cb in {"not", "never", "cannot"} or cb.endswith("n't") or cb.endswith("n’t"):
                    reason = f"negation '{cb}' split from the word before it"
                elif has_digit(a) and b[:1].islower() and cb not in FUNCTION_WORDS:
                    reason = "number split from its unit/noun"
                elif has_digit(a) and cb in {"percent", "percentage", "%"}:
                    reason = "number split from its unit"
                elif ca in NUMBER_WORDS and ca not in MAGNITUDE and b[:1].islower() and cb not in FUNCTION_WORDS:
                    reason = f"quantity '{ca}' split from its noun"
                elif ca in TITLES and b[:1].isupper():
                    reason = "title split from the name"
                elif is_cap(a) and is_cap(b) and cb not in STOP_CAP and not (ca in STOP_CAP and (i == 0 or trail(units[i - 1]["t"]) in SENT_END)) \
                        and ca not in STOP_CAP:
                    reason = "proper noun / term split"
                elif is_cap(a) and cb in CAP_LINK and i + 2 < n and is_cap(units[i + 2]["t"]) \
                        and not (i >= 2 and core(units[i - 1]["t"]) in CAP_LINK and is_cap(units[i - 2]["t"])):
                    reason = "proper noun / term split"
                elif ca in CAP_LINK and i > 0 and is_cap(units[i - 1]["t"]) and is_cap(b):
                    reason = "proper noun / term split"
            if cb in CONJ:
                c = 8.0
            elif cb in PREP:
                c = 12.0
            elif cb in ARTICLES or cb in SUBJECTS:
                c = 14.0
            if ca in LINE_END_BAD:
                c += 25.0
            if ca in AUX:
                c += 30.0
        if gap >= 0.35 and c > 0:
            c = max(1.0, c - 6.0)
        forbid[i], why[i] = reason, reason
        cost[i] = 1000.0 if reason else c
    return forbid, cost, why, sb


# ----------------------------------------------------------------------------------------------- layout

def join(units: list) -> str:
    out = ""
    for k, u in enumerate(units):
        out += u["t"] + (" " if u["sp"] and k < len(units) - 1 else "")
    return out


def line_measure(text: str, zh: bool) -> float:
    if not zh:
        return float(len(text))
    return sum(1.0 if (is_zh_unit(ch) or ch in "，。！？；：、") else 0.5 for ch in text)


def split_two(units: list, i: int, j: int, cost: list, limit: float, zh: bool):
    """Best allowed internal break for a two-line caption; returns (cost, k) or None."""
    best = None
    for k in range(i + 1, j):
        l1, l2 = line_measure(join(units[i:k]), zh), line_measure(join(units[k:j]), zh)
        if l1 > limit or l2 > limit:
            continue
        c = cost[k - 1] + abs(l1 - l2) * 0.2
        if best is None or c < best[0]:
            best = (c, k)
    return best


def segment(units: list, cfg: dict) -> list:
    """Dynamic program: list of (i, j, k) per caption; k is the second-line start or None."""
    n = len(units)
    if not n:
        return []
    zh = sum(is_zh_unit(u["t"]) for u in units) > n * 0.3
    forbid, cost, _, sb = analyze(units)
    if zh:
        # Without a word list, a break inside a source cue is a guess ("国|家"). A cue that fits on one line is kept whole.
        z0 = {**DEFAULTS["zh"], **cfg.get("zh", {})}
        fit = float(z0["max_width_per_line"]) + float(z0["overflow_tolerance"])
        a = 0
        for k in range(n):
            if units[k].get("ce") or k == n - 1:
                if line_measure(join(units[a:k + 1]), True) <= fit:
                    for m in range(a, k):
                        if cost[m] < 1000.0:
                            cost[m] += 40.0
                a = k + 1
    psb = [0]
    for x in sb:
        psb.append(psb[-1] + x)
    # Source cue edges: pce[k] counts the cue ends among units[:k]. A caption that crosses a cue edge must hold whole
    # cues; one that also starts or ends in the middle of a cue has borrowed a fragment ("...歹徒成" + "功的...").
    pce = [0]
    for u in units:
        pce.append(pce[-1] + (1 if u.get("ce") else 0))
    cue_start = [i == 0 or bool(units[i - 1].get("ce")) for i in range(n)]
    if zh:
        z = {**DEFAULTS["zh"], **cfg.get("zh", {})}
        soft, tol = float(z["max_width_per_line"]), float(z["overflow_tolerance"])
        hard, min_soft, max_cps = soft + tol, float(z["min_width_soft"]), float(z["max_cps"])
    else:
        e = {**DEFAULTS["en"], **cfg.get("en", {})}
        soft = hard = float(e["max_chars_per_line"])
        min_soft, max_cps = float(e["min_chars_soft"]), float(e["max_cps"])
    max_lines = int(cfg.get("max_lines", 2))
    min_cue = float(cfg.get("min_cue_sec", 0.8))
    INF = 1e15
    best, prev = [INF] * (n + 1), [None] * (n + 1)
    best[0] = 0.0
    for j in range(1, n + 1):
        for i in range(max(0, j - 70), j):
            if best[i] >= INF:
                continue
            w = line_measure(join(units[i:j]), zh)
            dur = max(0.05, units[j - 1]["e"] - units[i]["s"])
            k = None
            if w <= hard:
                c = max(0.0, w - soft) * 8.0
                if w < min_soft:
                    c += (min_soft - w) * 1.5
            elif max_lines >= 2:
                sp = split_two(units, i, j, cost, hard, zh)
                if sp is None:
                    if j - i == 1:
                        c, k = 5000.0, None
                    else:
                        continue
                else:
                    c, k = 200.0 + sp[0], sp[1]
            elif j - i == 1:
                c = 5000.0
            else:
                continue
            cps = w / dur
            if cps > max_cps:
                c += (cps - max_cps) * 4.0
            if dur < min_cue:
                c += (min_cue - dur) * 10.0
            c += 12.0 * (psb[j - 1] - psb[i])  # a caption should not run across a sentence boundary
            crosses_edge = zh and pce[j - 1] - pce[i] > 0  # Chinese only: English cues are cut anywhere
            if crosses_edge and (not cue_start[i] or (j < n and not units[j - 1].get("ce"))):
                c += 60.0  # holds a fragment of a neighbouring cue
            c += 6.0 + (cost[j - 1] if j < n else 0.0)
            if best[i] + c < best[j]:
                best[j], prev[j] = best[i] + c, (i, k)
    caps, j = [], n
    while j > 0:
        i, k = prev[j]
        caps.append((i, j, k))
        j = i
    return caps[::-1]


def build_cues(units: list, cfg: dict, clip_len: float) -> list:
    caps = segment(units, cfg)
    cues = []
    hold = float(cfg.get("hold_sec", 0.4))
    for i, j, k in caps:
        if k is None:
            text = join(units[i:j])
        else:
            text = join(units[i:k]) + "\n" + join(units[k:j])
        cues.append({"start": units[i]["s"], "end": units[j - 1]["e"], "text": text})
    min_cue = float(cfg.get("min_cue_sec", 0.8))
    for idx, c in enumerate(cues):
        nxt = cues[idx + 1]["start"] if idx + 1 < len(cues) else clip_len
        # Stretching a short caption must not eat a real pause: `check` reads the pause from the gap between captions.
        room = nxt - PAUSE_SEC if nxt - c["end"] >= PAUSE_SEC else nxt
        c["end"] = min(max(c["end"], c["start"] + min_cue), max(c["end"], min(nxt, c["end"] + hold)), nxt, max(c["end"], room))
        if c["end"] <= c["start"]:
            c["end"] = min(nxt, c["start"] + 0.2)
    return [c for c in cues if c["end"] > c["start"]]


def build(cues: list, start: float, end: float, cfg: dict) -> list:
    units = flatten(cues, start, end, cfg)
    return build_cues(units, cfg, end - start)


# ----------------------------------------------------------------------------------------------- check

def check(cues: list, cfg: dict) -> dict:
    """Validate an SRT against the caption rules; returns {'problems': [...], 'stats': {...}}."""
    problems, warnings = [], []
    all_units, marks = [], {}  # marks: unit index -> where the boundary lies
    alltext = " ".join(c["text"] for c in cues)
    zh = sum(is_zh_unit(ch) for ch in alltext) > len(alltext) * 0.3
    if zh:
        z = {**DEFAULTS["zh"], **cfg.get("zh", {})}
        soft, hard, max_cps = float(z["max_width_per_line"]), float(z["max_width_per_line"]) + float(z["overflow_tolerance"]), float(z["max_cps"])
    else:
        e = {**DEFAULTS["en"], **cfg.get("en", {})}
        soft = hard = float(e["max_chars_per_line"])
        max_cps = float(e["max_cps"])
    min_cue = float(cfg.get("min_cue_sec", 0.8))
    two = 0
    for n, c in enumerate(cues, 1):
        lines = c["text"].split("\n")
        if len(lines) > int(cfg.get("max_lines", 2)):
            problems.append(f"cue {n}: {len(lines)} lines (max {cfg.get('max_lines', 2)})")
        for ln in lines:
            w = line_measure(ln.strip(), zh)
            if w > hard:
                problems.append(f"cue {n}: line width {w:.1f} > {hard:g}: {ln.strip()[:30]}")
        if len(lines) >= 2:
            two += 1
            total = line_measure(join(tokenize(" ".join(l.strip() for l in lines))), zh)
            if total <= hard:
                problems.append(f"cue {n}: two lines used but one line fits ({total:.0f}): {' / '.join(lines)[:40]}")
        dur = c["end"] - c["start"]
        w_all = line_measure(" ".join(l.strip() for l in lines), zh)
        if dur < min_cue - 0.01:
            warnings.append(f"cue {n}: duration {dur:.2f}s < {min_cue}s")
        if dur > 0 and w_all / dur > max_cps * 1.25:
            warnings.append(f"cue {n}: reading speed {w_all / dur:.0f} cps > {max_cps:g}")
        for li, ln in enumerate(lines):
            toks = tokenize(ln.strip())
            for ti, u in enumerate(toks):
                u["s"], u["e"] = c["start"], c["end"]
                all_units.append(u)
                last = ti == len(toks) - 1
                if last and li == len(lines) - 1:
                    # A caption end is a cue edge; the gap to the next caption is the pause (build_cues keeps a real
                    # pause of PAUSE_SEC or more when it stretches a short caption).
                    u["ce"] = True
                if last:
                    marks[len(all_units) - 1] = f"cue {n}" + (" line 1/2" if li == 0 and len(lines) > 1 else " end")
    _, _, why, _ = analyze(all_units)
    for i, r in enumerate(why):
        if r and i in marks:
            problems.append(f"{marks[i]}: forbidden break: {r} ('...{all_units[i]['t']}' | '{all_units[i + 1]['t']}...')")
    return {"problems": problems, "warnings": warnings, "stats": {"captions": len(cues), "two_line": two,
                                            "forbidden_breaks": sum(1 for i, r in enumerate(why) if r and i in marks)}}


def read_srt_raw(path) -> list:
    """Like read_srt but keeps the line breaks inside each cue (needed to check lines per caption)."""
    text = Path(path).expanduser().read_text(encoding="utf-8").lstrip("\ufeff").replace("\r\n", "\n")
    cues = []
    for block in re.split(r"\n\s*\n", text.strip()):
        lines = block.split("\n")
        ti = next((k for k, l in enumerate(lines) if "-->" in l), None)
        if ti is None:
            continue
        a, b = lines[ti].split("-->")[:2]
        body = "\n".join(l.strip() for l in lines[ti + 1:] if l.strip())
        if body:
            cues.append({"start": parse_ts(a), "end": parse_ts(b), "text": body})
    return cues


def cfg_from_pack(path) -> dict:
    cfg = {k: (dict(v) if isinstance(v, dict) else v) for k, v in DEFAULTS.items()}
    if path:
        c = load_json(path).get("caption", {})
        for key in ("en", "zh"):
            cfg[key] = {**cfg[key], **c.get("limits", {}).get(key, {})}
        for key in ("max_lines", "min_cue_sec", "hold_sec", "strip_speaker_prefix", "strip_leading_filler", "strip_inline_filler"):
            if key in c:
                cfg[key] = c[key]
    return cfg


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    b.add_argument("--srt", required=True)
    b.add_argument("--start", type=float, required=True)
    b.add_argument("--end", type=float, required=True)
    b.add_argument("--out", required=True)
    b.add_argument("--pack")
    k = sub.add_parser("check")
    k.add_argument("--srt", required=True)
    k.add_argument("--pack")
    a = p.parse_args()
    cfg = cfg_from_pack(a.pack)
    if a.cmd == "build":
        caps = build(read_srt(a.srt), a.start, a.end, cfg)
        write_srt(a.out, caps)
        res = check(caps, cfg)
        print(f"{len(caps)} captions -> {a.out}; {res['stats']}")
        for pr in res["problems"]:
            print("  PROBLEM:", pr)
        for pr in res["warnings"]:
            print("  warn:", pr)
    else:
        res = check(read_srt_raw(a.srt), cfg)
        print(res["stats"])
        for pr in res["problems"]:
            print("  FAIL:", pr)
        for pr in res["warnings"]:
            print("  warn:", pr)
        sys.exit(1 if res["problems"] else 0)


if __name__ == "__main__":
    main()
