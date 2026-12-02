# AutoClip trial run and rule analysis (historical research note)

Evidence tags: **[tested]** results from a run on 2026-11-19; **[code-read]** read from the autoclip 1.5.7 source (`backend/pipeline/*`, `prompt/*`); **[inferred]** my judgement.
Material: a 27.9-minute single-speaker seated interview (`<sample-1>.mp4`, 960x720). The earlier v0.1 trial of this pack used the same file, so the two runs compare directly.

## 1. How the run went (timeline)

| Step | What was done | Result / pitfalls |
|---|---|---|
| 1 | `git clone` the repo, read `skills/autoclip/SKILL.md`, copy it into the agent's skills folder | The skill is only **usage instructions**; the real work is done by the MCP/CLI. The repo also has a `product-board` skill, not installed |
| 2 | Register the MCP server (`uvx autoclip-mcp`) | First connection timed out at 30 s: uvx was downloading 107 dependencies; connected after pre-downloading |
| 3 | `check_environment` | **Whisper unavailable.** The desktop app's Whisper runtime is compiled for Python 3.13, but `uvx` defaults to 3.12 -> `ImportError` (missing `numpy._core`). Using `uvx --python 3.13 autoclip-mcp` fixed it |
| 4 | After restart, `start_clip_job` (raw-clip interface, marked deprecated) | Returned a `project_id` immediately; polled with `get_job_status` |
| 5 | Caption stage | First run downloads the Whisper `base` model (about 145 MB at about 2 MB/s); transcribing 27.9 minutes of audio took about 5.5 minutes (log timestamps); all other stages together about 1.5 minutes |
| 6 | Done | 10 clips + 1 collection, written to the app's per-project output folder (`<autoclip-data>/projects/<project_id>/output/`) |

> Path choice: the user said "clips"; the skill says "raw highlight clips and collections only" goes through `references/legacy.md` (the `start_clip_job` line), and only "finished video + cover + copy + ZIP" uses `start_quick_output`. **No cover, copy or publish kit was made in this run.**

## 2. AutoClip architecture [code-read]

```
Skill (instructions only) --calls--> MCP / CLI / desktop app --share--> backend (same data folder; the desktop home shows the same project)
                                                           |
 SRT/Whisper -> step1 outline -> step2 timestamps -> refine_timeline -> step3 score/filter -> step4 title -> step5 cluster -> step6 ffmpeg
```

| Step | File | What it does | Key rules |
|---|---|---|---|
| 0 | `media_precheck.py` / Whisper | Pre-check; local transcription if there are no captions | Local `faster-whisper base`; output has **no punctuation**; this sample came out in **Traditional Chinese** |
| 1 | `step1_outline.py` + `prompt/` outline prompt | Split the SRT into blocks by character count (default 5000); the LLM proposes a topic outline per block | **Coverage first** (95%+, both start and end covered); topics 3-12 minutes; better too many than too few |
| 2 | `step2_timeline.py` + `prompt/` timestamp prompt | Locate start/end of each topic inside the block, output JSON | Prompt hard-codes "min 90 s, target 3-6 min, max 8 min", **but a duration profile overrides it** (below) |
| 2b | `quality.py: refine_timeline` | Second pass in code | Snap to nearest cue (3 s window); too short -> extend forward or merge with neighbour; too long -> cut at a cue; overlap over 50% -> merge |
| 3 | `step3_scoring.py` + `prompt/` recommendation prompt | Per block, the LLM batch-gives `final_score` (0-1) and a one-line reason | Dimensions: information value, emotional resonance, spread potential, structural completeness (**one overall score**); threshold 0.7, `min_keep` tops up, `max_clips` truncates |
| 4 | `step4_title.py` + `prompt/` title prompt | Batch-generate one title | Faithful to the source, no exaggeration |
| 5 | `step5_clustering.py` + `prompt/` clustering prompt | Keyword pre-clustering + one LLM clustering call | 2-5 clips per collection (prompt) / code default cap 10; at least 2; on failure fall back to pre-clusters, then to a "high-score collection" |
| 6 | `step6_video.py` / `video_processor.py` | ffmpeg cuts by start/end; a collection is concatenated in `clip_ids` order into one video with a thumbnail | Output is a file, not editable |

**Duration profile `profile_for(total_sec)`** [code-read]:

| Tier | Total length | Min | Target | Max | Topic-count hint | `min_keep` / `max_clips` |
|---|---|---|---|---|---|---|
| short | < 8 min | 20 s | 30-90 s | 150 s | 3-6 | 2 / 6 |
| medium | < 30 min | 45 s | 60-180 s | 300 s | 4-10 | 3 / 10 |
| long | >= 30 min | 90 s | 120-360 s | 480 s | scaled by hours | 3 / max(12, 16 x hours) |

This 27.8-minute sample falls in the medium tier. **Note the tier switch at 30 minutes: material just over 30 minutes suddenly gets long chapters of 90 s minimum.**

## 2b. What its "clips" really are [tested]

| Metric | Value |
|---|---|
| Topics extracted by the LLM / parsed OK / after merging | 19 / 15 / 11 (4 "too short, merged with next") |
| Chapter durations | 51-299 s, mean 139 s (11 chapters: 189, 195, 99, 299, 150, 89, 82, 129, 166, 51, 77) |
| Coverage | **91.4%** (chapters nearly end to end) |
| Snap offset | p50 = p90 = 0 s (the LLM times already sat on cue boundaries) |

**Conclusion: AutoClip's "clips" are chapter splits (the video cut by topic), not highlight selection.** Scoring only decides which chapters to keep; it never looks for a shorter highlight inside a chapter. For short-video platforms, 6 of 11 chapters exceed 120 s, so they are "chapter videos", not short videos.

## 3. Scoring behaviour [tested]

| Observation | Data |
|---|---|
| Scores of the 11 candidates | 0.78 / 0.82 / 0.85 / 0.85 / 0.86 / 0.88 / 0.88 / 0.90 / 0.92 / 0.92 / 0.95 |
| Passed the 0.7 threshold | **11 / 11** (100% pass rate, range only 0.17, only 8 distinct values) |
| Actual selection | 10 clips: `max_clips=10` cut the lowest (0.78, the "letter-writing" segment); **the threshold filtered nothing** |
| Recommendation reasons | All positive ("emotional intensity off the charts", "hits the soul"); none states a deduction |

**Why**: the LLM gives one 0-1 total, which is naturally high and clustered; the threshold is absolute and does not adapt to the distribution. So "scoring" barely discriminates and the count cap does the real work. -> This pack's `calibration` (switch to top-40% by rank when pass rate > 70% or range < 0.2) and the scoring module's (`selection/scoring/`) 1-5 dimension scores + evidence + gates.

## 4. Titles and collections [tested]

| Problem | Evidence | This pack's approach |
|---|---|---|
| Titles fail silently | 4 of 10 selected clips (#6-#9) have no title (file name `clip_N`); 5 of 11 chapters have no title | `import_autoclip.py` flags `title_fallback`; the agent fills a title that must carry a `title_quote`; fallback titles are never treated as final |
| Collection theme mismatch | Only 1 collection (2 clips: #2 and #6), titled "emotions and relationships", blurb about romance psychology -- **the content is friendship, the blurb is romance** | The source is a **hard-coded theme list** in the code (investing, live interaction, cultural differences ...) with preset blurbs [code-read]; this pack's clustering prompt takes themes only from the clip content |
| Inconsistent count rules | Prompt says 2-5 clips, code has `MAX_CLIPS_PER_COLLECTION = 10` | Rules defined once, in `pack.json -> collections.rules` |
| Fallback "high-score collection" | On clustering failure, groups by >= 0.8 into a "top clips" collection [code-read] | Return zero collections rather than pad with a leaderboard |
| Collection output not editable | ffmpeg concatenates into one mp4 | One collection = one VN project; clips on the main track, captions shifted along the collection timeline and imported once |
| Captions | 913 cues, **0 with punctuation**; the sample opening line is Traditional Chinese | Use VN `transcribe_media` for a Simplified-Chinese SRT, then pass it to AutoClip as `srt_path` |

## 5. Comparison: same material, two kinds of output

| | AutoClip run | v0.1 trial of this pack (see `trial-report.md`) |
|---|---|---|
| Unit | Chapter (topic segment) | Highlight clip |
| Count / duration | 10 clips, 51-299 s | 6 clips, 46-74 s |
| Coverage | 91.4% | Only the best parts |
| Cut points | LLM times, on cue boundaries | Sentence boundary + pause snap + `start_text/end_text` check |
| Scoring | One 0-1 total, threshold does not discriminate | 1-5 dimensions + evidence + gates |
| Collections | 1, theme mismatch | None (added in v0.2) |
| Output | mp4 file | Editable VN draft |

**They complement each other**: AutoClip is good at quickly producing a full-video chapter map; this pack is good at picking short, complete highlights from that map and building editable drafts.

## 6. v0.2 changes and the files they touch

| Problem | Change | Files |
|---|---|---|
| No chapter layer; highlights searched in a 60-minute window | Chapter-first mode: chapter map -> one small window per chapter group for highlight search | `prompts/chapter-map.md`, `windows.py split-chapters`, `pack.json -> chapters` |
| AutoClip results could not be reused | Bridge: read its project metadata, produce `chapters.json`, report problems | `scripts/import_autoclip.py` |
| Threshold does not filter | Pass-rate / range check, switch to rank-based when needed | `scripts/score_spread.py`, `pack.json -> calibration` |
| No collections | Collection clustering prompt + structure check + one-collection-one-project VN plan | `prompts/collection-cluster.md`, `scripts/build_collections.py`, `pack.json -> collections` |
| Collection captions misaligned | Per-clip captions shifted by cumulative duration, merged into one SRT, one `import_srt` | `build_collections.py` |
| Titles silently missing | Flag fallback titles, do not treat as final | `import_autoclip.py` |

## 7. Agent + VN MCP division of labour (recommended flow)

```
0 Pre-check       VN inspect_media / copy into the inbox
1 Transcribe      VN transcribe_media (paged) -> windows.py merge-srt        [optional: pass the SRT to AutoClip as srt_path for a pre-run]
2 Chapter map     Agent runs chapter-map (or import_autoclip.py reads AutoClip results) -> chapters.json
3 Highlights      windows.py split-chapters -> agent picks per window (scoring module + live-stream extras) -> merge-candidates
4 Cut points      snap_boundaries.py (sentence boundary + pause + start_text/end_text)
5 Score           build_scoring_pack + score_select.py; score_spread.py checks whether the threshold works
6 Collections     Agent runs collection-cluster -> collections.json -> build_collections.py validates
7 Confirm         Show the user: clip list + collection list + blocked reasons + zero-collection note
8 Build drafts    build_plan.py (single) / build_collections.py (collections) -> one project at a time -> preview_frames
9 QA / export     qa_check.py + VN preflight; ask the user before exporting
```

Who does what: the **agent** handles anything that needs understanding the content (chapters, picking, titles, clustering, looking at frames); **scripts** handle repeatable checks and plans (snapping, dedup, validation, caption shifting); **VN MCP** handles transcription, project creation, captions, preview, export; the **AutoClip MCP** is optional, used only to get chapters and scores quickly.

## 8. Not verified

- **Actually building a collection project in VN** (several in/out points from one source file, merged `import_srt` captions, `set_transition`, `set_cover`): only a plan was generated; VN was never called for it.
- Whether VN duplicates media for every clip when the same source file is reused on the main track (disk use for long sources).
- Whether transitions shorten the timeline, and the effect on caption sync.
- The `chapter-map` prompt itself was never run on a real window; whether chapter-first mode beats a 60-minute window rests on one comparison with one source, no evaluation set.
- The scoring calibration numbers (70% / 0.2 / 40%) are starting values [inferred].
