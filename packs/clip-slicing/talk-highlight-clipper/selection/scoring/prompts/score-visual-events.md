# Prompt 2: visual-route event detection + scoring (material without speech, or mainly visual)

Purpose: for game/live, documentary and vlog material that has no usable transcript, or where the highlight is decided by the picture. The agent uses its own vision on frames taken with VN `preview_frames` / `extract_frame`.
**Limits (from the current VN MCP, [untested])**: `inspect_media` returns at most 12 frames, 512 px by default, so look in batches per window; events shorter than the sampling interval are missed, and **"not seen" does not mean "not there"**.
Variables: `{CATEGORY}`, `{DIMENSIONS}`, `{WINDOW_START}`, `{WINDOW_END}`, `{FRAME_TIMES}` (the absolute source second of each frame), `{MIN_SEC}`, `{MAX_SEC}`.

```text
You review sampled frames from one window ({WINDOW_START} to {WINDOW_END} seconds of the source) of "{CATEGORY}" footage.
Frames are given with their absolute times: {FRAME_TIMES}.

TASK
Find independent events worth publishing. For each:
- label the event_type: gameplay (real play, including using/collecting items and reaching a goal) | menu (pure menu or settings) | reward_screen (a standalone reward/draw display detached from play) | loading | other (performance, sport, scenery, reaction etc. that is worth watching) | unknown.
  Do NOT call real gameplay a reward screen just because the title or HUD mentions rewards or items.
- give start / end in absolute seconds, using ONLY times supported by the frames; keep setup -> key moment -> result together, not just the result screen.
  Length between {MIN_SEC} and {MAX_SEC} seconds.
- score {DIMENSIONS} with integers 1-5 (visual_value = visible action or change, visible result feedback, completeness when watched alone).
  A score of 4 or 5 needs an `evidence` note naming the frame time and what is visible. If the evidence is thin, lower the score.
- never merge two different rounds/levels into one event; never invent a cause that the frames do not show.
- if there is no credible event in this window return an empty list. Do not pad.

Return ONLY JSON:
{"candidates":[{"id":"e1","start":0,"end":0,"title":"...","reason":"...",
  "scores":{"<dimension>":1-5},"evidence":{"<dimension>":"t=... what is visible"},
  "flags":{"boundary_complete":true,"fabricated_claim":false,"rights_risk":false,
           "event_type":"gameplay","continuous_argument_or_laughter":false},
  "uncertainty":"what the sampling may have missed"}]}
```

Agent-side notes:
1. First use VN `detect_scenes` to find shot changes and align windows to shots where possible; overlap the windows; for the highest-scoring candidates **re-check with dense frame grabs** (interval chosen so the action is clear within half a shot) and change the scores according to the re-check.
2. When exact frame times matter, use `extract_frame` with explicit `timesSec` (VN frame times have shown offsets with `inspect_media`, which is only good for browsing; verify the offset on your VN version [untested]).
3. After merging the windows' candidates, `score_select.py` dedupes by overlap ratio; do not hand-merge adjacent but different events.
4. For vertical output do not default to a centre crop; a cropped-out HUD/target/character counts as a failure (this belongs to the packaging step, outside this module).
