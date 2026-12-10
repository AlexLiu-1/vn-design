# Highlight scoring module (v0.1, draft)

The **selection layer** for an agent driving the VN MCP: which segments to pick from a long video, how to score them, how to filter. Covers 6 content categories: interview/podcast, news, documentary/explainer, variety/film, game/live stream, vlog/magazine.
The scoring mechanism is redesigned after [autoclip](https://github.com/zhouxiaoka/autoclip); **no code was ported**. Packaging (captions, framing, transitions) is not part of this module; the parent pack handles it.
This module is vendored inside the Talk Highlight Clipper pack at `selection/scoring/`. Run the commands below from the pack root.

## Read first
1. `scoring-card.md` - breakdown of autoclip's scoring mechanism (answers "is there a built-in scoring tool?"), what this module changes, the six-category weight table, limits.
2. `pack.json` - machine-readable spec: dimensions, six-category weights, durations, gates, penalties, threshold.
3. `prompts/` - 3 prompts: subtitle-route picking + scoring, visual-route event detection, opening-hook check.
4. `vn-recipe.md` - how this works with the VN MCP; what it cannot do.
5. `scripts/` - `score_select.py` (aggregation, gates, dedupe, selection), `check_pack.py` (validation).
6. `examples/` - a **fictional** sample input and matching output, to show the format.

## How to use (agent view)
```bash
python3 -I selection/scoring/scripts/check_pack.py selection/scoring
python3 -I selection/scoring/scripts/score_select.py selection/scoring/pack.json selection/scoring/examples/candidates.example.json
```
(On Windows the interpreter is `python`: `python -I selection/scoring/scripts/...` [untested].)
The agent follows `prompts/score-clips.md` (or `score-visual-events.md`) to produce `candidates.json` (1-5 scores, evidence, flags) and hands it to `score_select.py`, which returns the selected list and the reasons for blocked ones. **The script decides the total score and the selection; the agent does not compute them.**

## Rule summary
- Each dimension is an integer 1-5; a 4-5 must carry evidence, otherwise the script caps it at 3.
- Total = sum(weight x score/5) - penalties, range 0-1; starting threshold 0.70.
- Hard gates (never selected): half-sentence ending, fabricated claim, rights risk, non-gameplay picture, duration out of range.
- Visual categories may return zero results; subtitle categories use `min_keep=1`, and fallback clips are marked `fallback_low_confidence`.
- The score is an **editing priority**, not a view-count prediction.

## Status and limits
- Weights, thresholds and durations are starting values, **not calibrated on our own material**; `basis` marks how strong the support is per category (A strong, B weak, game is experimental).
- VN capabilities come from an earlier gap report and are **untested** here.
- Only handles the user's own local material they have the right to use; third-party material from the reference research is not part of this module.
- Changelog: v0.1 (2026-11-19) first version.
