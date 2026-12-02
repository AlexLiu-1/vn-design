# Style card: interview / live-stream long-to-short (style pack v2, clip-slicing)

Evidence: **high / medium / low** follows the autoclip research article's wording (158 public samples, same-account comparison, no data from their own accounts, so most items are low-medium); **[inferred]** is my design; **[vn-docs]** comes from VN's own guides; **[tested]** from the real-interview trial. **These are defaults, not growth promises.**

## Core style (must keep) vs adjustable parameters
| Must keep (the style) | Adjustable (start values, retune on your own material) |
|---|---|
| Select first, package second: a complete Q&A or complete point, standing on its own | duration target 40-90 s (min 25, max 90; 60-180 only for continuous debate / laughter) |
| Every title has a verbatim `title_quote`; every clip has a `payoff_quote` inside it | scoring threshold (0.70 barely filters in trials) |
| Cut on sentence boundaries; never end on the next question (when a speaker-change pause proves it) | `lead_pad_sec`, `tail_pad_sec`, boundary tolerance |
| Captions via SRT, 1 line by default (2 only when a single line cannot hold one indivisible unit), EN <= 42 chars / ZH <= 12 full-width (+1 tolerated) per line, never break negation/number+unit/proper noun/subject+verb, never over the face | caption size (22), stroke (6), colours |
| No fake LIVE badge, no >= 2 s brand end card, no invented questions, no small-talk opening | title size (28), title position (y 0.12) |
| Default: no transitions, no music, no effects; one continuous shot | layout choice per source (`fit_blur` default) |
| No clip is better than a padded clip (`none_reason`, zero result allowed) | loudness target (-14 LUFS +/-1, true peak <= -1 dBTP; report only) |

## 0. When to use
Use for a **local, rights-cleared** long interview / podcast / interview-style live stream (30 minutes to several hours) that must become several editable vertical VN drafts, each with two-line captions and an optional title, plus a QA list. Not for: link downloading, publishing, courseware, ad or product videos, short sources with one obvious clip (just trim it).

## 1. Design tokens
Mirrors `tokens/design-tokens.json` (the file is the source of truth; if they differ, the file wins).
| Token | Value | Evidence |
|---|---|---|
| Canvas | 9:16 vertical (`landscape_keep` keeps the source ratio for Bilibili / landscape) | [inferred] |
| Caption colour | white (#FFFFFF), bold per VN preset | [tested] readable |
| Caption stroke | black (#000000), width 6 | [tested] readable |
| Caption font | VN's caption preset; a Chinese font via `search_resources(kind:"font", language:"zh")` only if the user asks (Source Han Sans Bold is listed, needs download) | [query] |
| Caption size | 22 (about 13 Chinese characters fit on a line on a 9:16 canvas in VN 0.7.0.287) | [tested] |
| Caption lines | <= 2 per screen, <= 12 full-width characters per line (Latin counts 0.55 wide) | [tested] about 13 CJK characters per line at 9:16 size 22 on VN 0.7.0.287 (7-8 in the first trial) |
| Caption position | VN preset, lower-middle (covers chin to neck, not the eyes); `import_srt` has no x/y | [tested] |
| Title | two lines; line 1 setup or quote <= 10 characters, line 2 "who + concrete act/number" <= 13 characters; size 28; `x:0.5, y:0.12`; 3 s at the start | [tested] size 36 clipped a 12-character line |
| Margins | bottom and right edge of 9:16 are reserved for app buttons: no text there | [vn-docs] |
| Sound | -14 LUFS +/-1, true peak <= -1 dBTP (autoclip's engineering default); VN cannot normalise inside a project | measured after export |

## 2. Assets and inputs
- **Input 1 (required)**: the user's own source video (local file, rights to use).
- **Input 2 (optional)**: a hot-word list (names, product terms) used at the SRT stage (`names.json`).
- **Input 3 (optional)**: the user's own style assets (caption style, font, logo, sticker). If given, they come first.
- Resource order for any style, animation, sticker, filter: user upload -> VN resource library (`search_resources` -> `get_resource`, read `when_not_to_use`) -> AI generation only if the library truly has nothing and the user agrees to the credit cost. Query `caption_style` again every run. Interviews default to no stickers / filters.
- CawCut is disabled in this pack (it is optional and needs sign-in and credits; see README).

## 3. How to do it in VN
Full table with evidence in `vn-recipe.md`; summary:
| Status | Effect | Way in VN |
|---|---|---|
| tested | vertical project + trim | `create_project(aspectRatio:"9:16")` + `add_clips(clips:[{path, trimStartSec, trimEndSec, crop}], scaleMode:"fill")` |
| tested | `center_crop` (single person, removes burned-in captions) | `crop.height <= 0.85` |
| supported | `fit_blur` (default) | `scaleMode:"fit"` + `set_background(type:"blur", blur:60)` |
| approximate | `split_two`, `active_speaker_cut` | `add_overlay` + `crop`; `split_item` + `set_crop` |
| tested | captions (SRT, clip-relative) | `import_srt(fontSize:22, color, strokeColor, strokeWidth)` |
| untested | caption style library, per-word highlight, caption position | `search_resources(kind:"caption_style")`; `active-word` text animation; `set_caption_style` |
| tested | title (two lines) | `add_text(type:"title", ... fontSize:28)` |
| tested | loudness measure | `analyze_audio(include:["loudness"])` |
| impossible | loudness raise, OCR, local word times, speaker / face detection | report or look at frames |

## 4. Cost and privacy declaration
- **Credit steps**: cloud transcription (`engine:"cloud"`, only for material >= 30 min and only if the user chooses it; tell the user `requiredCredit` first); AI generation of a missing style asset (only after the user agrees to the cost). **TTS is not used.**
- **Uploads user media**: cloud transcription only (the audio is uploaded). Everything else runs locally.
- **Pro**: none required; Pro resources are offered only if clearly the best fit, and the user decides.
- Local transcription (`whisper_turbo`) is free and uploads nothing.

## 5. Checklist (quick; full list in `qa-checklist.md`)
- [ ] Source is the user's own, readable by VN (inbox copy done), has an audio track.
- [ ] Transcription engine chosen per the 30-minute rule and recorded in `run.json`.
- [ ] Names unified at the SRT stage (`master.fixed.srt`); uncertain names listed.
- [ ] Every non-excluded chapter has a highlight or a `none_reason`; coverage PASS.
- [ ] Each clip has `payoff_quote` and `title_quote` inside the clip; <= 90 s.
- [ ] Start and end are on sentence boundaries; no trailing next-question.
- [ ] First 1.5 s show an expressive face or a clear event; no small-talk opening.
- [ ] Captions <= 2 lines, <= 12 characters per line, widest screen checked with `preview_frames`, not over the face.
- [ ] No sensitive information, third-party logo checked with the user, no brand end card, no fake LIVE badge.
- [ ] Loudness measured and reported (-14 +/-1 LUFS, <= -1 dBTP); not auto-fixed.
- [ ] Resource sources recorded in `run.json -> resources`.
- [ ] One merged user confirmation before building; status word reported honestly.

## 6. Do not copy
Invented questions · fake LIVE badge · speculative hooks · brand end card >= 2 s · third-party logos / news photos · small-talk openings · ending on the next question · ad read-outs as highlights · captions over the face. Also: a 16:9 picture floating in large black bars (use the blurred background of `fit_blur` instead; evidence: low-medium).

## 7. Open questions
- Only one real interview (27.9 min, single person on screen, guest monologue) was run; start values need >= 3 of your own sources (see the scoring module's `scoring-card.md` section 4).
- The sample is a monologue-style interview (the host's questions were cut), so "complete Q&A" was not tested; the unit in practice was "a complete story / point".
- The 0.70 threshold barely filters: 9 of 11 candidates passed (my scores were mostly 3-5); retune with an evaluation set.
- Sentence and pause boundaries are sentence-level estimates; with no word times, a clip is **not guaranteed** to never cut a word.
- No speaker or lip detection; `split_two` and `active_speaker_cut` rely on looking at frames.
- Platform numbers (Douyin recommendation limit, Shorts hard limit) come from autoclip's 2026-09 check; re-verify before use.
- Caption position and caption style library: untested in VN.

---

# Part B3: clip-slicing module

## B3.1 Input constraints
- Local file with an audio track, rights to use, readable by VN (inbox). Live streams of 2-6 hours are handled by windows (60 min, 4 min overlap) and an optional pre-filter.
- Interview / podcast / interview-style live stream. Small talk, ads, chat-reading, dead air, device fiddling and sign-off are noise to exclude first [inferred].
- Choose what: select first, package second. autoclip's research: selection, hook, title and a sentence that stands on its own separate high and low views more than captions, transitions or colour grading (evidence: medium). So the effort goes into selection (scoring module), cut points and hook; packaging is only "clean, off the face, readable".

## B3.2 Selection rules
| Rule | Explanation | Evidence |
|---|---|---|
| One complete Q&A or complete point | from the first sentence of the question / point to the end of the answer; no next question, no small talk | high (autoclip interview prompt and code) |
| Stands on its own | understandable without what came before; `standalone` is scored separately | low-medium |
| Live streams: exclude noise first | small talk, ad read-outs / selling / giveaways, chat-reading filler, dead air, device setup, sign-off | [inferred] |
| Penalise points that need the chat to be understood | the chat is not in the clip | [inferred] |
| Keep one point only once | streams repeat themselves; `repeats_earlier_point` is penalised | [inferred] |
| Duration | target 40-90 s, min 25, **max 90**; 60-180 only for continuous debate / laughter | low-medium; v0.2 cut the max from 120 to 90 (user asked for "within 90 seconds") [inferred] |
| Chapters first, then highlights | split the whole video into chapters, 0-2 highlights per chapter, write a reason if none; the coverage check guarantees "every chapter was looked at" | borrowed from autoclip's outline -> timeline [code-read]; autoclip covered 91% but chapters were 51-299 s with gaps [tested] |
| Payoff inside the clip | every clip has a `payoff_quote`; the line a title promises must be in the clip | autoclip's clip 4 had the title's line outside the clip [tested] |

## B3.3 Framing rules
Layouts (vertical default):
| Layout | When | Trade-off |
|---|---|---|
| `fit_blur` **(default)** | two people in frame, multi-camera, unsure | whole frame visible, picture smaller; captions in the blurred area below |
| `center_crop` | single person, single camera | big picture; `cx` must be on the face, not for people who swap or move a lot |
| `split_two` | side-by-side cameras / two-pane video call | host and guest both visible; does not follow the speaker |
| `active_speaker_cut` | grid call, follow the speaker | cuts on sentence boundaries; <= 3 cuts per clip, otherwise fall back to `fit_blur` |
| `landscape_keep` | Bilibili / landscape | keep the source ratio |
- Chat panel / product panel / station logo in a live picture: crop it out when possible; no captions over areas that cannot be cropped; logos are treated as copyright risk (gate `rights_risk`).

**Burned-in captions / logos in the source (met in the trial)**
- The sample had white burned-in captions at the bottom and a media logo top-left; adding captions would double them.
- Do: `center_crop` with crop height <= 0.85 to remove burned-in captions and logo, then use this pack's captions (worked in the trial); or `fit_blur` keeping the burned-in captions and import no new captions.
- Cost: after cropping, a small part of the original is enlarged (960x720 -> take 345x612 into 1080x1920), so it is softer; a static crop does not follow the person and can cut the head at the edge.
- Whose logo it is and whether the user may use it goes into the confirmation list (`rights_risk`).

**Layout decision table (after looking at 12 frames; choose directly, do not ask separately; put it in the one merged confirmation)**
| What you see | Default layout | Captions | Note |
|---|---|---|---|
| single person, single camera, no burned-in captions | `center_crop` (`cx` on the face) | this pack's captions | softer after enlarging |
| single person, single camera, **burned-in captions / logo** | `center_crop` with `crop-height <= 0.85` (removes bottom and corner logo) | this pack's captions | worked in the trial |
| **multi-camera switching** (wide shot of two, close-ups alternating; `detect_scenes` helps) | `landscape_keep` (16:9) | **do not import**, keep the burned-in captions | a vertical crop loses people; `fit_blur` makes faces tiny in wide shots |
| side-by-side cameras / two-pane call | `split_two` | this pack's captions | approximate, untested |
| picture with chat panel / product panel | crop the panel first, then choose as above | none | no captions over areas that cannot be cropped |
- Logos, show marks, "exclusive" strips at the end: record in `run.json -> layout.logos_or_tags`, put them in the confirmation list for the user to confirm rights, no separate interruption.
- The layout judgement is based on `inspect_media` frames (`maxSize:256` is enough).

**Hook and cut points**
- The first `first_face_sec` (start 1.5 s) needs an expressive face or an understandable event (evidence: medium).
- The first sentence needs a concrete claim, number or real question; if it opens with "hello everyone", "um", "next", "let's look at the chat", move the start one sentence later; if still bad, lower `hook_strength`, **no forced cuts, no manufactured hook**.
- Do not make up a "question card"; only a question actually in the audio may become a card (evidence: low-medium; autoclip explicitly forbids inventing questions).
- Start: leave `lead_pad_sec` before the sentence start; end: land in a real pause after the sentence end, or leave `tail_pad_sec` if there is no pause data.
- Drop a trailing next question: **only if a speaker-change pause precedes it**; otherwise keep it and flag it for a human (sentence-level, approximate).
- Every split inside a clip lands on a sentence boundary.

**Pace and sound**
- Default: no transitions, no music, no effects; one shot from start to end.
- End inside the pause after the answer is finished; no brand end card (a >= 2 s brand end is a "do not copy" item).
- Loudness target -14 LUFS +/-1, true peak <= -1 dBTP (autoclip's QA threshold; evidence: only its engineering default). VN cannot normalise in a project: measure after export and report; the user decides.

## B3.4 Captions
- Via SRT (`import_srt`), clip-relative time; <= 2 lines per screen, **<= 12 full-width characters per line** (Latin characters count 0.55). **Tested**: how many characters fit depends on the canvas and the VN version. The first trial (VN 1.7.0, a 4:3 source) fitted only 7-8 per line at size 22; on VN 0.7.0.287 for Windows with a 9:16 canvas a line held about 13. Look at the widest screen with `preview_frames`, and lower `caption.limits.zh.max_width_per_line` in `pack.json` if VN wraps it.
- Remove speaker prefixes ("Host:") and opening filler words; no punctuation at line start; strip trailing commas and full stops, keep question and exclamation marks.
- Font: VN caption preset; size 22, white, black stroke 6 (readable in the trial) - **check the widest screen with `preview_frames` before changing**. The preset position is lower-middle, which covers chin to neck, not the eyes.
- Captions over the face or the platform button area count as a failure (the bottom and right edge of 9:16 are left for app buttons [vn-docs]).
- **Style source (v0.5)**: caption style, text style, animation, stickers, filters: **user uploads first; otherwise query the VN library first** (`search_resources` -> `get_resource` reading `when_not_to_use`); only if the library truly has nothing, ask whether to AI-generate. Query `caption_style` every run and use an id if suitable; only otherwise use the colour/stroke start values above. Interviews still default to no stickers / filters.
- Cannot: `import_srt` has no position parameter; per-word highlight untested. The caption style library was empty on this machine earlier; query again, do not carry over the "empty" conclusion.
- Titles (optional): two lines, size 28; **every title must carry a `title_quote`** that can be found verbatim in the transcript; do not guess the speaker's state or motive, add numbers that are not in the audio, or use fake urgency such as "JUST IN" or "LIVE" (evidence: low-medium). Drafts only; the user reads them through before use.

## B3.5 Cover and copy
- Cover frame: `set_cover(atSec)` on a frame with an expressive face and no caption over it (untested; ask the user before export).
- Copy (title, short description): from `prompts/title-copy.md`; every claim must be traceable to the clip's own words (`title_quote`). No invented numbers, no fake urgency.
- Titles and copy are drafts for the user to read through; nothing is published by this pack.

## B3.6 Batch plan
- Per chapter 0-2 highlights, so many chapters means many clips (11 chapters = up to 22); the step-12 list is sorted by score and the user picks which get drafts (default: the starred ones).
- Build one VN project at a time (`build_plan.py` gives the call list and the clip SRTs); check the project total first (`quota_rule`, ask at >= 50); after each, `preview_frames` for opening, widest caption, ending.
- Do not re-run clips that succeeded; list failures separately. Collections (`pack.json -> collections`) are built after single clips.
- QA after building (`qa-checklist.md`), export only after the user agrees.
