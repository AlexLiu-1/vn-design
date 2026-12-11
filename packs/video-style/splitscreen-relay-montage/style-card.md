# Style Card · splitscreen-relay-montage · v2.0

Tags: **[measured]** measured · **[seen]** seen · **[inferred]** inferred · **[tested]** built and checked in VN 1.7.0 · **[untested]** designed, not yet built · **[?]** unconfirmed

Source: a 13.2 s dynamic split-screen transition template (black background, media slots). The reference itself is not shipped. This card holds original analysis and rules only.

## 0. When to use

Beat-synced photo/video montages of 12–20 s: travel recaps, event highlights, "best of" reels, channel intros. 16:9. Needs about 20 images and 0–6 short videos, plus one track with a clear pulse (roughly 80–140 BPM).
Bad fits: talking-head, captions-led edits, a single long shot.

## 1. Core style (keep) and tunable parameters

**Core**
1. Black background plus media slots, with thin black gaps (0.6%–1% of frame width).
2. The video is built from **segments**; segments hard-cut to black, no dissolves. Order: slanted strips → horizontal bands → vertical columns → six-cell grid → full-screen photo flash → three-row film strip with marquee → zoom-in blur ending.
3. Slots **load one by one** with an entrance animation; they do not all appear at once.
4. **Relay**: in segments A, B, C, once loading finishes a new picture expands from the screen centre through a mask and fills the frame, closing the segment.
5. The flash segment is **many photos, one hard cut each**, not one long shot with a heartbeat pulse.
6. First frame black, last frame NOT black (zoom-in plus blur fade).
7. **Every cut and every appearance lands on the music grid** (see §2). The grid comes from VN's own beat tools, not from a guess.

**Tunable**: tempo, beats per segment, slant, gap width, media, number of photos, segment order.

## 1.1 Design tokens (mirrors `tokens/tokens.json`)

| Token | Use | Value | Source |
|---|---|---|---|
| `background` | frame background | `#000000` | [seen] |
| `gap` | gap between slots | `#000000` | [seen] |
| `marquee_border` | border of every marquee cell (width 6) | `#000000` | [seen] |

Aspect 16:9 [measured]. This style has no captions, so there are no fonts. Geometry (gap ratio 0.006 to 0.01, cell width 0.33, marquee pitch 0.335, film rows) is in `reusable/recipe.json` under `geometry`.

## 2. Music grid (all timing derives from this) [tested]

Do not hard-code seconds. Read the beats with VN tools, then compute:

| Symbol | Meaning | How |
|---|---|---|
| `beats[]` | pulse beats on the timeline | `analyze_music` after `detect_beats` (see §3), written back with `set_beats`; read `beatsSec` from `get_project` |
| `b` | pulse period | median spacing of `beats[]` |
| `g` | grid step | `b / 4` (a sixteenth) |
| `n` | beats per segment | `round(1.85 / b)`, clamped to 2–4 |
| `S` | segment length | `n · b` (about 1.85 s) |
| `s` | stagger between slots | `max(g, round(0.25 / g) · g)` |

Rules:
- Every segment start is **a beat from `beats[]`** (use the real beat time, not `k · b`).
- Every other event time is `segment_start + k · g` for an integer `k`. Never use an off-grid offset such as "+0.1 s".
- The first slot appears at `+g`, so frame 0 stays black.

Examples (computed): 99.5 BPM → b = 0.603 s, n = 3, S = 1.81 s, g = 0.151 s, s = 0.30 s. 130 BPM → b = 0.462 s, n = 4, S = 1.85 s, g = 0.115 s, s = 0.23 s.

**Pulse layer.** `analyze_music` returns `autoBeatsByIntensity` (five layers, strongest first) and a `bpm` that describes the densest layer, which can be double the musical tempo (observed: bpm 193.5 for a track whose pulse is about 99.5 BPM). Pick the layer whose median spacing is 0.4–0.8 s and drop beats closer than `0.8 · b` to the previous one.

## 3. Timeline in beats [tested]

Total length = `4n + mE + mF` beats, and the music needs `4n + mE + mF + 1` pulse beats after the start beat. Defaults: `mE = 2n`, `mF = ceil(1.25 n)` (n = 3 gives 22 beats ≈ 13.3 s; n = 4 gives 29 beats). If the music is too short, reduce `mE` to a minimum of `n`; never shorten the other segments.

**Start beat.** Prefer a strong beat (the two strongest layers), but length wins: take the earliest pulse beat that leaves enough beats. In the build below the strong beats left only 18 pulse beats, so the start was a weak beat just before the first loud hit.

| Seg | Starts at | Picture and motion |
|---|---|---|
| A strips | beat 0 | 4 slanted strips (see §5) enter at `+g, +g+s, +g+2s, +g+3s` with a jelly pop. At beat `n−1` a new picture expands from the centre vertically for one beat (`b`) and fills the frame |
| B bands | beat `n` | 4 horizontal bands, same stagger; the **first band bounces down**. At beat `n−1` of the segment a new picture expands from the centre **horizontally** for one beat |
| C columns | beat `2n` | 4 vertical columns, same stagger. At beat `n−1` a new picture expands **vertically** from the centre |
| D grid | beat `3n` | 2 × 3 cells appearing at `+g, +3g, +5g, +7g, +8g, +9g` (first four at `2g` steps, last two at `g`, so the last cell stays visible about 3 g); the **first cell bounces down**. No relay |
| E flash | beat `4n` | One full-screen photo per `b/2` (`2g`), hard cut. `mE · 2` photos. The last photo becomes the middle cell of F |
| F strip | beat `4n + mE` | See §4 |

## 4. Segment F: three-row film strip [tested, marquee mechanism new in v2]

Rows: top (y 0–0.2), middle (y 0.208–0.786, three cells of width 0.3 / 0.39 / 0.3), bottom (y 0.794–1).

- **Load = zoom out.** The last flash photo of E is the **middle cell** of the middle row. It starts one half-beat before F, at scale 2.6, and shrinks to 1 in 0.35 s (ease-out). Everything else starts at scale 1.5 and shrinks to 1 in 0.3 s. The start is larger than the end state, so no black edges show.
- **Layering.** The middle cell is added last (top layer), otherwise side cells cover it while it shrinks in.
- **Marquee, VN-native (no pre-stitched image).** Each of the top and bottom rows is **4 separate cell overlays**, each 0.33 of the frame wide, moved with `set_keyframes` `x` only. VN keyframe `x` must stay in 0–1, so the row slides by **one cell pitch (0.335)** over the whole segment and the outer cells **slide under or out from under their neighbour**:
  - Top row moves right → left. Cell centres at start: c0 0.165, c1 0.5, c2 0.835, c3 1.0. At the end: c0 0, c1 0.165, c2 0.5, c3 0.835.
  - Bottom row is the mirror: centres `1 − x`, moves left → right.
  - Layer order inside a row (add order, last on top): c3, c0, c1, c2. c3 starts hidden under c2 and emerges; c0 is covered by c1 at the left edge.
  - Give every cell a **black border, width 6**, set through the `border` field of `set_keyframes` (a clip that already has keyframes refuses `set_clip_appearance` border). The border keeps the black gap visible while cells overlap.
- **Exit = zoom in + blur fade.** From `F_end − 5g` every element goes scale 1 → 2 at `F_end − 2g` (blur 40) → 2.6 at `F_end − 0.04 s` (blur 100). Opacity stays 1. The last frame is a fully blurred colour field, no black.
- Blur on a keyframed clip: set `set_clip_appearance blur gaussian strength 0` **before** adding keyframes, then put `blur.strength` in the keyframes.

## 5. Slanted strips (segment A) [tested]

Four strips; inner boundaries lean "/" with top x = `0.25 i + 0.05` and bottom x = `0.25 i − 0.05`; the leftmost left edge is vertical at x = 0 and the rightmost right edge vertical at x = 1; 0.006 black gap between strips.
Per strip: overlay `frame` = bounding rectangle of the parallelogram, then `set_mask custom` (Pro) with the four corners as 0–1 coordinates inside that overlay.

## 6. Motion parameters [tested]

- **Jelly pop** (strips): scale 0.2 → 1.12 → 0.94 → 1.03 → 1 at `t, +0.12, +0.22, +0.31, +0.40 s`; ease-out, then ease.
- **Bounce down** (first band, first cell): `y` keyframes `0 → target+0.03 → target−0.015 → target+0.005 → target` over 0.45 s. VN `y` stays in 0–1, so start at 0.
- **Centre expand**: full-screen overlay + `set_mask rectangle` (centre 0.5, 0.5); vertical: height 0.02 → 1.02, width 1; horizontal: width 0.02 → 1.02, height 1; ease-out over one beat.

## 7. Asset preflight (before any edit) [tested]

Use VN tools only. Do not guess content you have not seen.
1. `get_workspace` for the inbox path. Copy files there if VN reports `file_not_accessible`.
2. `inspect_media` (count 0) on every file: type, size, duration, audio track. Orientation: ratio ≥ 1.2 landscape, ≤ 0.83 portrait, otherwise square. Flag duplicates and unreadable files.
3. Look at every image once (`inspect_media`, `maxSize` 240). For each video: `detect_scenes` (threshold 0.3) and 4 frames from `inspect_media`; choose an in-point on a sharp, well-framed moment.
4. Music: ask the user, then `detect_beats`; `analyze_music` for `bpm`, the beat layers and loudness; `analyze_audio` for LUFS, true peak, peaks and silences.
5. Slot assignment: portrait or square → columns (C), strip cells (A), F side cells; landscape → bands (B), grid (D), flash (E), F rows, relay pictures; videos → A strips and D cells. Keep one photo out of two neighbouring segments where possible.
6. Show the user a preflight table (counts, orientation, chosen BPM/layer, music range, total length, what will be shortened) and wait for approval before creating the project.

## 8. Audio [tested]

- One BGM, no voice. Target **−14 LUFS** integrated and **true peak ≤ −1 dBTP**.
- Measure the **used range**, not the whole file: `analyze_audio` with `path`, `startSec`, `endSec` (source seconds). A test track measured −8.9 LUFS as a whole but −8.2 LUFS in the used part; a gain computed from the whole file missed the target by 0.7 LU.
- `gain_dB = −14 − measured_LUFS`; also require `true_peak + gain_dB ≤ −1`, otherwise use the smaller gain. `volume = 10^(gain_dB / 20)`; set it with `update_audio` (or `add_audio volume`). Do not boost more than +3 dB.
- Fade out the last 0.4 s (`fadeOutSec`).
- Verify after export: `export_project`, then `analyze_audio` on the exported file. Accept if the LUFS is within ±1 of the target and the true peak ≤ −1 dBTP.

## 9. VN feature map (all native; no external tools)

| Need | VN tool |
|---|---|
| Slots, relay pictures | `add_overlay` with `frame`, `atSec`, `durationSec` |
| Slanted strips | `set_mask custom` (Pro) |
| Centre expand | `set_mask rectangle` + `set_keyframes` `mask` |
| Pop, bounce, marquee, zoom | `set_keyframes` (`scale`, `x`, `y`, `border`, `blur`) |
| Blur | `set_clip_appearance blur`, then keyframes |
| Beats, loudness | `detect_beats`, `analyze_music`, `analyze_audio`, `set_beats` |
| Music level | `update_audio` / `add_audio` `volume`, `fadeOutSec` |
| Mute clip sound | `set_clip_audio muted` **before** adding keyframes (refused afterwards: then put `volume 0` in the keyframes) |
| Check | `preview_frames`, `get_project`, `export_project` |

## 9b. Verified build (VN 1.7.0, 2026-11-26) [tested]

One end-to-end build with the v2 rules (35 images, 3 videos, a 22 s track):
- Beats: `detect_beats` returned 51 beats; the pulse layer (b ≈ 0.605 s, n = 3, g = 0.151 s) was written with `set_beats` (23 beats); start beat 8.08 s of the track; total 13.31 s.
- Events: every segment start equals a beat; all other events are `k · g` from their segment start; 12 flash photos, one per half beat.
- Export checked with VN tools: 1920×1080, 30 fps; scene detection put all 4 segment cuts and all 12 flash cuts within 1 frame of the planned beat or half-beat; audio −14.0 LUFS, true peak −3.5 dBTP (volume 0.513, measured on the used range).

## 10. Acceptance checklist (mirrors `checklist.json`, items C1 to C9 in this order)

- [ ] Frame 0 black; last frame not black
- [ ] Every segment start equals a beat in `beatsSec` (error ≤ 1 frame)
- [ ] Every sub-beat event is `segment_start + k·g` (error ≤ 1 frame)
- [ ] A: strips flush to the left edge, even gaps, jelly pop; B/C: relay after loading
- [ ] First band of B and first cell of D bounce down
- [ ] E: one photo per half beat, no repeats inside E
- [ ] F: top row right → left, bottom left → right, black gaps stay visible while sliding; middle cell on the top layer and shrinking from full screen; zoom-blur ending
- [ ] Exported audio within −14 ± 1 LUFS, true peak ≤ −1 dBTP
- [ ] Source video clips muted

## 11. Do not copy

No picture, music or text from the reference. The pack ships only original analysis, parameters and a preview made from the pack author's own media.

## 12. Known gaps

1. The reference uses one large letter-shaped mask in A; the pack uses 4 slanted strips.
2. The marquee moves one cell pitch (0.335), not the reference's 0.68, because VN keyframe `x` is limited to 0–1.
3. Jelly pop is uniform scaling (VN has no `scaleX` / `scaleY` keyframes).
4. Local-only beat fallback (no upload): beats from `analyze_audio` peaks plus `set_beats` [untested].
5. Tested once, with one track (about 99.5 BPM) and one media set. Other tempos (n = 4 at 130 BPM) are computed but not yet built.

## 13. Cost and privacy

- VN Pro: `set_mask custom` for the slanted strips in segment A. Free fallback: replace the slanted strips by vertical columns and say so.
- Credits: none.
- Uploads: `detect_beats` uploads the music file to VN's server; the agent asks first, and a local fallback exists (section 12, item 4).
- These match the `vn` block of `manifest.json`.
