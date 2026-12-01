# Flow v0.2: interview / live-stream long-to-short (chapters first, then highlights, then coverage)

Tool names are written without the server prefix. Commands are written `python3 -I scripts/<name>.py ...` (on Windows `py -3 -I ...`, untested).

Tags: **[code-read]** autoclip source mechanism; **[vn-docs]** VN's own guide (v1.7.0); **[tested]** real-interview trial run of 2026-11-19 (see `docs/trial-report.md`); **[inferred]** my design; **[untested]** never run.
**The v0.2 changes (two stages, coverage check, payoff check) have not been re-run on real material.** Every step has a checkable output; do not silently retry a paid call that failed.

## Why two stages
v0.1 was "read once and pick": recall depended on the agent's attention. On a real interview it missed 3 chapters, and 3 candidates that passed the threshold were cut by `max_clips`. autoclip first splits the whole video into chapters and scores per chapter; it covered 91%, but its clips are long (51-299 s), there are gaps between chapters, and the line a title promises may fall outside the clip (`docs/autoclip-analysis.md`).
v0.2: **chapters make sure nothing is missed, highlights make sure the clip is short and complete**: chapters are the search window and the baseline for the coverage check; the output is still 0-2 highlights per chapter, <= 90 s, each with a payoff.

## VN-native first
Principle: do whatever VN can do with VN tools (full map in `pack.json -> vn_first`); scripts only cover logic VN does not have (chapter merge/coverage, scoring, boundary snapping, SRT paging, plan building, QA arithmetic).

| Need | VN-native way |
|---|---|
| media facts (duration, size, audio) | `inspect_media(path, count:0)` |
| frames / look at layout | `inspect_media(timesSec, maxSize)`, `extract_frame`, `preview_frames` |
| workspace folders, disk, signed-in, Pro | `get_workspace` |
| transcription | `transcribe_media` (local `whisper_turbo` default, `whisper_medium` more accurate; `engine:"cloud"` costs credits, adds word times via `includeWords`) |
| captions into a project | `import_srt` (with `captionStyle` id from `search_resources(kind:"caption_style")`), `generate_captions_in_project`, `set_caption_style` |
| silences, loudness | `analyze_audio(include:["silence"\|"loudness"])` |
| camera cuts / scene changes (multi-camera layout decisions) | `detect_scenes` |
| crop / framing / follow a speaker | `add_clips(crop)`, `set_crop`, `set_keyframes`, `set_aspect_ratio`, `set_background(blur)` |
| titles, text | `add_text`, `update_text`, `search_resources(kind:"text_template"/"font"/"text_animation_template")` |
| cover frame | `set_cover` |
| hide sensitive info | `add_mosaic` |
| audio clean-up | `set_audio_denoise`, `denoise_audio` |
| stickers, filters, transitions, fx, music, sfx | `search_resources` -> `get_resource` -> `add_sticker`, `set_clip_appearance`, `set_transition`, `set_clip_fx`, `add_audio` |
| VN's own how-to guides | `get_guide` (editing, preflight, captions-check, media) |
| export | `export_project` + `get_job` |

VN cannot: raise loudness (volume <= 1.0, no normalisation), produce word times locally, OCR, detect speakers or faces. Say so plainly where relevant.

What stays outside VN: copying the source into the VN inbox (VN reads only Movies, Pictures and the workspace; there is no import tool) via `python3 -I scripts/stage_media.py <source> --dest <inbox folder from get_workspace>` (flags: positional source, `--dest`, `--force`; [untested] on a real session), and `python3 -I scripts/*` (pure Python). Loudness is **report only**: VN cannot raise a quiet clip.

## v0.4 addendum: what the agent can cover itself from VN's top-10 call problems (details in `docs/vn-issues-and-workarounds.md`)
| # | VN problem | This pack's workaround |
|---|---|---|
| 1 | transcript has no punctuation, rough timing | `transcript_health.py` grades the transcript first (A/B/C) and lists repeated sentences, end-of-file watermark cues and sentences broken at part boundaries; `run_stage2.py` runs it automatically at the start; **at grade C, check every clip's first frame against `start_text`** (step 11) |
| 2 | no hot words for proper nouns | rename at the **SRT stage** (`windows.py fix-names`, see B below); the fixed `master.fixed.srt` goes downstream and back into captions; do not `update_text` one by one after captions are in the project (26 captions = 26 calls) |
| 3 | polling only | parallelise where possible: while one transcription part runs, do layout judgement and frame grabs; use the full `waitSeconds:50` on every `get_job` |
| 4 | results too large | query silences only in windows around candidate starts and ends; `inspect_media` frames with `maxSize:256`, <= 12 frames per call; read the SRT file, do not re-read the `text` in the job result |
| 5 | folders are not created for you | at the start of a run, use **Write** to write `<workspace>/outbox/<run>/run.json` (`templates/run.json`) to create the folder; Write a `.keep` into each part folder |
| 6 | text overflow gives no warning | capacity estimate in `pack.json -> text_fit`; `qa_check.py plan` warns on title lines |
| 7 | linked side effects | **do not `trim_clip` afterwards**: if a start is wrong, change it before the project is built with `build_plan.py --overrides` (`{"c8":{"start_shift":0.9}}`) or rebuild the project; if a trim was done anyway, re-read the title duration and restore it with `update_text` |
| 8 | loudness can only be measured | report only (`qa_check.py loudness --lufs --tp`) |
| 9 | no OCR / face detection | layout decision table in `style-card.md`; burned-in captions / logos are judged from frames and recorded in `run.json` |
| 10 | no batch, quota not visible | before building projects, check the project total via `list_projects` per `pack.json -> quota_rule`, plus `pro` / `signedIn` / free disk from `get_workspace` |

Note: tool names in this pack's docs are written without the server prefix.

## v0.5 addendum: three things (transcription engine for long material, unify names at the SRT stage, resource order)

### A. Transcription engine: guide long material to cloud, do not force it (before step 2)
| Total duration | What to do |
|---|---|
| **< 30 min** | local `whisper_turbo`, **silently**: do not mention cloud, do not ask |
| **>= 30 min** | **stop once before transcribing**, offer the user local vs cloud, **recommend cloud**; if they pick local, run local as usual |

**How to ask at >= 30 min (one question, with all the numbers)**:
1. Estimated time (write "about"): local ~ total duration x 0.5-0.6, cloud ~ total duration x 0.12-0.18. Example: 40-minute material, local about 20-24 min, cloud about 5-7 min.
2. Cloud credits: first `get_workspace` for `signedIn`; then call `transcribe_media(engine:"cloud")` once **without `maxCredits`** - VN does not run it and spends no credits, the job fails with `credits_confirmation_required`, and `details` holds `requiredCredit` (cost) and `remainCredit` (balance). Give both numbers to the user as they are. If they cannot be obtained, say "cloud costs credits, the exact amount could not be obtained"; **do not invent numbers**.
3. Other cloud trade-offs: the audio is uploaded; word-level times (`includeWords` exists only in cloud); local is free and uploads nothing.
4. Recommend cloud, but if the user picks local, go local. If not signed in, ask whether to sign in first (`open_sign_in_page` needs the user's consent); if they do not sign in or credits are short -> local, do not keep asking.
5. User picks cloud: call again with `maxCredits = requiredCredit`. Cloud transcribes the whole file in one go; on failure fall back to parts of `part_min` [untested].
6. Record the result in `run.json -> transcribe.engine_choice`.

**This question is the 4th human touchpoint (only at >= 30 min) and is not counted in the "at most 3" below.** Cloud duration and the return fields of the probe call have not been verified on real long material.

### B. Names / hot words: unify at the SRT stage, then move on (after step 2, before step 3)
VN has no hot words, so the same person's name is often written several ways. **Fix it in `master.srt`, and only then go to chapters / highlights**, so chapters, candidates, `title_quote` and clip SRTs all use the unified spelling; the fixed clip SRTs imported with `import_srt` are the "back-fill into captions", so no `update_text` one by one.
1. Canonical spelling comes from: the user's hot-word list -> material title / description -> name plates / captions you can confirm on screen -> if none, the most frequent one, marked "to confirm".
2. Scan `master.srt`, group spellings that sound alike, and for each group list: canonical spelling, variants, counts, example timestamps.
3. Write `names.json` (`{"wrong spelling":"canonical spelling"}`); put doubtful ones in `uncertain` and do not replace them; keys need enough context (>= 2 characters), so a common word is never replaced globally.
4. `python3 -I scripts/windows.py fix-names --srt master.srt --map names.json --out master.fixed.srt` (longer spellings are replaced first). After this the whole flow uses `master.fixed.srt`; keep the original for comparison.
5. "What was unified, what is to confirm" goes into the single merged confirmation of step 12, not a separate interruption. If the user changes a spelling, re-run `fix-names`; only clip SRTs and titles need rebuilding.
6. Only fall back to `update_text` when the project already has captions (`generate_captions_in_project` was used), and say beforehand that it will be many calls.

### C. Style-type resources: user upload > VN resource library > AI generation (whenever any step needs a style, animation, sticker, filter)
Applies to: caption styles, text templates / animations, fonts, stickers / shapes / borders, filters, effects, clip animations, transitions, masks, music / sound effects.
1. **User-uploaded or user-named**: use it.
2. **VN resource library**: `search_resources(kind, query in English)` -> pick 1-3 and `get_resource` to read `when_to_use / when_not_to_use / intensity` -> then use. Search free ones first (`pro:false`); ask about buying only if a Pro one is the right fit; if there is no description, have the user look at the `includePreview` image.
3. **Only if the library truly has nothing** (two different keyword sets found nothing, or all hit `when_not_to_use`): **AI generation**, and **ask the user first**: "The library has no X; generating one costs about N credits, do you want it?" If yes, use the `cawcut` workflow (`workflow_prepare` gives the credits); `vn_import` only gives the user an import link and **does not put anything into the project**, so the user must import it in VN before use [untested].
4. Record the source used for each item in `run.json -> resources` and list it in the delivery summary.
5. This only governs "where to get it when adding one"; interviews still default to no stickers / filters / transitions. Query `caption_style` again every run (0 results earlier does not mean 0 now).

## Human touchpoints (goal: at most 3 per run; the transcription-engine choice for material >= 30 min counts separately, see above)
1. The user gives the source path (and whether they have the right to use it).
2. **One merged confirmation**: selection list + layout + whether to build projects + name-unification result - **one confirmation, never split into several questions**.
3. (Optional) confirmation before export; and, when loudness is out of range, nothing to fix (report only).

Everything else is automatic: layout is judged from frames and given as a default inside the confirmation above; names are replaced only when the screen confirms them, the rest is listed in the list; on a coverage FAIL, re-extract or write `none_reason` yourself without asking; thresholds that do not filter and caption typos go into the report without interrupting. **Only these cases are asked**: unclear material source, credit-spending actions, project count about to exceed the limit, deleting or overwriting the user's existing content.

## Run conventions (to avoid repeated permission prompts; since v0.2)
1. **Folders**: copy the source into the VN inbox (find it with `get_workspace`); all intermediate files and outputs of one run go in `<workspace>/outbox/<run>/`.
2. **One command, one script call**: `python3 -I scripts/xxx.py args`. Do **not** start with `W=... &&` or `cd ... &&`, do not chain steps into one command, do not use heredoc inline Python; saved allow rules only match the start of a command.
3. **Use entry scripts for multi-step work**: steps 7-10 run in one go with `run_stage2.py` (merge candidates -> assign chapters -> snap -> score -> per-chapter cap -> coverage), so one call means one confirmation.
4. **Edit files with the Edit/Write tools**, not with Python inside Bash.
5. **Permissions**: this pack needs only VN tools plus `python3 -I scripts/*`; no ffmpeg or shell file commands. Generic permission notes (what to allow, what never to allow) are in `docs/permissions-notes.md`. Do not allow a whole Downloads or home folder. Never pre-allow credit-spending, destructive or sign-in/purchase tools.

| Step | What to do | Output / check | Tools |
|---|---|---|---|
| 0 | **Preflight**: duration, audio track, resolution; confirm the material is the user's own and usable; the file is in a place VN can read, otherwise copy it into the inbox | readable / not readable / not checked; no audio track or too short -> refuse [code-read] | VN `inspect_media` (`count: 0`), `get_workspace` (`pro` / `signedIn`, free disk); `stage_media.py` for the copy; use **Write** to write `<workspace>/outbox/<run>/run.json` to create the run folder |
| 1 | **Recognise the layout**: look at 12 frames; note crop areas for burned-in captions / station logos / chat panels; **give the user one recommended layout, changeable** | `layout` (`pack.json -> layouts`) | VN `inspect_media`, `extract_frame`, `detect_scenes` for multi-camera |
| 2 | **Transcribe**: first choose the engine per "A. Transcription engine" (< 30 min silently local; >= 30 min ask once, recommend cloud with ETA and credits). Local: `part_min` minutes per part, each part its own `outputDir`; read the SRT, not the text; use an existing SRT if there is one. **The transcript has no punctuation and part seams cut sentences** [tested] | one SRT per part; `--offsets` 0 (SRT is absolute source time [tested]); `run.json -> transcribe.engine_choice` | VN `transcribe_media`; `windows.py merge-srt` |
| 2b | **Unify names / hot words (SRT stage)**: per "B", scan `master.srt`, write `names.json`, `fix-names` produces `master.fixed.srt`; use it from now on | `master.fixed.srt`; unified / to-confirm list | `windows.py fix-names` |
| 3 | **Silence data (do it after step 5, before step 8)**: only the pauses near candidate starts and ends are needed, so after selecting candidates, query in windows | `silences.json` (`-30 dB / 0.15 s` start values [tested]); save VN's return as it is | VN `analyze_audio(include:["silence"], startSec, endSec)` |
| 4 | *(optional, very long streams)* **Pre-filter**: mark small talk / ads / dead air / sign-off first to save tokens | `exclude.json` | `prompts/segment-map.md` |
| 5 | **Stage 1: chapter map.** Split the whole video into consecutive chapters by topic (chapter length tier by total duration, from `pack.json -> chapters.by_source_length`). Every gap not put into a chapter needs a reason in `skipped`; opening teasers are marked `teaser_repeat`. **With AutoClip you can read its chapters directly with `import_autoclip.py`** (its chapters are long and titles may be missing) | one chapter JSON per window -> `chapters.json`: overlaps handled, boundaries snapped, small gaps closed, too-short chapters merged; **every gap is listed, long gaps without a reason are marked NEEDS REVIEW** | `windows.py split` (windows) -> `prompts/chapter-map.md` -> `chapters.py merge`; or `import_autoclip.py` |
| 6 | **Stage 2: 0-2 highlights per chapter (<= 90 s).** Give one chapter at a time; the scoring module's `score-clips.md` (`selection/scoring/prompts/score-clips.md`) + `prompts/select-live-addendum.md`; each needs `payoff_quote` (the payoff verbatim), `start_text/end_text`, `title_quote`; if the chapter has none, return `none_reason`, **do not pad** | one candidate JSON per window/chapter (with `chapter_note`) | `windows.py split-chapters` (chapter windows) -> the scoring module's prompts |
| 7 | **Merge, dedupe, assign chapters**: candidates overlapping > 50% keep the higher mean score; each candidate gets `chapter_id` by largest overlap, those crossing chapters or in a gap are flagged | `candidates.json` (with `chapter_notes`) -> with `chapter_id` | `windows.py merge-candidates` -> `chapters.py assign` |
| 8 | **Snap cut points**: cue boundaries + prefer real pauses; **check `start_text/end_text` match the cut and `payoff_quote` is inside the clip**; `boundary_complete` comes from the script | `snapped.json`, each with `snap_log` (look for `START/END MISMATCH`, `PAYOFF MISSING`) | `snap_boundaries.py` |
| 9 | **Score, gates, per-chapter cap**: merge the scoring pack (global `max_clips` = chapters x per-chapter cap, only a backstop); duration gate uses <= 90 s (relaxed only for continuous debate / laughter); then keep **at most 2 per chapter** by score. `score_spread.py` shows whether the threshold filters anything [tested: neither autoclip's nor v0.1's threshold filtered] | `result.json` -> `result_capped.json` (`over_chapter_quota`, `zero_result`) | `build_scoring_pack.py --chapters` -> the scoring module's `selection/scoring/scripts/score_select.py` -> `chapters.py cap`; `score_spread.py` (diagnostic) |
| 10 | **Coverage check (must pass)**: every non-excluded chapter either has a selected highlight or a `none_reason`; every gap in the video either has a `skipped` reason or the check FAILs. MISS chapters go back to step 6 to re-extract or get a reason | `coverage` report: each chapter `hit / none_reason / MISS`, hit rate, unexplained gaps | `chapters.py coverage` |
| 11 | **Hook check**: grab the first frames of each selected candidate, run the scoring module's `hook-check.md`; also look for sensitive information (VN has no OCR, human eyes only). **If the material has burned-in captions and the transcript grade is C, add a caption-alignment check**: grab the frame at `start+0.3 s`; the burned-in caption on screen should be `start_text`; if it is the previous sentence, the start is early: write the offset into `overrides.json` and fix it **before building the project** with `build_plan.py --overrides` (no `trim_clip` afterwards) | per clip `hook_score`, `sensitive_info_visible`, start aligned or not | `inspect_media(timesSec, maxSize:256)` / `extract_frame` |
| 12 | **One merged confirmation for the user**: chapter table (hit / reason per chapter), selected highlights (title, start-end, duration, score, reason, evidence, payoff), reasons for blocked ones, excluded chapters and gaps, **default layout and caption approach**, **name-unification result (unified, to confirm)**, **style resource sources (user / VN library id / AI)**, which clips get drafts (default: the starred ones). **One confirmation, no split questions; only build projects after the user confirms** | ticked result | none |
| 13 | **Build VN drafts (one project at a time; first check the project total per `quota_rule`, ask the user at >= 50)**: `build_plan.py` produces the call list and clip-relative caption SRTs, and `disk_estimate_bytes` (add_clips copies the whole source into every project; compare it with the free disk from `get_workspace`); run them one by one; after each, `preview_frames` for the opening, the widest caption and the ending. For collections see `pack.json -> collections` | project id; check record | `create_project`, `add_clips`, `import_srt`, `add_text`, `preview_frames` |
| 14 | **QA**: VN preflight checklist + this pack's `qa-checklist.md`; measure loudness with VN `analyze_audio` and let `qa_check.py loudness --lufs X --tp Y` give the verdict (report only, no auto fix) | Must fix / Worth a look | `qa_check.py`, VN `analyze_audio`, VN `get_guide(preflight)` |
| 15 | **Export and deliver** (ask the user before exporting) | summary table | `export_project`, `get_job` |

**Steps 7-10 in one call** (if needed, first write the `none_reason`s into a JSON and pass it with `--chapter-notes`):
```bash
python3 -I scripts/run_stage2.py --out-dir <run>/work --srt <run>/work/master.srt --chapters <run>/work/chapters.json \
        --cands <run>/work/cands.json --silences <run>/work/silences.json --source-duration <seconds> [--chapter-notes <run>/work/notes.json]
```
The failing step shows its full error and stops; the exit code is the coverage check (0 = PASS). On the interview2 data it selected 19 clips, identical to the manual step-by-step run.

## Hard rules
1. **Do not invent tool parameters**; for effects VN cannot do, say "impossible" and do not fake it with another effect [vn-docs].
2. **No credible clip means zero results**; if a chapter has no highlight write `none_reason`, never lower the threshold to fill; a fallback clip must be marked `fallback_low_confidence` and reported separately.
3. **Every claim in a title and reason must be found verbatim in the clip's own words** (`title_quote` inside the clip); the payoff (`payoff_quote`) must be inside the clip.
4. **If the coverage check fails, do not deliver**: either re-extract, or show the user the MISS list and get confirmation.
5. **Build one project at a time**; `get_project` before editing a project, pass `expectedRevision` on every edit, and `preview_frames` after visual edits [vn-docs].
6. **Bilingual captions** (only when asked): `pack.json` -> `caption.bilingual`. Probe the cloud price per clip (`transcribe_media engine=cloud translateLanguage=<dst>` without `maxCredits`), get agreement, run with `maxCredits`; `bilingual.py build` -> review `<clip>.blocks.json` -> write `zh_overrides.<clip>.json` -> rebuild -> `qa_check.py bilingual`; import with `import_srt` (`replaceExisting:true`); then `set_animation active-word` and `update_text activeWordColor` on one original and one translated line.
6b. **Captions go through SRT** (`import_srt`), do not assemble captions with `add_text` [vn-docs]; one line by default, EN <= 42 chars / ZH <= 12 full-width per line, break rules in `pack.json` -> `caption.break_rules`, built by `caption_split.py` and checked by `qa_check.py srt` [tested on EN, 5 clips; ZH covered by unit tests only].
7. **Keep projects editable**: crop with `trim` / `set_crop`; loudness cannot be fixed inside VN, so only report it [vn-docs].
8. Downloads, credit-spending actions (cloud transcription, AI image generation, etc.) and publishing need asking the user first; cloud transcription must tell the user the credits first.
8b. Style resources: user upload first, then the VN library, AI generation last (ask the user first); never present AI-generated items as library items.
9. List failed single items separately; do not re-run those that succeeded.

## Known trade-offs
- **Count**: at most 2 per chapter, so with many chapters the selection can be large (11 chapters = up to 22 clips). The step-12 list is sorted by score so the user can choose; the score threshold did not filter in trials (`score_spread.py` warns).
- **Coverage is not share of footage**: highlights being 20% of the video is normal; the check is "every chapter was looked at".
- **A chapter boundary can also cut between setup and payoff** (autoclip's clip 4 did): chapters are only search windows, and the `payoff_quote` check is the backstop; candidates crossing chapters are flagged by `assign`.

## Status reporting (autoclip's end-state wording)
`completed` / `partial` (deliver only what finished) / `failed` / `unknown` - **`unknown` must not be reported as done**.
