# Scoring card: how autoclip filters highlights, and how this module uses it

Evidence tags: **[code-read]** read the source; **[docs-read]** read docs/prompts; **[research]** autoclip research article (with evidence strength); **[inferred]** my inference; **[?]** unconfirmed. Read on 2026-11-18; autoclip was not installed or run for this card.

## 1. Does autoclip have a "built-in scoring tool"?

**There is no trained viral-prediction model, and no signal scoring such as audio energy or laughter detection.** All its scoring is "an LLM scores against criteria + code does deterministic filtering", in four layers:

| Layer | Object | How it scores | Source |
|---|---|---|---|
| 1. Clip scoring (old pipeline step 3) | Each topic in the outline/timeline | `LLMScoringBackend` sends the clip (outline, content, absolute start/end, transcript excerpt) to an LLM and gets back `final_score` (0-1) and `recommend_reason`; four criteria: **information value, emotional resonance, spread potential, structural completeness**. Pluggable: the `ScoringBackend` protocol (`score(clips)->list`), so a replacement needs no LLM key. Scores that do not line up are matched by id, then by outline, **and if still unmatched get a 0.5 fallback marked `score_source=fallback`**. | [code-read] `pipeline/step3_scoring.py`, `scoring_backend.py`, `quality.py::align_scores`; [docs-read] `docs/SCORING_BACKENDS.md`, recommendation prompt |
| 2. One-pass picking (new pipeline `clip_finder`) | The whole transcript | The same call directly gives `score` (0.0-1.0); the prompt says "**0.7 or above counts as worth publishing**", plus title and reason; windows of ~60 minutes with 4 minutes overlap; overlap above 50% of the shorter one is deduped. | [code-read] `pipeline/clip_finder.py` |
| 3. Deterministic selection (code) | Scored clips | `select_clips`: **keep everything >= threshold** (default 0.7, adjustable in settings, range (0,1]); below `min_keep` fill by score and mark `fallback`; above `max_clips` truncate by score; result in time order. A `DurationProfile` gives min/target/max and keep counts by total length. Subtitle highlights additionally dedupe at >0.8 overlap, max 6. | [code-read] `quality.py::select_clips/DurationProfile`, `studio/subtitle_highlights.py` |
| 4. Visual-route highlights (no captions) | Events in sampled-frame windows | The model gives each event an `event_type` (gameplay/menu/reward_screen/loading/other/unknown) and `watch_score` (0-100 integer, by "visible action/change, result feedback, standalone watchability"); **first exclude menu/reward/loading by type, then take the top 6 by watch_score**; a high score needs visible grounds; the docs say plainly it is **not an ad-performance prediction**. | [code-read] `studio/intelligence.py`; [docs-read] `docs/SMART_IMPORT.md` |
| 5. Selection radar v1 (**picks source videos, not clips**) | Candidate long videos | 100-point scale: growth 25, guest popularity 20, freshness 15, fit to Chinese-audience topics 15, copyright risk (inverse) 10, hook density 10, format (length) 5, allow-list +2; >=65 cut now, 50-64 keep watching, <50 or blocked by a gate is filtered; hook density counts digits/assertion words/story signals per thousand words. **This code is not in the repo** (`input-filter-v1/`), only a weight chart and text; weights are empirical and **not calibrated on their own data**. | [research: low] `article-zh.md` section 4, `sources.md` |

Hard constraints such as minimum duration, cut-point snapping and dedupe are all code (see `boundaries.py`); the scoring model only judges content value.

### Weaknesses worth noting (do not copy as-is)
1. **A single opaque score**: the model gives one 0-1 number, so you cannot see why it is high; the 0.7 threshold and 0.5 fallback are uncalibrated [code-read].
2. **Fallback pads the list**: below `min_keep` it adds low-scoring clips (marked `fallback`); the visual-route docs explicitly say "do not pad highlights" - the two routes disagree.
3. **No hard "half-sentence ending" score item**: cut-point completeness relies on the later snapping code, scoring does not penalise it.
4. **"Hook" exists only as a word-frequency count in the radar**; clip scoring has no "does the opening have a face/event" item, yet the research says this is one of the strongest selection signals [research: medium].
5. **The prompt hard-codes durations** (90 s minimum, 3-8 minutes), overridden by appended parameters at the end.

## 2. This module's design (changes relative to autoclip)

| Change | Reason |
|---|---|
| **Split the single score into 6-7 dimensions of 1-5**, each with anchors; the script computes the total from category weights | Explainable and tunable; a new category only changes weights |
| **Add `standalone` (holds up without context) and `hook_strength` (opening)** | Research: a face/event in the first 1.5 seconds and a sentence that stands alone are selection-layer signals [research: medium / low-medium] |
| **A 4-5 must carry evidence**, otherwise the script caps it at 3 and warns | Borrowed from the visual route's "a high score needs grounds", extended to the subtitle route |
| **Hard gates** (half-sentence ending, fabricated claim, rights risk, non-gameplay picture, duration out of range): not a deduction, a straight "not selected" | These problems cannot be offset by a deduction; autoclip scatters them in code |
| **Penalties** (speculative title -0.10, controversy-driven -0.10, needs fan context -0.08) | From the research's "do not copy" list [research: low-medium] |
| **`min_keep` may be 0** (visual categories); fallback clips marked `fallback_low_confidence` | "Return zero results if there is no credible event" |
| **Durations are not in the prompt**, they come from `pack.json` | Avoids autoclip's hard-coding problem |
| **Scripts use only the standard library, config is JSON** | A system Python may lack PyYAML/Pillow/numpy (met in a previous run) |

## 3. Dimension anchors and six-category weights

Anchors (1/3/5) are in `prompts/score-clips.md`. Weights and durations are all **[inferred]** starting values:

| Dimension | Interview/podcast | News | Documentary/explainer | Variety/film | Game/live | Vlog/magazine |
|---|---|---|---|---|---|---|
| information_value | .25 | .30 | .20 | .05 | .05 | .10 |
| emotional_resonance | .15 | .05 | .10 | .25 | .15 | .20 |
| spread_potential | .15 | .10 | .10 | .20 | .10 | .10 |
| structural_completeness | .15 | .20 | .20 | .20 | .20 | .15 |
| standalone | .15 | .20 | .10 | .05 | .05 | .10 |
| hook_strength | .15 | .15 | .15 | .15 | .15 | .15 |
| visual_value | - | - | .15 | .10 | .30 | .20 |
| **Route** | subtitle | subtitle | hybrid | hybrid | visual | hybrid |
| **Target duration (s)** | 45-90 | 30-80 | 60-135 | 22-60 | 20-60 | 20-60 |
| **Basis** | A | B | B | A/B | A/B experimental | A/B |

Basis: **A** = autoclip has a direct prompt/research support; **B** = only indirect support; **experimental** = autoclip itself only has a design-level, unvalidated proposal. Where each category's weight leaning comes from:
- Interview/podcast: the `speech`/`opinion`/`business` prompts' "viewpoint value, complete Q&A" + research "a sentence that stands alone" [research: low-medium].
- News: research on AJ+ (shorter is better) and the 60 Minutes listing framework; stresses factual completeness and standalone understanding [research: low-medium].
- Documentary: research on Veritasium's "frame-0 physical demo" for spoken openings [research: medium]; the `knowledge` prompt.
- Variety/film: the `entertainment` prompt's "laugh point / interaction / plot completeness" + research "a face with an expression within 1.6 seconds" [research: medium].
- Game/live: the visual-route doc's event completeness "setup -> key action -> result"; streamer clips favour faces over screen [research: medium]; **experimental**.
- Vlog/magazine: the `experience` prompt + editorial template; the Vogue comparison is observation only [research: low].

## 4. How to tune the threshold

The starting threshold 0.70 corresponds to a weighted average of about 3.5 across dimensions. Procedure:
1. For each category prepare >= 3 sources and mark by hand the segments "worth publishing" (several reasonable start/end choices allowed).
2. Run this module and compare: hit rate, top-3 hit rate, whether gate blocks are reasonable, whether fallback clips are really bad.
3. Adjust weights/thresholds, write back to `pack.json`, bump the version, and record the change and samples in the README.
Judge rule effectiveness only on same-material / same-account comparisons, never across accounts (keeping autoclip's evidence hygiene).

## 5. Limits
- Scoring is still an LLM (here, the agent) judgement, only split up, anchored and aggregated by code; **it does not predict views**.
- Weights, thresholds and durations were not validated on our own material.
- The visual route is bound by VN `inspect_media` limits (12 frames / 512 px), so recall will be lower than autoclip's visual route [untested].
- The selection radar (choosing source videos) is out of scope: it depends on external data such as channel growth, and there is no code in the repo.
