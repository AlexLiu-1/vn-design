#!/usr/bin/env python3
"""Keyframes for scene 5 (spring card spread) and the texts that ride on each card.

Prints JSON {role: keyframes}. Each text item's keyframes are the card's keyframes
plus the text's offset from the card centre, rotated with the card, so card and text
stay together. x is clamped to 0-1 because VN rejects anything else.

  python3 gen_card_keyframes.py            # five cards, defaults from tokens.json
"""
import json, math

CARDS = [  # centre x, rotation, label length
    (0.1, -5, 6), (0.3, 3, 8), (0.5, -3, 7), (0.7, 5, 5), (0.9, 0, 6)]
OFFS = {  # px offsets from the card centre for a 346x484 card
    "number": (-110, -203, 1.0), "glyph": (-60, 10, 0.7), "shadow": (0, 27, 1.0), "card": (0, 0, 1.0)}

def kfs(cx, rot, off, expand, kind, m=1.0):
    dx, dy = off
    def pos(c, r, s):
        a = math.radians(r)
        x = c + (dx*math.cos(a) - dy*math.sin(a))*s/1080
        y = .5 + (dx*math.sin(a) + dy*math.cos(a))*s/1920
        return round(min(1, max(0, x)), 4), round(y, 4)
    peak = .45 if kind == "shadow" else 1
    k = []
    x, y = pos(.5, 0, .1)
    k.append({"atSec": 6.62, "opacity": 0, "scale": round(.1*m, 3), "x": x, "y": y, "rotation": 0})
    k.append({"atSec": 6.7, "opacity": peak, "scale": round(.1*m, 3), "x": x, "y": y, "rotation": 0})
    x, y = pos(.5, rot, 1)
    k.append({"atSec": 7.0, "easing": "back-out", "scale": m, "x": x, "y": y, "rotation": rot})
    k.append({"atSec": 7.1, "scale": m, "x": x, "y": y, "rotation": rot})
    x, y = pos(cx, rot, 1)
    k.append({"atSec": 7.75, "easing": "damp-4", "scale": m, "x": x, "y": y, "rotation": rot})
    k.append({"atSec": 7.85, "scale": m, "opacity": peak})
    if kind == "card" and expand:
        k.append({"atSec": 8.07, "easing": "cubic-in", "scale": 6, "x": .5, "y": .5, "rotation": 0})
    else:
        k.append({"atSec": 7.95, "opacity": 0})
    return k

out = {}
for i, (cx, rot, ln) in enumerate(CARDS):
    last = i == len(CARDS) - 1
    out[f"card{i+1}_shadow"] = kfs(cx, rot, OFFS["shadow"][:2], last, "shadow")
    out[f"card{i+1}_card"] = kfs(cx, rot, OFFS["card"][:2], last, "card")
    out[f"card{i+1}_number"] = kfs(cx, rot, OFFS["number"][:2], last, "text")
    out[f"card{i+1}_glyph"] = kfs(cx, rot, OFFS["glyph"][:2], last, "text", OFFS["glyph"][2])
    out[f"card{i+1}_label"] = kfs(cx, rot, (-173 + 22 + 6.85*ln, 208), last, "text")
print(json.dumps(out, indent=1))
