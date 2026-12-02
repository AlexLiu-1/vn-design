# VN MCP recipe: how to use the scoring module

> VN capabilities are based on an earlier capability gap report (2026-11-17) and the tool list. **No VN tool was called for this module, so every status below is "untested" in practice**; P0 needs item-by-item verification. Status words: `tested` / `supported` / `approximate` / `impossible` / `untested`.

The VN MCP itself has no "selection/scoring" tool. This module splits scoring into **agent judgement (prompts) + script aggregation (`score_select.py`)**, then lands the result with VN tools.

## Flow

| Step | What to do | Tool | Status |
|---|---|---|---|
| 0 | Pre-check: duration, audio track, specs; choose the route (subtitle / visual / hybrid) | VN `inspect_media(path, count:0)` | supported |
| 1 | Choose the category (1 of 6, recommend one to the user, changeable) | Agent looks at 12 frames (`inspect_media` with `timesSec`) | supported |
| 2 | Transcribe (use the SRT if one exists) | VN `transcribe_media` or `generate_captions_in_project` (temporary project, trash it afterwards) | supported; **sentence-level times only**; errors on material without speech |
| 3a | Subtitle route: feed the whole transcript, by window, to `prompts/score-clips.md` | Agent | supported |
| 3b | Visual route: `detect_scenes` for shots, then feed batches of frames to `prompts/score-visual-events.md` | VN `detect_scenes`, `preview_frames`; exact frames via `extract_frame` | approximate (12-frame, 512 px limit) |
| 4 | Merge all window candidates into `candidates.json` and run `score_select.py` | `python3 -I selection/scoring/scripts/score_select.py selection/scoring/pack.json candidates.json` | script, supported |
| 5 | Take the opening frames of selected candidates, run `prompts/hook-check.md`, overwrite `hook_strength` with `hook_score`, then **re-run step 4** | `extract_frame` / `preview_frames` | supported |
| 6 | **Show the user the candidate list (title, start/end, score, reason, evidence, blocked reasons) for confirmation** | - | - |
| 7 | After confirmation, build one VN project per candidate: `create_project` -> `add_clips` (trim in) -> `import_srt` -> ... | VN project tools | supported (`add_clips` onto an empty placeholder project clears captions/sfx; call `get_project` first and pass `expectedRevision`) |

## What to report to the user
- Selected list: id, start/end, duration, final score, `selected_by` (threshold / fallback_low_confidence).
- Blocked list with reasons: `gated` (which gate), `invalid` (which field is missing), `duplicate`, `below_threshold`, `over_max_clips`.
- When `zero_result=true`, say plainly "no credible clip"; **do not lower the threshold to pad**; lowering is the user's decision.
- All `warnings` (capped for missing evidence, missing flag, penalties).

## Cannot do / be careful
| Item | Note |
|---|---|
| Word-level timestamps | None; `boundary_complete` can only be judged from sentence-level times + pauses, **approximate** |
| Scoring source videos (selection radar) | Out of scope; needs external data such as channel growth and guest popularity |
| On-screen text / sensitive info | VN has no OCR; screen-recording material needs a human look (an access token was seen once) |
| Lip movement / speaker | Not in VN; only transcript labels and the agent looking at frames |
| Downloading links, publishing | Out of scope; this module handles only the user's own local material they have the right to use |
