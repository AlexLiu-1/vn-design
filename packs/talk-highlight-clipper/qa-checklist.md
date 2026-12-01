# QA checklist (run on every clip; report only, never auto-fix)

Two layers: **A. VN's own preflight** (project structure) and **B. pack-specific checks**. The report format follows VN's: **Must fix** / **Worth a look**, with status **Needs action** / **Confirm** / **Fixed and rechecked**; "Fixed" may only be written after re-reading the project and looking at frames. The last line holds only counts, for example `Must fix: 2 · Worth a look: 3`.

## A. VN preflight (from `get_guide(preflight)`; needs `get_project` + `preview_frames`, item by item)
- [ ] Missing media (`inspect_media` cannot read it)
- [ ] Black or empty frames (look at composed frames, not at clip types)
- [ ] Text or audio whose `atSec + durationSec` exceeds the project duration
- [ ] A clip with original sound that is muted or has volume 0
- [ ] Empty text
- [ ] Text clipped out of the frame
- [ ] Jobs still generating (AI transitions, frame interpolation)
- [ ] Too-short clips, captions too fast to read, text over the face or over platform button areas, overlapping text at the same position
- **Coverage note**: sampled frames are not the whole video; anything in `unsupportedEffects` / `unsupportedItems` and missing fonts cannot be read, so say "not covered" in the report.

## B. Pack-specific
| # | Check | How | Verdict |
|---|---|---|---|
| 1 | **Hook**: within `first_face_sec` there is an expressive face or an understandable event; not small talk, a black frame or a station logo | `preview_frames` at 0, 0.5, 1.0, 1.5 s; the scoring module's `hook-check.md` (`selection/scoring/prompts/hook-check.md`) | not met -> Worth a look; pure small talk at the start -> Must fix (move the start later) |
| 2 | **Caption lines / width (each line within `caption.limits.zh.max_width_per_line` in `pack.json`: 12 full-width characters) / leading punctuation / too-short screens / overlap**; after import, check whether VN wrapped the widest screen | `python3 -I scripts/qa_check.py srt <clip.srt> --pack pack.json` | any PROBLEM -> Must fix |
| 3 | **Widest caption screen** does not cover the face, stays in frame, size readable | `preview_frames` at the time of the widest screen | covers face / out of frame -> Must fix |
| 4 | **Start and end are not mid-sentence**: read `snap_log`, the `first:` / `last:` lines and `START/END MISMATCH`; the end frame is not black. With unpunctuated transcripts the script only guarantees cuts on cue boundaries, **a human must read whether the sentence is complete** | `snap_log` and `last_sentence` in `snapped.json`; last frame via `preview_frames` | `boundary_complete=false` -> Must fix; "trailing question kept" -> Confirm |
| 5 | **Title evidence**: `title_quote` exists verbatim in the transcript, line length within limit | `python3 -I scripts/qa_check.py plan plan.json --pack pack.json --srt master.srt` | not found -> Must fix (drop or rewrite the title) |
| 6 | **Ads / dead air / reading-the-chat filler** did not get into the clip | read the clip's whole transcript; compare with `exclude.json` | present -> Must fix |
| 7 | **Sensitive information**: tokens, passwords, phone numbers, private messages, anything private other than the face | look at sampled frames through the whole clip (VN has no OCR); remind the user to self-check before sharing | found -> Must fix (`add_mosaic` or pick another clip); if not everything could be viewed -> say so in the coverage note |
| 8 | **Third-party logos / footage** (copyright risk) | look at frames | present -> Confirm (keep only if the user has the right) |
| 9 | **Loudness**: -14 +/-1 LUFS, true peak <= -1 dBTP | with no volume change, `analyze_audio(projectId, itemId, include:["loudness"])` is enough (sample clip c9: -15.2 LUFS, peak 0 dBTP -> fails); after export re-check with `analyze_audio(path=<exported file>)` or `qa_check.py loudness --lufs X --tp Y` | out of range -> Worth a look; VN cannot raise loudness, the user decides what to do |
| 10 | **Duration** within the category range (max 90 s; relaxed to 180 only for continuous debate / laughter) | `qa_check.py plan` | out of range -> Must fix |
| 11 | **No brand end card >= 2 s, no fake-urgency badge** | look at the last second and the first frame | present -> Must fix |
| 12 | **Caption typos / names**: names were unified at the SRT stage (`names.json` / `master.fixed.srt`); spot-check that project captions have no leftover old spelling of the same name; words clearly misheard (the sample contained garbled phrases) and the `uncertain` list go to the user, not changed by you | `get_project(view:captions)` + VN `captions-check` flow; search for the wrong-spelling keys of `names.json` | leftover old spelling -> Must fix (re-run `fix-names` at the SRT stage and rebuild, no `update_text` one by one); the rest -> Worth a look / Needs the user |
| 13 | **Coverage**: `chapters.py coverage` is PASS; no MISS chapters, no unexplained gaps | run `coverage` and show the chapter table to the user | FAIL -> Must fix (re-extract or write `none_reason`) |
| 14 | **Payoff inside the clip**: `payoff_quote` is in the clip (`snap_boundaries` has no `PAYOFF MISSING`); `title_quote` is in the clip (`qa_check.py plan` has no `not inside the clip`) | read `snap_log` and `qa_check.py plan --srt` | missing -> Must fix (change the title or the range) |
| 15 | **Resource source**: every style / animation / sticker / filter is recorded in `run.json -> resources` with source user / VN library / AI; AI items have user consent and a credit record; the library was not bypassed when it had a suitable item | read `run.json`; re-run `search_resources` for AI items | not recorded, or generated without asking -> Must fix |
| 16 | **Transcription engine record**: material >= 30 min has `engine_choice` (ETA, credits, user choice); material < 30 min went local without bothering the user | read `run.json -> transcribe.engine_choice` | cloud used without telling the credits -> Must fix |

(The three checks added last: 12 names, 15 resource source, 16 engine record.)

## Delivery summary table (one row per clip)
`id | source start-end | duration | score / source (threshold or fallback) | layout | project id | caption screens | QA result | export path | reason blocked (if any)`
Also list: ranges excluded by the pre-filter, whether `zero_result` is true, and checks not covered.
