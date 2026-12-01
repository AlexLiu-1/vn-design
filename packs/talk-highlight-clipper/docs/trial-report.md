# Trial report: this pack on a real interview (2026-11-19, historical)

Material: a local file supplied by the user (`<sample-1>.mp4`, copied into the VN inbox as `interview-test.mp4`).
Evidence tags: **[tested]** obtained in this run; **[read]** from reading the transcript / looking at frames; **[inferred]** inference.

## 1. Material overview [tested]
| Item | Value |
|---|---|
| Specs | 960x720 (4:3), 25 fps, h264, 27.9 min, 119 MB, about 570 kbps |
| Content | Single on-camera seated interview; **the host's questions were cut out**, so it is effectively the guest's monologue; the first ~2 minutes are a teaser of later quotes |
| Picture | White **burned-in captions** at the bottom; a broadcaster **logo** top-left; guest's face at x about 0.5-0.65 |
| Layout call | `center_crop` (crops away burned-in captions and logo); `fit_blur` keeps the burned-in captions, sharper picture but duplicated captions |

## 2. Results per step
| Step | Result | Notes |
|---|---|---|
| Pre-check | Readable (after copying into the inbox), has audio | [tested] |
| Transcription | Two parts (0-1200 s: 661 cues; 1200-1671 s: 267 cues), 928 cues total; 20 minutes of audio took about 12 minutes | **No punctuation**, almost no gaps between cues; the part boundary cut a word ("感情"); SRT times are absolute source times |
| Names | One person's name appears in several spellings (刘生英/刘胜音/刘声音/六声音, 王美丽/汪美丽/汪伟丽); the burned-in caption shows "章若楠", the transcript says "张若南" | Only the one the picture could confirm was replaced (8 places); the rest left unchanged |
| Silences | `-35 dB/0.3 s`: 188 segments; `-30 dB/0.15 s`: 528; `-45 dB`: 0 | Only 4-7 of 11 chosen cut points were near a pause |
| Selection | I read the full text and picked 12 candidates (1 duplicate, 1 too short, 1 deliberately marked as half a sentence); 11 after merge/dedup | |
| Snapping | Sentence unit = cue (no punctuation); cut points land on cue boundaries | See 3.1 |
| Scoring | Gates blocked 2 (1 too short, 1 half sentence); 9 passed 0.70; `max_clips=6` cut 3; final 6 clips: 46-74 s | Scores 0.78-0.86 |
| Project build | Built only 1 (c9, highest score): 65.5 s, 9:16, 26 caption screens, 1 title | The other 5 got only a plan and SRT, not built |
| QA | See 3.3 | |

Final selection (snapped, absolute seconds): 216.7-263.3 (certain at first meeting), 472.3-530.1 (the idealised other), 889.5-944.2 (friends: the lesson not in the textbook), 1394.1-1459.7 (does choosing not to love you make you happy), 1466.0-1539.8 (the pinky promise at recess), 1635.0-1669.1 (be your own best friend).

## 3. Problems the trial exposed (all fixed in the pack)

### 3.1 Cut points
| Problem | Cause | Change |
|---|---|---|
| Sentence-boundary script nearly useless on real data | Transcript has no punctuation and no gaps: the first version merged whole parts into 2 "sentences" | `build_sentences` now uses punctuation / gaps / **real silences**; if none, one cue = one unit; added a silence script (later replaced by VN `analyze_audio`) |
| Most chosen cut points not on a silence | Guest speaks fast; sentence ends often have no detectable pause | Snapping only does "cue boundary + prefer pauses (up to 0.5 s extra)"; completeness is judged by the model plus a human read |
| Pause-preference bonus 2.0 pulled an end into the next sentence | Example: 944.16 pulled to 946.08 | Bonus changed to 0.5 |
| **7 of my 11 candidates used a cue's end time as the start** (off by one line) | The line format gives only start times, easy to misalign | Candidates gained `start_text/end_text`; fuzzy-compared after snapping, mismatch sets `boundary_complete` false; the prompt documents both fields |

### 3.2 Captions and titles (found only by looking at frames in VN)
| Problem | Change |
|---|---|
| Caption lines had 9-14 characters, **VN fits only about 7-8 Chinese characters per line** (size 22); extras wrap, a screen becomes 4 lines covering the face | `max_line_width` 14 -> 8; recorded "about 165 / font size characters" |
| Second title line of 12 characters clipped left and right at the default size 36 | Title size 28, line length caps 10/13 |
| The last 0.19 s of a clip fell into the next sentence, so the last screen mixed in the next sentence's text | A cue that overlaps the clip only slightly (< 0.4 s while the cue is longer than 1 s) is not shown |
| Last screen only 0.18 s | If the last screen is too short, merge into the previous one or borrow time |
| Source has burned-in captions; overlaying captions duplicates them | `build_plan.py` gained `--crop-height` and `--source-burned-captions`; both approaches documented |

### 3.3 Finished-clip QA (project 107) [tested]
| Item | Result |
|---|---|
| Opening | All 6 selected clips have a face in the opening frame (12 preview frames); c9 opens on an expressive face |
| Captions | Two lines, each <= 8 characters, not covering the eyes, positioned from chin to neck |
| Title | Both lines inside the frame |
| Ending | End frame stops on "当下就成了永远" and no longer mixes in the next sentence |
| Burned-in captions / logo | Cropped away |
| **Loudness** | **-15.2 LUFS (target -14 +/-1, low); true peak 0 dBTP (limit -1, exceeded) -> needs `loudnorm` after export, not done** |
| Picture | The crop scales 345x612 up to 1080x1920, soft; a static crop clips the edge when her head moves (frame at 48 s) |
| Caption text | Contains misheard words (e.g. "土相性作", "摆当摆当"), left unchanged; the user should confirm |

## 4. Not done, not verified
- The other 5 clips were not built into projects and nothing was exported; no audio was listened to, so whether endings are complete "by ear" was judged only from the transcript and silence positions.
- `fit_blur`, `split_two`, `active_speaker_cut`, `set_caption_style`, `analyze_audio(include:[silence])` were never called.
- The sample has one on-camera guest only: "host + guest" layouts, speaker-switch crops, and live-stream gates (ads / dead air / chat) were not exercised; the `segment-map` pre-filter was unused (material < 90 min, not a live stream).
- **The 0.70 threshold barely filters** (9 of 11 passed) because the scores I gave were mostly 3-5; threshold and weights were not calibrated and need a human-labelled evaluation set.
- The selection itself was made by me (the agent) after reading the full text; its quality was not evaluated by a human; whether the 6 clips are "worth publishing" is the user's call.
- One project was built without giving the user a confirmation list first (to test the VN calls); project 107 stayed in the user's VN and counts toward the project quota.
