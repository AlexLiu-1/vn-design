# Talk Highlight Clipper (style pack v2, clip-slicing, draft v0.5)

A style pack for an agent driving the VN editor MCP: it turns one **local, rights-cleared** interview / podcast / interview-style live-stream video into several editable **vertical VN draft projects** (two-line captions, optional title) plus a QA list. The idea follows [autoclip](https://github.com/zhouxiaoka/autoclip); no code was ported. Highlight scoring lives in the scoring module (`selection/scoring/`).

## What to look at first
| File / folder | What it is |
|---|---|
| `manifest.json` | machine-readable index of the pack (files, version, capabilities) |
| `style-card.md` | the style card: core style vs adjustable parameters, design tokens, how to do it in VN, cost and privacy, checklist, clip-slicing module |
| `prompts.md` | the system prompt for the agent (also see `prompts/`: `chapter-map.md`, `segment-map.md`, `select-live-addendum.md`, `title-copy.md`, `collection-cluster.md`) |
| `flow.md` | the full flow: inputs, outputs, checks, tools for each step; human touchpoints, hard rules |
| `vn-recipe.md` | how each effect is done in VN, with status `tested` / `supported` / `approximate` / `impossible` / `untested` |
| `qa-checklist.md` | acceptance checks before and after each clip |
| `pack.json` | machine-readable spec (transcription, windows, boundaries, layouts, captions, titles, audio, QA, `vn_first`) |
| `tokens/` | design tokens (`design-tokens.json`) mirrored in the style card |
| `selection/` | the vendored scoring module (`selection/scoring/`: prompts, `score_select.py`, scoring card) |
| `reusable/` | reusable parts shared by other packs |
| `docs/` | `permissions-notes.md`, `vn-issues-and-workarounds.md`, `trial-report.md`, `autoclip-analysis.md` |
| `examples/` | **fictional** sample data and the output of one full run |
| `scripts/` | helpers (standard library only): `windows.py`, `chapters.py`, `snap_boundaries.py`, `caption_split.py`, `build_scoring_pack.py`, `build_plan.py`, `qa_check.py`, `run_stage2.py`, `transcript_health.py`, `check_pack.py`, `stage_media.py` and more |

## What it solves
| Problem | What this pack does |
|---|---|
| A live stream of 2-6 hours cannot be read in one pass | parts transcription -> merge -> optional "segment map" pre-filter -> 60-minute windows (4-minute overlap) -> merge and dedupe candidates |
| Half a stream is small talk, ads, chat-reading, dead air | pre-filter + scoring gates (`promo_segment` / `dead_air_or_technical`) + penalties (needs the chat, repeated point) |
| Cut points stop mid-sentence or on the next question | sentence boundary + pause snapping; a trailing next question is dropped (sentence-level, approximate) |
| Captions exceed two lines or cover the face | `bilingual.py` builds source + translation captions (mode A <= 3 lines / mode B <= 4 lines); `caption_split.py` builds one-line captions (<= 42 EN chars / 16 ZH full-width +3) with semantic-safe breaks, clip-relative time, `import_srt`; `qa_check.py srt` verifies |
| Invented titles | each title needs a `title_quote`; `qa_check.py plan` checks it is found verbatim in the transcript |
| Loudness | measure after export (VN `analyze_audio` or `qa_check.py loudness`); report only, VN cannot raise it |

## Requirements
- VN with its MCP server connected (tools such as `inspect_media`, `transcribe_media`, `analyze_audio`, `import_srt`, `create_project`).
- Python 3.9 or newer.
- Nothing else. No ffmpeg, no ffprobe, no shell file commands: VN's own tools do media facts, frames, silences, loudness, transcription.

## Platform notes
- **macOS**: used in the original runs [tested].
- **Windows**: use `py -3` instead of `python3` (for example `py -3 -I scripts/check_pack.py .`). Untested by us [untested].
- Linux: same as macOS commands, untested.
- Docs use forward slashes; scripts use `pathlib`. The VN workspace folder is found at run time with `get_workspace` (it returns the inbox and outbox folders).

## Quick path (agent view, two stages; all paths relative to the pack folder or the run folder)
```bash
python3 -I scripts/check_pack.py .                                                          # validate this pack
python3 -I scripts/stage_media.py <source> --dest <inbox folder from get_workspace>         # copy the source into the VN inbox (flags: --force)
python3 -I scripts/windows.py merge-srt --parts p1.srt p2.srt --offsets 0 0 --out master.srt   # VN part SRTs carry absolute source time
python3 -I scripts/windows.py fix-names --srt master.srt --map names.json --out master.fixed.srt   # unify names (use master.fixed.srt from here on)
# silences: VN analyze_audio(include:["silence"], startSec, endSec) around candidate starts/ends; save the return as silences.json
# Stage 1: chapters
python3 -I scripts/windows.py split master.fixed.srt --out-dir work/windows                 # agent makes chapters per window with prompts/chapter-map.md -> work/ch/*.json
python3 -I scripts/chapters.py merge work/ch/*.json --srt master.fixed.srt --pack pack.json --silences silences.json --out work/chapters.json
#   (with AutoClip: python3 -I scripts/import_autoclip.py --project <project folder> --out work/chapters.json)
# Stage 2: 0-2 highlights per chapter
python3 -I scripts/windows.py split-chapters master.fixed.srt --chapters work/chapters.json --out-dir work/ch_windows
#   agent selects per chapter with selection/scoring/prompts/score-clips.md + prompts/select-live-addendum.md -> work/cands/*.json
python3 -I scripts/run_stage2.py --out-dir work --srt master.fixed.srt --chapters work/chapters.json \
        --cands work/cands/*.json --silences silences.json --source-duration <seconds>
#   coverage PASS -> user confirmation list -> build_plan.py (uses result_capped.json) -> VN call plan -> one project at a time -> QA
```
`run_stage2.py` is one call for: merge-candidates -> assign -> snap -> build_scoring_pack -> score_select -> cap -> coverage. Run conventions and touchpoints are at the start of `flow.md`.

## Status and limits
- **Trial-run once on 1 real interview (27.9 minutes)**; results and exposed problems in `docs/trial-report.md`; only 1 draft project was built, nothing exported.
- VN calls for transcription, project creation, caption import, title, preview and loudness measurement are `tested`; `fit_blur`, `split_two`, export and `set_caption_style` are `untested` (see `vn-recipe.md`).
- Numbers (windows, durations, boundary tolerance, caption width, size, loudness) are start values [inferred]; retune with your own material.
- `stage_media.py`, the cloud-transcription ETA and credit probe, and the resource order of v0.5 are flow / doc changes not yet verified in a real run [untested].

## Changelog
See `CHANGELOG.md`.

## Rights and privacy
- Only the user's own local files that they have the right to use. No link download, no publishing, no uploading except the optional cloud transcription (the user chooses it after being told the credits).
- Station logos and third-party footage are handled as copyright risk and go into the confirmation list.

## CawCut: optional and disabled
CawCut is VN's own product (AI generation); it needs a sign-in and credits. It is **disabled** in this pack: nothing in the default flow calls it. It is only used if the user agrees to AI-generate a style asset the VN library does not have (flow.md, section C), and even then the generated file reaches VN only through an import link the user opens.


## Notes for use

- **Needs**: Python 3 (the programs in `scripts/`; on Windows run them as `python -I`, not `python3 -I`), an installed vn-design, and VN Desktop with its MCP server on.
- **Plan**: this is a script-driven pack. `vn-design plan` does not build its VN calls; it lists the credit and upload steps the pack declares. Before the agent runs the pack's Python programs it must tell you which ones, and run them only after you agree. Use packs only from sources you trust.
- **Cost and uploads**: local transcription is free and uploads nothing. Cloud transcription (offered for sources of 30 minutes or more) spends credits and uploads the audio; the agent quotes first.
