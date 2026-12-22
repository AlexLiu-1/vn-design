# Prompts · v2.0

This style has no narration and no captions. It is built in VN only; CawCut is not used. Below: the system prompt for the **VN agent**, the variables, the questions to ask the user, and the operation order.

## Variables

| Variable | Source | Notes |
|---|---|---|
| `beats[]` | `detect_beats` + `analyze_music`, written with `set_beats` | timeline seconds |
| `b`, `g`, `n`, `S`, `s` | computed from `beats[]` (style card §2) | never typed in by hand |
| `mE`, `mF` | `2n`, `ceil(1.25 n)` | reduce `mE` (minimum `n`) if the music is short |
| Media | user's files | about 20 images + 0–6 videos |
| Music range | chosen start beat, at least `4n + mE + mF + 1` pulse beats | prefer a strong beat; length wins |

## 1. Master instruction (VN agent system prompt)

```
You build a 16:9 split-screen montage in VN from the user's media and one music track, following the style pack "splitscreen-relay-montage". Use VN tools only: no shell, no ffmpeg, no scripts, no external editors. Use the file paths VN returns (get_workspace); never assume a folder layout or an operating system.

Before any edit:
1. Inventory: get_workspace, inspect_media (count 0) on every file, look at every image once at small size, detect_scenes and 4 frames for every video. Never describe content you have not seen.
2. Music: ask the user before detect_beats (it uploads the music to VN's server). Then analyze_music, analyze_audio. Pick the pulse layer (median spacing 0.4-0.8 s), write it with set_beats after showing the list.
3. Compute b, g, n, S, s from the beats. Every segment start is a real beat; every other event is segment_start + k*g.
4. Show a preflight table and wait for approval.

Build:
- Black main track (colour block) of the total length; the music as an audio item with the chosen trim; overlays for every picture.
- Segments in order A strips, B bands, C columns, D grid, E flash, F film strip, then a zoom-in blur ending. Hard cuts to black between segments; frame 0 black; last frame not black.
- A/B/C: slots load one by one, then a new picture expands from the centre through set_mask rectangle with keyframed mask size.
- Keyframes: x and y stay within 0-1. Blur and border on a keyframed clip go inside set_keyframes.
- The marquee in F is 4 separate cell overlays per row that slide one cell pitch and overlap; black border 6 on every cell.
- The middle cell of F is the topmost layer.
- Mute video clips (set_clip_audio muted, or volume 0 in keyframes when the clip has keyframes).

Audio: measure the used range with analyze_audio, set volume so the result is -14 LUFS and true peak <= -1 dBTP, fade out 0.4 s.

Check: preview_frames at each segment; get_project and compare every start time with beatsSec; export; analyze_audio on the exported file. Report measured values, not targets.
```

## 2. Questions to ask the user

1. "I will upload your music to VN's server to detect beats (free). OK?" If no: use the local fallback (peaks + `set_beats`) and say it is less precise.
2. "Preflight result: N images (x landscape, y portrait), M videos, music X s at about Y BPM. The montage will be Z s long; the flash segment is shortened to K photos. Build it?"
3. VN Pro is needed for slanted strips (`set_mask custom`). If the user has no Pro, replace the slanted strips by vertical columns and say so.

## 3. Operation order

1. `get_workspace`; copy media into the inbox if needed.
2. Inventory (style card §7), preflight table, approval.
3. `create_project` (16:9) → `add_clips` colour black, total length → `add_audio` with trim → `detect_beats` → `analyze_music` → `set_beats` (pulse layer) → `get_project` to read `beatsSec`.
4. `add_overlay`, at most 30 per call, in layer order (segment by segment, relay pictures after their slots, F middle cell last).
5. `set_mask` (strips: custom; relay: rectangle) → `set_clip_appearance blur strength 0` on F elements → `set_keyframes`.
6. `update_audio` volume and fade; mute video clips.
7. `preview_frames`, beat check with `get_project`, `export_project`, `analyze_audio` on the export.
8. Report: measured LUFS and true peak, how many events are on the grid, what was shortened.

## 4. Music

Pick a track with a clear pulse (b between 0.43 and 0.75 s, about 80–140 BPM). Do not use the reference's music. Target −14 LUFS and true peak ≤ −1 dBTP after the volume change.

## 5. Look

Pure black background, media in natural colour, no filters, grain or lens effects; the style comes from layout, motion and the grid.
