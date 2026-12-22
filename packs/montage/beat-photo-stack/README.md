# Beat Photo Stack Style Replication Pack v1.1

**What the name means**: Beat + Photo + Stack: photos land on the music beat and stack up (formerly called "Photo Pile Dump"). A roughly 9.5-second 16:9 short: **1 fast-sweeping background video -> a photo lands in the centre every 0.2 s and the pile grows higher -> one fixed sentence in the four corners, with brackets framing the photo pile in the middle**.

**Pack name**: `beat-photo-stack`.

**Where to start reading**: `style-card.md` (preflight check -> beat sync -> rules -> VN capability comparison -> build -> self-check -> risks).

## What you need to prepare
- At least 12 **different** photos (the sample has about 46; with fewer the photos repeat and the style gets weaker).
- 1 background video whose camera itself moves sideways (car window, walking, a pan).
- A licensed piece of music (optional; without it use the fixed 0.2 s interval).
- Software: VN (with the MCP connection), Node.js 14+ (also needed to re-measure a sample).

## Files
| File | What it is for |
|---|---|
| `style-card.md` | **Main document**: all rules and steps |
| `style-params.json` | Machine-readable parameters (fit-box, text coordinates / font / size, beat rule, audio), each with an evidence label |
| `tools/make_slot_table.js` | Builds each card's landing time, rotation and fit-box (fixed interval, BPM, or VN beat points); the output can be pasted into `add_overlay` / `set_beats` |
| `tools/measure_card_flips.js` | Re-measures the card landing interval of a sample (or your own reference video); Node, Windows and macOS |

> Not included: the sample's own frames, and the exports of the verification projects (they contain licensed third-party music, watermarked test footage and, for the later rounds, the user's family photos, so they cannot be distributed). The numbers measured from them, and the verification log, are in the main document (appendix A and B).

## Quick start
```
# Fixed 0.2 s interval (no music)
node tools/make_slot_table.js --duration 9.4 --interval 0.2 --t0 0.033 --photos 12 --out slots.json

# Locked to the music's BPM (example: 150 BPM, one card per half beat)
node tools/make_slot_table.js --duration 9.4 --bpm 150 --subdiv 2 --t0 0 --out slots.json

# Locked to the beat points that VN's analyze_music returns, one extra card between every two beats
node tools/make_slot_table.js --duration 9.4 --beats "0.28,0.72,1.16,1.6" --subdiv 2 --out slots.json
```
Then build in VN following section 6 of the main document. **Note: `add_overlay` takes at most 8 photos per call.**

## Platform notes (Windows / macOS)
- `make_slot_table.js` is plain Node.js (14+) and runs the same on Windows and macOS.
- `measure_card_flips.js` is plain Node.js (14+, no other software) and runs the same on Windows and macOS: `node tools/measure_card_flips.js --frames-dir <folder>`. It is only needed when you re-measure a sample, not for making a video. It replaces a PowerShell script that needed Windows. It was run on macOS on synthetic frames and was not run on Windows. `tools/package.json` marks the folder as CommonJS so that the tools also run inside a clone of the vn-design repository.
- This pack was measured and built with VN for Windows; VN for Mac has **not** been checked.

## Status (honest version)

- Version 1.1: `measure_card_flips.ps1` (Windows only) was replaced by `measure_card_flips.js` (Node, Windows and macOS).- Only 1 sample; only the first 3.3 seconds were analysed frame by frame (30 fps): the card interval is exactly 0.2 s, and the rest is inferred on the same grid.
- Built and exported twice in VN with 6 photos (looped) + a forest aerial background + a local mp3: v1 on the fixed 0.2 s grid, **v2 locked to the music's real beat points (43 cards; the first 15 cards landed at most 0.063 s from plan)**; layout and text positions matched the sample (main document, appendix B).
- v3/v4 used 12 different images; **v5 used 43 all-different real photos (every card different); 30 cards in the first 3.3 s and in 6.0-9.3 s landed at most 0.063 s from plan**. The v4/v5 exports contain the user's family photos and are **not in this pack**.
- **No listening check by a human**; only one track was tested (136.4 BPM); the first `detect_beats` run, other BPMs, portrait orientation, a static background and the maximum text length are **unverified**.


---

## Spec v2 additions

This copy follows the style-pack spec v2 where that did not conflict with the existing pack. Compared with the earlier version of this pack: the pack folder and the main files were renamed to the spec names (`style-card.md`, `style-params.json`, version number moved into `manifest.json`), the status words in the VN capability table were changed to supported / approximate / impossible / untested, and the files below were added. Rules and measured values are unchanged.

New files:
| File | What it is |
|---|---|
| `manifest.json` | v2 manifest: kind, `vn` block (Pro, credits, uploads), `inputs` you replace, rights legend, file index |
| `source/source.json` | The sample's facts and the copyright note (the sample itself is not included) |
| `tokens/tokens.json` | Colours, fonts, type scale and positions, independent of output format |
| `prompts.md` | Agent prompts for building this style in VN, plus the human-in-the-loop rules |

### Cost and privacy statement
- Pro resources: none needed (built on a non-Pro, signed-in account).
- Credits: none.
- Uploads: only detect_beats on the first detection of the user's own music.
- CawCut: not used; this pack is complete without it.
- Verified: VN 0.6.4.282 (Windows), 2026-11-26 (beat lock tested on one song, 136.4 BPM; not listened to).

### Metrics (spec section 9)
Similarity, first-pass rate, cost per video, number of human interventions: no baseline collected yet.
