# Beat Photo Stack Style Replication Pack v1.0 (photo pile + corner text, rule prefix PP)

> A roughly 9.5-second landscape short: **one continuous fast-sweeping background video -> every 0.2 s a photo "slaps" down at the center of the frame, the pile growing higher -> a fixed sentence in the four corners, with brackets in the middle framing the photo pile**.
> This pack only records "what we measured"; anything not measured is marked "Unverified". For the meaning of the labels next to numbers, see section 0.2.

## 0. Read this first

### 0.1 Seven-step overview
1. **Preflight check** (section 1): do you have >= 12 different photos and a background video with horizontal motion.
2. **Set the tempo** (section 4): with music, use VN to read the beat points and compute "the time each card lands"; without music, use a fixed 0.2 s.
3. Run `tools/make_slot_table.js` to get each card's time, angle, and fit-box.
4. Create a 16:9 project in VN and place the background video (horizontal blur, muted).
5. Add the photos with `add_overlay` in batches following the time table (no more than 8 per batch).
6. `add_text` for 6 text items (4 words + 2 brackets), `add_audio` for the music, `set_beats` to put the beat points into VN's beat panel.
7. `preview_frames` to check the first/middle/last frames -> `export_project` -> `analyze_audio` to measure loudness.

### 0.2 Confidence levels (every rule and parameter carries one)
| Label | Meaning |
|---|---|
| Measured | A number read from the sample with a tool (detection, audio analysis, frame-by-frame difference) |
| Eyeballed | Position, size, or angle measured by eye from sample frames |
| Inferred | No direct evidence; derived from other data |
| Provisional | A value we chose ourselves |
| Unverified | Not tried |

## 1. Footage preflight gate

### 1.1 What you need to prepare
| Item | Requirement | Source |
|---|---|---|
| Photos | **>= 12 different ones** (the sample has about 46, each appearing once); portrait and landscape both fine, shown whole without cropping | About 46 photos in the sample is inferred (9.4 s / 0.2 s) |
| Background video | 1 clip >= final duration, **with horizontal camera motion itself** (car window, walking, panning) | The sample is like this (Eyeballed); a static shot has not been tried (Unverified) |
| Music (optional) | One track you have licensed yourself; if none, skip it and use a fixed 0.2 s | The sample has music but which track is unknown |

### 1.2 Judgment
| Situation | Conclusion |
|---|---|
| Photos >= 12, background in motion | In scope, continue |
| Photos < 12 | **Downgrade**: photos will repeat, weakening the core of the style (every card different). Tell the user in the first reply. The verification project is like this (6 photos looped 46 times) |
| Background is a still frame or a single image | **Out of scope / Unverified**: the sample's "sweeping feel" comes from background motion; a static background has not been tried |
| Vertical 9:16 wanted | **Unverified**: positions and font sizes were all measured for 16:9 |

### 1.3 Fixed format for the first reply
```
Footage preflight: N photos (N distinct) / background X s, horizontal motion yes or no / music: yes (BPM≈?) or none
Conclusion: in scope | downgrade (reason) | out of scope (reason)
Card interval: fixed 0.2 s or computed from music BPM (see section 4), expected card count = ...
Needs your decision: ...
```

## 2. Scope
- Does: **photo / image-set pile display**, any total duration (sample 9.47 s), 16:9.
- Does not do: videos with spoken narration, albums that need each photo enlarged one by one, vertical format (Unverified).
- Do not place any third-party brand marks (the sample has no watermark, corner badge, or end card; Measured: none in the first/middle/last frames).

## 3. Rules

### 3.1 General rules G
| ID | Rule | Evidence | Level |
|---|---|---|---|
| PP-G1 | Canvas 16:9; sample 1280×720. Exporting at the 720 short-side tier gives 1280×720 | `inspect_media`; exported verification project 1280×720, 30fps | Measured |
| PP-G2 | **One background shot for the whole video, no shot cuts** | `detect_scenes` threshold 0.1: hits only at 0.033 s and 9.433 s (first and last frames) | Measured |
| PP-G3 | No transitions, no white flashes, no zoom impacts in the whole video | 12 evenly spaced frames checked + frame-by-frame difference over the first 3.3 s (appendix A); only changes caused by photos landing were seen | Eyeballed |
| PP-G4 | Sample is 30fps, export also uses 30fps. (The v1.0 draft wrongly stated "sample is actually 20fps"; the cause was that when requesting frame times I rounded 1/30 s, and some requests fell just after the start of a frame and were skipped to the next frame; corrected. **When extracting frame by frame with `extract_frame`, write the requested time as `i/30 + 0.002`**) | `inspect_media` 30fps; 100 frames extracted at `i/30+0.002`, timestamps increase frame by frame | Measured |
| PP-G5 | Final duration = photo count × card interval (+ end hold); no upper limit, but every card must be a different photo | Sample 9.47 s | Inferred |

### 3.2 Background rules B
| ID | Rule | Evidence | Level |
|---|---|---|---|
| PP-B1 | The background is **one continuous shot with a strong sweeping feel**, scenery stretched into horizontal streaks, ground railings relatively sharp | Three full-frame frames | Eyeballed |
| PP-B2 | VN method: background video on the main track, `set_clip_appearance` with `blur: {type: horizontal, strength: 40}`; strength 40 is **provisional**, adjust per footage | Verification project preview is close to the sample | Provisional (Tested) |
| PP-B3 | The background's own audio is **muted** (`set_clip_audio muted`); the final video has only one music track | The sample has only one mixed track | Inferred |
| PP-B4 | No color grading, no filters | No grading visible in the sample | Eyeballed |

### 3.3 Photo card rules C
| ID | Rule | Evidence | Level |
|---|---|---|---|
| PP-C1 | **Every card is a different photo**, shown whole at its original aspect ratio (mix of portrait and landscape) | Frames at 4.6 s / 9.3 s contain both landscape and portrait, with no cropping traces | Eyeballed |
| PP-C2 | Fit-box (the photo is shown "fitted" inside this box): `x 0.315, y 0.24, width 0.37, height 0.50`, center (0.5, 0.49) | Landscape card about 475×350 px = 0.37W × 0.49H; the verification project uses this box, pile extent close to the sample | Eyeballed (Tested) |
| PP-C3 | Each card is randomly rotated, absolute value 4°–22°, positive and negative mostly alternating | Angle distribution at the pile edges; the exact angle of a single card cannot be recovered | Eyeballed (Tested) |
| PP-C4 | New card goes on top; **hard cut** (no fade-in/zoom visible at 0.1 s resolution); no border, no shadow | Frame by frame | Eyeballed |
| PP-C5 | **Interval 0.2 s, no exceptions**: new cards land at about 0.03, 0.23, 0.43, 0.63 ... every 0.2 s, i.e. `0.033 + 0.2k` (1 frame off from 0). (The draft wrongly stated "0.3 s between card 2 and 3"; that was an artifact of 0.1 s coarse sampling; corrected) | 30fps frame-by-frame difference: 16 peaks detected in the first 3.3 s, all adjacent intervals = 0.2 s (appendix A.3) | Measured (1/30 s resolution, first 3.3 s; after that inferred from the grid) |
| PP-C6 | Cards **do not leave** (overlays last to the end). The upper layer covers the lower one, so "stays" and "disappears after about 8 cards" look identical; this is therefore an implementation choice | Cannot be distinguished | Inferred |
| PP-C7 | The pile center barely moves; whole pile extent about x 0.28–0.71, y 0.10–0.90 (including rotation) | Full-frame frames | Eyeballed |

### 3.4 Text rules T
| ID | Rule | Evidence | Level |
|---|---|---|---|
| PP-T1 | 6 text blocks: `i take ★` (top left), `a lot` (top right), `of` (bottom left), `pictures ★` (bottom right), `(`, `)` (middle, left and right) | Full-frame frames | Eyeballed |
| PP-T2 | Position (center point, as a fraction of the canvas): see `text.items` in `style-params.json`; e.g. `i take ★` x0.324 y0.133, `pictures ★` x0.738 y0.84 | Sample pixels -> divided by 1280/720 | Eyeballed (Tested, text widths match, see B.3) |
| PP-T3 | White; the four words use bold geometric sans-serif (we use `Poppins-SemiBold`, VN font size **11**); brackets use `Poppins-Light`, font size **47** | Full-frame frames; verification project preview width and position match | Provisional (Tested) |
| PP-T4 | Text **sits on top of the photo pile**, static for the whole video, no animation | Verification project preview: text above the photos; sample position identical in every frame | Eyeballed (Tested) |
| PP-T5 | `★` displays correctly in `Poppins-SemiBold` | `preview_frames` | Measured |
| PP-T6 | Changing the copy is fine; keep the "top-left / top-right / bottom-left / bottom-right + middle brackets" 2×2 structure; **the per-slot character limit was not tested** | — | Unverified |

### 3.6 Design tokens (mirrors `tokens/tokens.json`)
| Token | Value | Source |
|---|---|---|
| Text colour | `#FFFFFF` (all corner text and brackets) | Eyeballed |
| Label font | `Poppins-SemiBold`, VN size 11 | Provisional (PP-T3) |
| Bracket font | `Poppins-Light`, VN size 47 | Provisional (PP-T3) |
| Aspect | 16:9 | Measured |

Sizes and positions are in `style-params.json`. The pack has no other colours: the cards are the user's own photos.

### 3.5 Audio rules A
| ID | Rule | Evidence | Level |
|---|---|---|---|
| PP-A1 | One music track fills the whole video, **no silent segments, no vocal requirement** | `analyze_audio`: silence empty; energy fluctuates between 0.2 and 1.0 throughout | Measured |
| PP-A2 | Sample loudness **-14.2 LUFS**, loudness range 0.8 LU, true peak -1.2 dBTP | `analyze_audio` whole clip | Measured |
| PP-A3 | No fade-out (the last 0.1 s still has 54% of maximum energy) | Energy curve | Inferred |
| PP-A4 | Via MCP the volume cap is 1.0. If the music file itself is quiet (the mp3 in the verification project exported at -20.3 LUFS) it **cannot reach -14**; the user must raise the volume manually in VN | Export measurement | Measured |
| PP-A5 | The music is a licensed track the user supplies (which track the sample used is unknown; this pack does not provide one) | — | — |

## 4. Whether to sync to the music beat

**Yes, sync to the beat.** Reasons:
1. The photo interval in the sample is exactly 0.2 s (measured frame by frame at 30fps; all 16 intervals are equal; range: first 3.3 s). A rhythm this regular looks like "one photo per half beat".
2. Autocorrelation of the sample's audio energy curve (0.1 s bins): the 0.2 s lag is strongest (0.0213), 0.4 s is second (0.0110), and lags of 0.5 s and above are negative -> repeat period about 0.2/0.4 s, roughly **150 BPM, one card landing per half beat** (inferred; energy only has 0.1 s resolution, so **the offset between the first card and the first beat cannot be confirmed**).

**How to calculate (rule PP-S1)**: `interval = 60 / BPM / k`, where k is whichever of 1, 2, 3, 4 puts the interval in the 0.15-0.30 s range. Put the first card on the first beat.

| BPM | k | Interval (s) |
|---|---|---|
| 150 | 2 | 0.200 |
| 136.4 (the mp3 used in the verification project) | 2 | 0.220 |
| 90 | 3 | 0.222 |
| No music | — | Fixed 0.2 |

**Implementation with VN features** (every available feature is used):
| What to do | VN feature | Status |
|---|---|---|
| Read the music's beat points and BPM | `analyze_music` (local, read-only) | Tested: returned `bpm 136.4` and a sparse `autoBeatsByIntensity` |
| Have VN detect the beats | `detect_beats` | **Not run**: this mp3 already had detection data, and `analyze_music` read it directly, so detection was never triggered. **For your own music that has never been detected**, the first detection uploads it to VN's servers, so you must ask the user first; tracks from VN's music library are not uploaded |
| Write the beat points into VN's beat panel | `set_beats` (local, does not use an undo step) | Tested: v2 wrote the 21 beat points VN detected itself; **a beat at 0.0 s is rejected** (must be >= 0.05 s) |
| Compute each card's time from the beat points | `tools/make_slot_table.js --beats "<beatsSec from analyze_music>" --subdiv 2` (inserts one half beat between every two beats; **fills in a beat automatically when VN misses one**) | Tested: v2 used it to generate 43 cards |

**End-to-end beat-sync measurement (v2 verification project, 2026-11-26)**:
1. Music `trimStart 0.95` (the first regular beat in the source file), so timeline 0.0 is a beat.
2. Beat points read by `analyze_music` (timeline seconds): `0, 0.44, 0.88, 1.35, 1.77, 2.21 … 8.38, 9.24`, BPM 136.4, interval 0.44 ± 0.03. **A beat is missing between 8.38 and 9.24** (8.82); the tool filled it in using "interval ≈ an integer multiple of the median".
3. Cards = every beat + every half beat, **43 cards** in total, about 0.22 s apart; the `atSec` returned by `add_overlay` **matches the slot table 43/43**.
4. After export, card landing times were measured frame by frame (v2: 15 cards in the first 3.3 s; v5: 15 cards in the first 3.3 s + 15 cards in 6.0-9.3 s): each card has one clear peak, **at most 0.063 s (2 frames) off the slot table, average 0.026-0.029 s**, and the second half is no worse.
5. The music's own four loudest drum hits (energy jumps, 0.1 s resolution) are at 2.8, 3.5, 6.3, 9.1 s, 0.03-0.15 s from the nearest beat point and 0.03-0.10 s from the nearest card. **No one has checked by ear**; this accuracy only supports "lands near the beat points", not "sounds locked to the beat".

## 5. VN capability comparison (use VN's own features wherever possible)
| Element in the sample | VN feature | Status |
|---|---|---|
| Background footage | Main-track video + `set_clip_appearance` horizontal blur + `set_clip_audio` mute | supported |
| Photos landing one by one, rotation, fit-box | `add_overlay` (`frame`/`fit`/`rotation`/`durationSec`), `update_overlay` | supported (46 cards) |
| New cards covering old cards | Overlay `layer`: increases 0,1,2,3… in the order added | supported |
| Four words + brackets | `add_text`, `update_text` (font, size, coordinates, color) | supported |
| Star ★ | Type `★` directly in the text; `Poppins-SemiBold` can display it | supported |
| Music | `add_audio` (local file, or VN music library `musicId`) | supported (local file); VN library `musicId`: untested |
| Beat points | `analyze_music` / `set_beats` / `detect_beats` | `analyze_music`, `set_beats`: supported; `detect_beats`: untested |
| Export and loudness | `export_project`, `analyze_audio` | supported |
| Per-card time and angle table | **VN cannot generate these in bulk**; use this pack's `tools/make_slot_table.js` | impossible in VN (the pack tool replaces it, supported) |
| Measure the sample's card interval | `extract_frame` to pull frames + `tools/measure_card_flips.js` (Node) | supported (via the pack tool) |

Status words in this table: supported (works, checked), approximate (an approximation or workaround), impossible (VN cannot do it), untested (not tried).

**Not done in VN, and not replaced with another effect**: card fade-in/scale (not seen in the sample, so not done); the background's "sweeping" feel uses only horizontal blur, **with no speed-up** (unknown whether the sample speeds up).

## 6. Build workflow (written from the verification project's method; check with `get_project` after each step)
1. `create_project`: `aspectRatio 16:9`, **with `open: true`** (see section 9).
2. `add_clips` for the background: cut to the final duration with `trimStartSec/trimEndSec`.
3. `set_clip_appearance` horizontal blur, `set_clip_audio` mute.
4. Generate the slot table:
   ```
   node tools/make_slot_table.js --duration 9.4 --interval 0.2 --t0 0 --photos <photo count> --out slots.json
   node tools/make_slot_table.js --duration 9.4 --beats "<beatsSec>" --subdiv 2 --out slots.json     (sync to the music beats)
   ```
5. `add_overlay` in batches: **add the oldest card first**, **<= 8 cards** per call, each using the `atSec`, `durationSec`, `rotation`, `frame`, `fit` from the slot table.
6. `add_text` 6 times (coordinates, font, size are in `style-params.json`), with the text track above the photos.
7. `add_audio` to add the music. **When syncing to the music beats, move this step before step 4**: use `trimStartSec` to put the first regular beat at timeline 0.0 (v2 verification project: `trimStartSec 0.95, trimEndSec 10.35`), no fade-out (PP-A3); then `analyze_music` to read the beat points -> generate the slot table -> `set_beats` to write the real beat points in (do not write the beat at 0.0).
8. `preview_frames` at 0.1 s / mid-point / last frame: compare the text positions and the pile extent with the measurements in appendix A (the sample's own frames are not included in this pack).
9. `export_project`: `resolution 720` (1280×720) or 1080, `fps 30`; after export, measure loudness with `analyze_audio` and report the number as measured.

## 7. Post-render self-check list
- [ ] Size 16:9, duration = the set value (verification project: 9.4 s, exported 9.4 s)
- [ ] Only 1 background shot (`detect_scenes` has no hits in the middle)
- [ ] Only 1 card in the first frame, then 1 more every 0.2 s (check `preview_frames` at 0.1 / 0.5 / 1.0 s)
- [ ] Every card is a **different** photo (if there are fewer photos than cards, note it in the delivery notes)
- [ ] The 6 text positions and sizes match the parameter table, and the text is above the photos
- [ ] The background's own sound is muted; there is only one music track
- [ ] Loudness reported as measured (sample -14.2 LUFS; state it if not reached)
- [ ] No third-party brand marks

## 8. Risks and decisions needed from the user
| Risk | Description | Decision |
|---|---|---|
| Not enough photos | Photos repeat, which weakens the core of the style | Add more photos, or accept repeats and state it in the delivery |
| Music too quiet | The MCP volume cap is 1.0, so -14 LUFS may not be reachable | The user raises the volume manually in VN (whether it distorts has to be judged by ear) |
| Whether to really sync to the beat | `detect_beats` must run first, and the first detection uploads the user's own music | The user agrees to the upload, or uses a track from VN's music library |
| Want portrait orientation | Not verified | Ask first; the positions must be re-measured |

## 9. Error handling
| Symptom | What to do |
|---|---|
| `editor_busy`: the VN editor has another project open | Ask the user first; once they agree, `open_project` + `replaceCurrent`; do not close it yourself |
| `create_project` was called without `open: true`, and after switching editors the project returns `project_not_found` | Rebuild with `open: true` (cause not confirmed, observed only once) |
| `add_overlay` with 28 cards in one call was rejected: `invalid_edit` "overlay would run into the next clip on its track" | Switch to batches of <= 8 cards per call (the same cards succeeded in batches; cause not confirmed) |
| `set_beats` reports a beat point too close to the start | Remove the one at 0.0 s |
| After deleting the music and re-running `add_audio`, `analyze_music` still returns the old `beatsSec` | Manual beat points are stored with the **music file**, not with the item in the project (in the v2 rebuild, the old 0.2 s grid lingered). After rebuilding a project, always overwrite with `set_beats` mode `replace` |
| VN's automatic beat detection missed a beat (v2: 8.38 -> 9.24) | Use `make_slot_table.js --beats`; it fills in any gap that is "about an integer multiple of the median interval" |
| Frames pulled one by one with `extract_frame` include duplicate frames, and the timestamp jumps 0.1 | Write the requested time as `i/30 + 0.002`; do not round `i/30` to 4 decimals (see PP-G4) |
| `preview_frames` `maxSize` exceeds 1080 | Use 1080 |

## 10. Compliance and safety
- The user must own the usage rights to the music, photos, and background video; the pack contains no third-party footage.
- The photos and backgrounds in the v1 and v2 test exports (not included in this pack) came from test footage, **for verification only, do not publish**.
- `detect_beats` uploads the user's own music, so ask first.

## 11. Limitations and unverified items
- There is only **1** sample, 9.47 seconds long; only the first 3.3 seconds were analyzed frame by frame, and the rest is inferred from the same 0.2-second grid.
- Exact card angles, each card's lifecycle, and whether there is a very subtle landing animation (only frames at 0.1-second intervals were examined) -- **Unverified**.
- Which song the sample uses, its real BPM, and the phase between the first card and the first beat -- **Unverified** (energy has only 0.1-second precision).
- Beat sync was tested on only **one** song (136.4 BPM) and 43 cards; landing times were measured in two segments (first 3.3 seconds and 6.0-9.3 seconds, 15 cards each), and the middle 3.3-6.0 seconds was not measured. Other BPMs, tracks from the VN music library, and the first-time recognition of never-before-seen music by `detect_beats` -- **Unverified**.
- Beat-sync precision was only measured as "lands near the beat point" (card vs plan <= 2 frames, drum hit vs card <= 0.10 seconds, but drum hits have only 0.1-second precision), and **has not been checked by ear**.
- Portrait orientation, a static background, text length limits, and the extreme case of 12 or more photos with mixed aspect ratios -- **Unverified**.
- **Not checked by ear**.
- Whether the background's "sweeping feel" comes from speed-up is unknown; no speed-up was applied.
- The font is not exactly the same as the sample's (the brackets are closer to the sample's thin strokes, but it is not the same font).

## Appendix A: Measured sample data
**A.1 Basic specs**: 1280×720, 9.467 seconds, 30fps, h264, with audio (Measured); `detect_scenes` at threshold 0.1: cuts only at 0.033 and 9.433 seconds (Measured).
**A.2 Audio** (whole clip, Measured): integratedLufs -14.2, rangeLu 0.8, truePeak -1.2 dBTP, silence empty, peaks empty.
**A.3 Card landing times (30fps frame by frame, first 3.3 seconds, 100 frames)**: mean brightness difference between adjacent frames in the center region x30-70%, y20-80% (`tools/measure_card_flips.js --step 1`), frame time requested as `i/30+0.002`. A new card landing = a local peak at least 2.2 times the neighboring frames' difference.
| Peak time (sec) | 0.233 | 0.433 | 0.633 | 0.833 | 1.033 | 1.233 | 1.433 | 1.633 |
|---|---|---|---|---|---|---|---|---|
| Peak / neighbor median | 46/18.5 | 39/12.5 | 52.9/11 | 43.5/12.3 | 33.4/10.2 | 47/8.9 | 43/4.4 | 57.6/4.1 |
| Peak time (sec) | 1.833 | 2.033 | 2.233 | 2.433 | 2.633 | 2.833 | 3.033 | 3.233 |
| Peak / neighbor median | 39.9/3.7 | 35.3/4.4 | 35.6/3.9 | 57.6/3.1 | 45.7/2 | 52.9/1.9 | 39.7/4 | 42.9/3.9 |
How to read it: there are 16 peaks, and the interval between adjacent peaks is **always 0.200 seconds**; adding the first card (about 0.033) gives `0.033 + 0.2k`. **Correction**: the first draft used coarse 0.1-second sampling and read 0.2 -> 0.5 seconds as a 0.3-second interval; in fact the frames at 0.2, 0.3, and 0.4 seconds all precede the 0.433-second landing, so they look like the same card. The background moves fast in the first 0.5 seconds, so the baseline difference is high (18.5 -> 4).
The same method applied to the v2 verification export: the peaks of the 15 cards are 30-60 times the background noise floor (0.5-0.9), with a maximum deviation of 0.063 seconds and a mean of 0.029 seconds from the schedule (section 4).
**A.4 Energy autocorrelation** (0.1-second bins): lag 0.2 seconds 0.0213, 0.3 seconds 0.0084, 0.4 seconds 0.0110, 0.5 seconds -0.0037.
**A.5 Reference frames**: three full-size frames of the sample (0.0 s, 4.6 s, 9.3 s, 1280×720) were used for the measurements above. They are not included in this pack because they are the sample author's footage.

## Appendix B: Verification project log (VN project "PhotoPileDump-style-test-v1")
**B.1 Footage (test footage, differs from the sample; B.1-B.5 below are Round 1, v1, fixed 0.2-second grid)**: background = test video 1 (4K aerial forest shot, cut from 9-18.4 seconds; **not a car-window shot, so the sweeping feel is weaker than the sample**); photos = 6 test photos, **looped 46 times (violates PP-C1, for verification only)**; music = a commercial mp3 track used for the test only, not included (136.4 BPM, 0.5-second fade-out; the sample has no fade-out, PP-A3, this was a deviation during verification).
**B.2 Build**: 46 overlays (layers 0-45 all succeeded), 6 text items, 1 music track, 45 beat markers. The card fit-box was first set to `0.375×0.62`; the preview showed a taller pile than the sample (0.9H vs the sample's 0.8H), so it was changed to `0.37×0.50` (all 46 `update_overlay` calls succeeded), which is the origin of PP-C2.
**B.3 Comparison with the sample (1080-wide preview vs 1280-wide sample, eyeballed)**: horizontal extent of `i take ★` sample 0.266-0.383, verification 0.266-0.381; `pictures ★` sample 0.660-0.816, verification 0.658-0.815; left bracket x sample 0.211-0.248, verification 0.211-0.246, y sample 0.40-0.625, verification 0.386-0.633.
**B.4 Export**: 1280×720, 30fps, 4600kbps, 9.4 seconds, 5.6 MB. Loudness -20.3 LUFS, true peak -4.6 dBTP (music is too quiet, PP-A4). **The exported file was not checked by ear and not compared frame by frame against the sample.**
**B.5 Not done**: see section 11.

### Round 2: rebuilt on real music beat points (v2, 2026-11-26)
**B.6 What changed**: deleted the 46 overlays and the music; re-added the music with `trimStartSec 0.95 / trimEndSec 10.35`, no fade-out (back to PP-A3); `analyze_music` read 21 beat points; `make_slot_table.js --beats ... --subdiv 2 --photos 6 --seed 2026` generated **43 cards** (including the 8.82-second missed beat that was filled in); `add_overlay` in 6 batches of 8, all succeeded (fit-box used PP-C2 directly); `set_beats` wrote the 21 real beat points, replacing the leftover old 0.2-second markers.
**B.7 Results**: the atSec values returned by `add_overlay` matched the schedule 43/43; exported to a local test file (not included in this pack; 1280×720, 30fps, 9.4 seconds); card landing times vs schedule: first 15 cards max deviation 0.063 seconds, mean 0.029 seconds; loudness **-20.9 LUFS**, true peak -4.8 dBTP, loudness range 2.4 LU (music is too quiet, same as PP-A4, did not reach the sample's -14.2).
**B.8 Lessons from this round**: (1) the sample's card interval is strictly 0.2 seconds, with no 0.3-second interval (PP-C5 updated); (2) the sample is 30fps, not 20fps (PP-G4 updated); (3) manual beat points follow the music file, so a rebuild needs `replace`; (4) VN auto beat detection misses beats, and the tool now fills them in; (5) the first 0.28 seconds of this song contain an irregular lead-in beat (0.28 -> 0.95, interval 0.67), so `trimStart` to the first regular beat is needed.
**B.9 Still unverified in this round**: checking by ear; other BPMs; VN music library tracks; first-time `detect_beats` recognition; card landing precision in the last 6 seconds (only the first 3.3 seconds were measured); looping 6 photos 43 times still violates PP-C1.

### Round 3: 12 distinct images (v3, 2026-11-26)
**B.10 Footage**: the test footage folder has only 6 real photos and the pictures folder is empty, so 6 photos plus 6 still frames pulled from the test videos (video 1 at 25 seconds and 34 seconds, video 2 at 2.5 seconds and 7.5 seconds, video 3 at 2.5 seconds, video 4 at 7.5 seconds; `extract_frame` output 1600 px jpeg, kept in a temp directory, not in the pack) make up **12 mutually distinct images**, in the order photo 1, still 1, photo 2, still 2, and so on. **The stills are not real photos**, and the stills from videos 2-4 carry a third-party AI watermark in the lower right corner, so the export is for verification only, do not publish.
**B.11 Method**: deleted the 43 overlays from v2; regenerated the same beat table (`--beats ... --subdiv 2 --seed 2026`) with `--photos 12`, so timing and rotation angles are identical to v2 and only each card's image changed; `add_overlay` in 6 batches of 8, all succeeded; `get_project` confirmed 43 overlays.
**B.12 Results**: any 12 consecutive cards use 12 distinct images (the same image reappears only after 11 other cards, so adjacent cards in the pile show no repeats); previews at 5 time points (0.1 / 2.0 / 4.6 / 7.0 / 9.3 seconds): the first frame has only 1 card, then the pile grows taller, landscape and portrait images are mixed, and the pile extent and text positions match v2. Exported `reference/test-build-export-v3-12-photos.mp4` (1280×720, 30fps, 9.4 seconds). **This version did not re-measure card landing times or loudness** (the schedule is the same as v2 and the music was untouched).
**B.13 Conclusion**: 43 cards from 12 images is workable, but PP-C1 (every card different) holds only within any 12 consecutive cards; to make every card different across the 9.4 seconds, about 43 images are needed.

### Round 4: the user's own 12 real photos (v4, 2026-11-26)
**B.14 Footage**: the user provided a folder (a local folder, path not included in this pack) with 167 files, of which 141 have image extensions, 1 is a duplicate copy that was excluded, and the remaining 25 are not image types and were not examined further. I sorted by file name and **picked 12 at even spacing** (index `round(i*(n-1)/11)`, spanning 2019-2026), so these 12 were **picked by a script, not by a person**. The photos were copied into the verification project only by VN, and **were not copied into this pack**.
**B.15 Method**: identical to v3 -- same beat table, same timing and rotation angles, only each card's image replaced with these 12 photos; `add_overlay` in 6 batches (8 per batch, the last with 3), all succeeded; previews at 5 time points (0.1 / 2.0 / 4.6 / 7.0 / 9.3 seconds) show 1 card in the first frame, then a pile that grows taller, landscape and portrait mixed, text positions unchanged.
**B.16 Re-measured results (first 3.3 seconds, 15 cards)**: card landing frames vs schedule **max deviation 0.063 seconds, mean 0.029 seconds**, exactly the same as v2 (the schedule is unchanged and rendering is deterministic); each card's peak is about 30-250 times the median of the nearby background noise floor (0.2-0.6). Loudness **-20.9 LUFS**, true peak -4.8 dBTP, loudness range 2.4 LU (music untouched, same as v2).
**B.17 Export location**: a local export file (not included in this pack) (1280×720, 30fps, 9.4 seconds). **Because it contains the user's own family photos, it is not part of this pack**; the v1-v3 test exports are not included either.
**B.18 Limitations that still apply**: 43 cards from 12 images, PP-C1 (every card different) holds only within any 12 consecutive cards; not checked by ear; only one song (136.4 BPM).

### Round 5: 43 all-distinct real photos (v5, 2026-11-26)
**B.19 Footage**: the same user folder (141 usable images), this time **43 picked at even spacing** (index `round(i*(n-1)/42)`); a script verified that the 43 file names are all different and that the 43 cards use 43 different paths. Still picked by a script, not by a person; it includes burst shots and photos exported from Meitu Xiuxiu, with no manual screening.
**B.20 Method**: deleted the 43 overlays from v4; regenerated with `make_slot_table.js --beats ... --subdiv 2 --photos 43 --seed 2026` (timing and rotation angles identical to v2-v4, each card swapped to a different photo); `add_overlay` in 6 batches (8+8+8+8+8+3), all succeeded.
**B.21 Results**: previews at 5 time points (0.1 / 2.0 / 4.6 / 7.0 / 9.3 seconds) show 1 card in the first frame, then a pile that grows taller, landscape and portrait mixed, no repeats among adjacent cards in the pile, text positions unchanged. **PP-C1 (every card is a different photo) is satisfied for the first time**.
**B.22 Re-measurement (v5 export)**: first 3.3 seconds, 15 cards: max deviation 0.063 seconds, mean 0.029 seconds, peaks 41-182 times the nearby noise-floor median; **6.0-9.3 seconds, 15 cards (not measured before): max deviation 0.053 seconds, mean 0.026 seconds, peaks 88-224 times the median**. Loudness -20.9 LUFS, true peak -4.8 dBTP, loudness range 2.4 LU (music untouched).
**B.23 Export location**: a local export file (not included in this pack) (1280×720, 30fps, 9.4 seconds). It contains the user's own family photos and is **not in this pack**.
**B.24 Still unverified**: checking by ear; other BPMs; VN music library tracks; first-time `detect_beats` recognition; landing precision in the 3.3-6.0 seconds segment; cases with more than 43 photos or a duration over 9.4 seconds.
