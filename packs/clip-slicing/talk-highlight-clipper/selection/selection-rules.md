# Selection rules (clip-slicing module)

Machine-readable source: `pack.json` (and the vendored scoring module in `selection/scoring/`). This page is the human summary. All numbers are starting values `[inferred]` unless tagged otherwise; calibrate them on at least three of your own sources.

## 1. Input constraints
- Local files only, with the right to use them. No link downloading, no publishing.
- Typical source length: 30-360 minutes. Spoken content with a clear audio track. Silent footage is out of scope.
- Language: `auto`; set `language` explicitly when speech is mixed or the detection is wrong.

## 2. Two-stage selection
1. **Chapters first** (do not miss anything): split the whole source into consecutive topic chapters. Every gap between chapters needs a written reason, and a repeated teaser is marked `teaser_repeat`.
2. **Highlights second** (short and complete): 0-2 highlights per chapter, each inside one chapter. A chapter with no credible highlight returns a `none_reason`; never lower a threshold to pad.

Chapter length tiers by source length `[code-read]` (the numbers are AutoClip's product judgement, not an experiment):

| Source length | Chapter min | Chapter target | Chapter max |
|---|---|---|---|
| under 8 min | 20 s | 30-90 s | 150 s |
| under 30 min | 45 s | 60-180 s | 300 s |
| 30 min or more | 90 s | 120-360 s | 480 s |

## 3. Highlight rules
| Rule | Value |
|---|---|
| Duration | min 25 s, target 40-90 s, max 90 s; 60-180 s only for a continuous argument or laughter |
| Content | one complete question and answer, or one complete idea, from its first sentence to the end of the answer |
| Payoff | every candidate carries `payoff_quote`; it must be inside the clip |
| Title | two rows, grounded in a `title_quote` that is inside the clip |
| Start | skip greetings and filler; if the first sentence is weak, move the start to the next sentence, otherwise lower the hook score; never invent a hook |
| End | stop in the pause after the answer; drop a trailing next question only when a speaker-change gap exists |
| Per chapter | at most 2; global cap by source length (60 min: 6, 120 min: 10, 240 min: 14, longer: 18) |

## 4. Gates (a failing candidate is dropped)
`boundary_incomplete`, `fabricated_claim`, `rights_risk`, `promo_segment`, `dead_air_or_technical`, `sensitive_info_visible`. Penalties: `depends_on_live_chat` (0.1), `repeats_earlier_point` (0.08).

## 5. Boundary snapping
Cut at a cue edge, preferring a real pause (VN `analyze_audio`, silence threshold -30 dB, minimum 0.15 s). Lead pad 0.15 s, tail pad 0.3 s, at most 3 s moved either way. Transcripts without punctuation can only be cut at cue edges, so a person must read the first and last line of each clip `[tested]`.

## 6. Framing
Default `fit_blur`. Use `center_crop` for a single-camera single speaker; `split_two` for side-by-side feeds; `landscape_keep` for multi-camera cuts. VN has no face or speaker tracking: following a speaker needs hand-made crop keyframes (`set_keyframes`), so it is approximate. Check camera-cut density with `detect_scenes` before choosing a layout `[untested]`.

## 7. Coverage check (must pass before delivery)
Every non-excluded chapter has a selected highlight or a `none_reason`; every long gap has a skip reason. A hit ratio below 0.8 only warns; a MISS or an unexplained gap fails the check. Coverage means every chapter was looked at, not that highlights fill the video.

## 8. Cover and copy
Cover frame: `set_cover` on a frame with a clear face or a readable event, taken after the hook second. Copy: short, factual, built only from words in the clip, never a claim the speaker did not make.

## 9. Batch plan
One VN project per selected clip. Before building, show the plan (clips, layout, caption style source, credit steps, uploads) and wait for one confirmation. Check the project count and free disk first (`list_projects`, `get_workspace`).
