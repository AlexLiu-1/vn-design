# Changelog

## 0.8.1 (2026-12-01)
- Build calls: `build_plan.py` and `build_collections.py` now emit `create_project` (the canvas only) followed by `add_clips` (trim, crop, fill or fit), the calls VN 0.7.0.287 accepts. Docs and examples follow.
- Caption splitting (`caption_split.py`, Chinese): a pause of 0.35 s or more between source cues is a caption break, so a caption no longer fuses two sentences ("生命权跟财产权 哪个更重要1998年"); a caption that crosses a cue edge holds whole cues and never borrows a fragment of the next one; a cue that fits on one line is kept whole; a negation or number rule no longer forbids a break after a pause. `check` follows the same rules.
- Chinese caption width: 12 full-width characters per line (+1 tolerated), down from 16 (+3). VN 0.7.0.287 for Windows fitted about 13 per line on a 9:16 canvas at size 22; look at the widest screen with `preview_frames`, and change `caption.limits.zh` in `pack.json` if VN wraps it.
- `build_plan.py` writes `source_bytes` and `disk_estimate_bytes` to `plan.json` and prints a note: `add_clips` copies the whole source into every project.
- `check` reads the pause between two captions from the gap between them, and the builder no longer lets the stretch of a short caption eat a real pause, so the checker and the builder agree.
- The QA checklist, style card and `pack.json` state the new Chinese line width (12; about 13 fit in VN 0.7.0.287).
- Tests: `tests/test_build_plan.py` (in-process, one clip, temp folders cleaned up) and new cases in `tests/test_caption_split.py`.

## 0.8.0 (2026-11-27)
- Bilingual captions: `scripts/bilingual.py` (`build`, `check`), `qa_check.py bilingual`, `pack.json` -> `caption.bilingual`, `tests/test_bilingual.py`.
- Two display modes: A (default, <= 3 lines, 1+1 or 1+2, never 0+3/3+0) and B (<= 4 lines, 2+2, only when declared). Original on top, translation below; the flexible line goes to the translation.
- Line limits per language (EN 42 / ZH 16, WARN band 43-45 / 17-19, FAIL at 46 / 20); every single-language forbidden break applies to both languages and the worst side decides; number and negation parity warnings.
- Source: VN cloud recognition with `translateLanguage` (per-clip `startSec`/`endSec`, price probed first). Fragment translations are only a draft: blocks are cut on the English side and a reviewed `zh_overrides.<clip>.json` is applied and re-checked.
- Caption animation: `active-word` with a configurable active color (default green `#00D26A`); `set_animation` resets the color, so set it afterwards with `update_text(activeWordColor)` on one original and one translated line.

## 0.7.0 (2026-11-27)
- New caption engine `scripts/caption_split.py` replaces `caption_page.py`: word-timed units, dynamic-programming line/caption breaks, one line by default, EN <= 42 chars, ZH <= 16 full-width (+3 tolerance), second line only when unavoidable.
- Hard rules: never split negation, number+unit, quantifier+noun, proper nouns/terms, subject+verb, title+name, short condition clauses; never end a line on an article / 的 了 着 过. Preferred breaks: punctuation > conjunction > preposition > phrase.
- `qa_check.py srt` now reports forbidden breaks, lines per caption, line length, reading speed. `tests/test_caption_split.py` added.
- Fixed: 16:9 clips were built with the 9:16 limit (8 chars, 2 rows), giving 2-line captions with random breaks. Removed stray empty `scripts/indows.py`.

## 0.6.0 (2026-11-26)
- Converted to style-pack spec v2 (`kind: clip-slicing`): `manifest.json`, `tokens/`, `selection/`, `source/`, `reusable/`, `prompts.md`.
- Renamed from `AC-01-interview-live-clip` to `talk-highlight-clipper`; the scoring pack `AC-00-highlight-scoring` is now vendored in `selection/scoring/`, so the pack is self-contained.
- All file contents are English (the sample transcript in `examples/` stays a fictional Chinese fixture; the pipeline is language-agnostic).
- No hard-coded paths: the VN workspace comes from `get_workspace`; `scripts/stage_media.py` replaces `cp -c`; `scripts/package_pack.py` builds a clean zip.
- No ffmpeg or ffprobe anywhere; VN `analyze_audio` and `inspect_media` replace them. `silences.py` removed.
- Prefer VN-native features (`detect_scenes`, `set_keyframes`, `add_mosaic`, `set_cover`, `get_guide`, caption styles from `search_resources`).
- Windows is supported by design (pure Python standard library, utf-8 I/O, `py -3`) but untested.

## 0.5 (2026-11-26)
- Sources of 30 minutes or more: ask once, recommend cloud transcription with ETA and credit cost (probe with no `maxCredits`); shorter sources run locally and silently.
- Names and hot words are unified in the SRT stage (`windows.py fix-names` -> `master.fixed.srt`), longest spelling first.
- Style assets: user's upload, then the VN library, then AI generation after asking.

## 0.4 (2026-11-26)
- Workarounds for the top-10 VN call problems: transcript health grade, `build_plan.py --overrides`, title capacity warning, run template, project quota rule, layout decision table.

## 0.3 (2026-11-19)
- VN first: `inspect_media` and `analyze_audio` replace ffprobe and ffmpeg; at most three human touchpoints; `run_stage2.py` runs steps 7-10 in one call.

## 0.2 (2026-11-19)
- Two-stage selection (chapters, then 0-2 highlights of at most 90 s), coverage check, `payoff_quote` check.

## 0.1 (2026-11-19)
- First version, trialled once on a real 27.9-minute interview.
