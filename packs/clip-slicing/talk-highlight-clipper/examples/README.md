# Examples (all fictional data)

The sample transcript is a fictional Chinese fixture; the pipeline itself is language-agnostic.

`master.srt`, `exclude.json`, `silences.json`, `chapters/w01.json` and `cands/*.json` were **made up to demonstrate the formats**; none comes from a real video. `out/` holds the results produced from them.
The trial on real material is in `../docs/trial-report.md` (v0.1); the v0.2 two-stage flow has **not been re-run on real material**.

Content: a fake 187.5-second live stream - opening small talk, a sponsor read, two Q&A segments and a monologue, a closing.

## Reproduce (two-stage flow)
Run from the pack root. (On Windows use `py -3 -I ...` instead of `python3 -I ...` [untested].)
```bash
python3 -I scripts/chapters.py merge examples/chapters/w01.json --srt examples/master.srt --pack pack.json \
        --silences examples/silences.json --out examples/out/chapters.json
python3 -I scripts/windows.py split-chapters examples/master.srt --chapters examples/out/chapters.json --out-dir examples/out/chapter_windows
python3 -I scripts/windows.py merge-candidates examples/cands/w01.json examples/cands/w02.json --source-duration 187.5 --out examples/out/candidates.json
python3 -I scripts/chapters.py assign --candidates examples/out/candidates.json --chapters examples/out/chapters.json --out examples/out/candidates_ch.json
python3 -I scripts/snap_boundaries.py --srt examples/master.srt --candidates examples/out/candidates_ch.json --pack pack.json \
        --silences examples/silences.json --out examples/out/snapped.json
python3 -I scripts/build_scoring_pack.py pack.json --source-min 3.1 --chapters examples/out/chapters.json --out examples/out/merged_pack.json
python3 -I selection/scoring/scripts/score_select.py examples/out/merged_pack.json examples/out/snapped.json --out examples/out/result.json
python3 -I scripts/chapters.py cap --result examples/out/result.json --candidates examples/out/snapped.json --pack pack.json --out examples/out/result_capped.json
python3 -I scripts/chapters.py coverage --chapters examples/out/chapters.json --result examples/out/result_capped.json \
        --candidates examples/out/snapped.json --pack pack.json
python3 -I scripts/build_plan.py --result examples/out/result_capped.json --srt examples/master.srt --pack pack.json \
        --candidates examples/out/snapped.json --video source.mp4 --width 1920 --height 1080 --out-dir examples/out/plan
```
The `title_rows`/`title_quote` fields in `snapped.json` were added by hand, simulating the output of `prompts/title-copy.md`. `source.mp4` in `plan.json` is a placeholder: use the real inbox path of your source.

## What this run produced (to compare against script behaviour)
| Step | Result |
|---|---|
| Chapters | 3 chapters; the opening 0-35 s and the closing are `skipped` (with reasons), so the gaps are marked ok; the 5.2 s gap at 182-188 s is marked small |
| Candidates | 6 -> 5 after dedupe; the sponsor read was assigned to a "gap" (`mostly in a gap`) |
| Snapping | Start moved back to the sentence start, trailing next question dropped, leading "对。" (an acknowledgement) dropped; **the short clip's `payoff_quote` is not inside the clip -> `PAYOFF MISSING`, `boundary_complete=false`** |
| Scoring | 3 selected; 2 blocked (sponsor read: ad + duration; short clip: boundary + duration) |
| Per-chapter cap | 1 per chapter, none above 2, so nothing was cut |
| Coverage | All 3 chapters hit, **PASS** |

## Counter-examples (tested in a scratch folder, not in this directory)
- Remove chapter 1's highlight -> `MISS`, **FAIL**; write a `none_reason` for that chapter -> PASS (hit rate 67% below 80% only warns).
- 3 selected in one chapter with a cap of 2 -> the lowest-scoring one is marked `over_chapter_quota`.
- Chapter merge: two windows both contain the "cost-cutting Q&A" -> keep the longer one; a 12-second transition piece is merged into the adjacent chapter; a bad range is rejected; a 35-second gap with no reason is marked `NEEDS REVIEW`.
- A title's `title_quote` exists in the transcript but not inside this clip -> `qa_check.py plan` reports `not inside the clip`.

## What these examples do **not** prove
- No real transcript, real pause data or real long video; chapter splitting and sentence-boundary logic were exercised only on this constructed data.
- No VN tool was called; the calls in `plan.json` were never executed.
- The scores, evidence and titles in the examples are made up and do not mean the model would produce the same results.
