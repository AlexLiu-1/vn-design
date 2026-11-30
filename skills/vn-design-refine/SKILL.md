---
name: vn-design-refine
description: Change a VN project that vn-design built or the user already has open - swap the photo, adjust a cell, re-check and re-export - without overwriting the user's own edits. Use vn-design-produce to build a new video from a pack.
vn:
  kinds: [video-style]
  tools: [get_project, get_items, get_project_changes, replace_media, update_overlay, update_text, set_animation, import_srt, set_caption_style, set_transition, set_clip_zoom, set_clip_speed, set_clip_fx, set_background, update_audio, set_clip_audio, add_sticker, split_item, move_clip, remove_items, duplicate_items, trim_clip, set_clip_appearance, set_mask, set_cover, add_mosaic, add_magnifier, freeze_frame, reverse_clip, move_to_track, set_locked, set_crop, set_aspect_ratio, set_beats, set_audio_denoise, set_clip_extract_audio, set_video_quality, set_cutout_video, preview_frames, export_project, inspect_media, get_job, get_workspace, search_resources]
  may_spend_credits: false
  may_upload_media: false
  needs: [node]
---

# Refine an existing project

Read `../vn-design/references/vn-constraints.md` first. Sequences from
`vn-design build` are run exactly as in vn-design-produce (placeholders,
`revision` flags, `saveAs`, jobs, checkpoints).

## Before any change

1. Find the work folder of the run (facts.json, inputs.json). Without one, read the
   project in layers (`get_project`, then `get_items` for what you will change),
   write the facts you need, and take `facts.revision` from `get_project`.
2. Call `get_project_changes` with `sinceRevision` = `facts.revision` and tell the
   user what changed since. Never undo or overwrite their edits.
3. Take `toRevision` from step 2's result as the new `facts.revision`, and after
   every editing call store the returned revision in `facts.revision`.

## Swap the main photo

1. Update `main_image` in inputs.json. `inspect_media` the new photo (its
   `rotation` must be 0) and set `facts.image` to its path, width and height.
2. `vn-design build <pack> --stage replace --inputs inputs.json --facts facts.json --out sequence.replace.json`
3. Run it: each `replace_media` is followed by an `update_overlay` that sets the
   crop for the new photo. VN replaces each cell separately; say so if the user
   asks why there are many steps.
4. Preview (maxSize 480) and stop for the user.

## Small edits

Use VN's tools directly, one change per call, with `expectedRevision` on tools
that accept it. Keep everything parametric (no burned-in text). Preview after each
visual change.

| The user wants | Tool |
|---|---|
| a different title text, size or place | `update_text` |
| new captions from a file | `import_srt` (`replaceExisting: true` only after they agree) |
| a different caption style | `set_caption_style` (replaces the style and size of every caption) |
| a different transition, zoom, speed or effect | `set_transition` (never an `ai:` style: it spends credits, so ask for vn-design-produce's credit rules first), `set_clip_zoom`, `set_clip_speed`, `set_clip_fx` |
| another background behind clips that do not fill the canvas | `set_background` |
| louder, quieter, faded or trimmed music | `update_audio` |
| a video clip's own sound changed or muted | `set_clip_audio` |
| a sticker, shape or frame added | `add_sticker` (id from `search_resources`) |
| a clip shorter or longer | `trim_clip` |
| a clip cut in two | `split_item` (read `newItemIds`: the original id is gone) |
| clips in another order | `move_clip` (read the project after: transitions may have moved) |
| a clip or item copied | `duplicate_items` |
| something deleted | `remove_items` (only what they asked for; it cannot be undone from here once they edit on) |
| a title or caption reworded or restyled | `update_text` |
| a clip's opacity, rotation, flip, border, filter, colour adjustment (sliders and HSL) or blur | `set_clip_appearance` (a clip with keyframes refuses most of it: `keyframed`) |
| an overlay's blend mode or chroma key, or a colour block's colour | `set_clip_appearance` (`blendMode` and `chromaKey` are for overlays only; `color` for colour blocks only) |
| a clip cut to a shape | `set_mask` (the `custom` outline needs VN Pro: check `get_workspace` first) |
| a different cover | `set_cover` |
| something hidden or enlarged | `add_mosaic`, `add_magnifier` (their look: `update_overlay` with `mosaic` / `magnifier`, on its own) |
| an overlay moved, placed in a rectangle, cropped, lifted to another layer or an svg recoloured | `update_overlay` (`atSec`, `frame` with `fit`, `crop`, `layer`, `svgColors`; a frame is refused on an overlay with keyframes) |
| a text revealed word by word or typed out | `set_animation` with `textAnimation` (not with `in` / `out` / `combo`; main-track clips take no animation); the current word's colour is `activeWordColor` of `update_text`, set after the animation |
| a still frame held in a clip | `freeze_frame` (the clip's id is gone: read `get_items` again) |
| a clip played backwards | `reverse_clip` (it mutes the clip; the revision can change once more after it, so read it again) |
| a clip moved to the overlay lanes or back | `move_to_track` (to overlay drops its transition; the clip may get a new id: read `newItemId`) |
| items locked so they are not moved by accident | `set_locked` (unlock only what they asked) |
| only a part of a main-track clip's picture shown | `set_crop` (leave `crop` out to show it all again); an overlay's crop goes through `update_overlay` with `frame` and `crop` |
| another picture shape for the project | `set_aspect_ratio` (it clears main-track crops: crop again) |
| music beats marked by hand | `set_beats` (no `expectedRevision`; not an undo step) |
| background noise removed from sound | `set_audio_denoise` (a job: follow it with `get_job`) |
| a video's sound split into its own item | `set_clip_extract_audio` |
| smoother or steadier video | `set_video_quality` (a job: follow it with `get_job`) |
| a video's background removed | `set_cutout_video` (local and free; a job: follow it with `get_job`) |

Read the tool's own description for its limits (for example a transition cannot be
longer than its clips). Use free options; for anything that costs credits, follow
the credit rules in the constraints reference (price first, then the user's yes).

## Re-export

`vn-design build <pack> --stage export ...`, run it (the first step is the
pre-export checkpoint), then `verify-export` and `metrics add` as in
vn-design-produce.
