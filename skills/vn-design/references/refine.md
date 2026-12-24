# Refine an existing project

Read `vn-constraints.md` and `vn-native.md` (in this folder) first. Sequences from
`vn-design build` are run exactly as in `produce.md` (placeholders,
`revision` flags, `saveAs`, jobs, checkpoints).

## Before any change

1. Find the work folder of the run (facts.json, inputs.json). Without one, read the
   project in layers (`get_project`, then `get_items` for what you will change),
   write the facts you need, and take `facts.revision` from `get_project`.
2. Call `get_project_changes` with `sinceRevision` = `facts.revision` and tell the
   user what changed since. Never undo or overwrite their edits. A result that says
   `truncated` has cut lists: read the project again instead.
3. Take `toRevision` from step 2's result as the new `facts.revision`, and after
   every editing call store the returned revision in `facts.revision`.

## Swap the main photo

1. Update `main_image` in inputs.json. `inspect_media` the new photo (its
   `rotation` must be 0) and set `facts.image` to its path, width and height.
2. `vn-design build <pack> --stage replace --inputs inputs.json --facts facts.json --out sequence.replace.json`
3. Run it: each `replace_media` is followed by an `update_overlay` that sets the
   crop for the new photo: `replace_media` clears the crop and a voice change on the
   item (`clearedSettings` lists them; say so when there was a voice change). VN
   replaces each cell separately; say so if the user asks why there are many steps.
4. Preview (maxSize 480) and stop for the user.

## New colours for the whole project

When the user wants the project in other colours (a brand palette, one of a pack's themes), do not recolour items one
by one. Write the project as a dump with each item's `itemId` (`formats/pack-files.md`), then
`vn-design recolor <dump> --project <projectId> --map <map.json>` (`{ "#F24D1F": "#2F6BFF" }`), or
`--pack <pack> --theme <id>` for a pack's theme, or `--pack <pack> --palette <id>` for a preset palette (`palette list`; the pack needs `tokens/theme-map.json`). It gives the calls in order: `update_text` for texts,
`set_clip_appearance` `color` for colour blocks and colour clips, `update_overlay` `svgColors` for SVG overlays and
stickers; a text with keyframes gets the colours at every keyframe (`set_keyframes`), and a colour block with keyframes
takes one `set_clip_appearance` `color` call (VN keeps its keyframes). Show the user what it changes, run the calls, then `get_project_changes`. What it lists as
skipped (an item without an id, a library sticker whose own colours VN does not list) say to the user.

## Small edits

Use VN's tools directly, one change per call, with `expectedRevision` on tools
that accept it. Keep everything parametric (no burned-in text). Preview after each
visual change.

| The user wants | Tool |
|---|---|
| a different title text, size or place | `update_text` |
| new captions from a file | `import_srt` (`replaceExisting: true` only after they agree) |
| a different caption style | `set_caption_style` (replaces the style and size of every caption) |
| a different transition, zoom, speed or effect | `set_transition` (never an `ai:` style: it spends credits, so ask for the credit rules in `produce.md` first), `set_clip_zoom`, `set_clip_speed`, `set_clip_fx` |
| another background behind clips that do not fill the canvas | `set_background` |
| louder, quieter, faded or trimmed music | `update_audio` |
| a video clip's own sound changed or muted | `set_clip_audio` |
| a new title or free text | `add_text` (`type` `title`, `subtitle` or `caption`; `caption` only picks the font: captions are never `add_text`, use `import_srt` or `generate_captions_in_project`) |
| music or a sound effect added | `add_audio` (`kind` `music` or `sound-effect`; `musicId` / `soundEffectId` from `search_resources`, or the user's own `path`) |
| more clips on the main track | `add_clips` (`insertAt` puts them before a position: later clips move back, so read the project after) |
| a picture or video above the main track | `add_overlay` (it must start inside the main track; give `frame` and `crop` in the same call) |
| a value that changes over time (move, fade, grow) | `set_keyframes` (`keyframes` to add, `remove` to delete the ones at given times, `replace` true to start over) |
| a sticker, shape or frame added | `add_sticker` (id from `search_resources`) |
| a clip shorter or longer | `trim_clip` |
| a clip cut in two | `split_item` (read `newItemIds`: the original id is gone) |
| clips in another order | `move_clip` (read the project after: transitions may have moved) |
| a clip or item copied | `duplicate_items` |
| something deleted | `remove_items` (only what they asked for; it cannot be undone from here once they edit on; with `trackLinkage` on, a main-track clip takes the items attached to it: check `attachedToItemId` first) |
| a title or caption reworded or restyled | `update_text` |
| a clip's opacity, rotation, flip, border, filter, colour adjustment (sliders and HSL) or blur | `set_clip_appearance` (a clip with keyframes refuses opacity, rotation, border, blur and adjust: `keyframed`; ask whether adjust is for the whole clip, then `overwriteKeyframes: true`, or for the current keyframe with `set_keyframes`) |
| an overlay's blend mode or chroma key, or a colour block's colour | `set_clip_appearance` (`blendMode` and `chromaKey` are for overlays only; `color` for colour blocks only) |
| a clip cut to a shape | `set_mask` (the `custom` outline needs VN Pro: check `get_workspace` first) |
| a different cover | `set_cover` |
| something hidden or enlarged | `add_mosaic`, `add_magnifier` (their look: `update_overlay` with `mosaic` / `magnifier`, on its own) |
| an overlay moved, placed in a rectangle, cropped, lifted to another layer or an svg recoloured | `update_overlay` (`atSec`, `frame` with `fit`, `crop`, `layer`, `svgColors`; a frame is refused on an overlay with keyframes) |
| a text revealed word by word or typed out | `set_animation` with `textAnimation` (not with `in` / `out` / `combo`; a main-track clip takes no preset animation: fade, scale or move it with `set_keyframes`, or give it a slow zoom or pan with `set_clip_zoom`); the current word's colour is `activeWordColor` of `update_text`, set after the animation |
| a still frame held in a clip | `freeze_frame` (the clip's id is gone: read `get_items` again) |
| a clip played backwards | `reverse_clip` (it mutes the clip; the revision can change once more after it, so read it again) |
| a clip moved to the overlay lanes or back | `move_to_track` (to overlay drops its transition; the clip may get a new id: read `newItemId`) |
| items locked so they are not moved by accident | `set_locked` (unlock only what they asked) |
| only a part of a video or photo clip's picture shown, on the main track or an overlay | `set_crop` (leave `crop` out to show it all again); an overlay can also be cropped with `update_overlay` `frame` and `crop` |
| another picture shape for the project | `set_aspect_ratio` (it clears main-track crops: crop again) |
| music beats marked by hand | `set_beats` (no `expectedRevision`; not an undo step) |
| background noise removed from sound | `set_audio_denoise` (follow it with `get_job` if a `jobId` comes back) |
| a video's sound split into its own item | `set_clip_extract_audio` |
| smoother or steadier video | `set_video_quality` (a job: follow it with `get_job`) |
| a video's background removed | `set_cutout_video` (local and free; a job: follow it with `get_job`) |
| the last change taken back | `undo` (`steps` 1 takes back the last one; it refuses the user's own edits, so never pass `includeUserSteps` unless they asked; nothing is left to undo once the project was closed and reopened) |
| the project's id when it is not known | `list_projects` (`query` matches part of the title) |
| a job that must stop | `cancel_job`, only when the user asks (for an AI transition it only stops the waiting: the credits are spent; for an import, a cutout or a stabilisation it also only stops the waiting, and VN finishes the work) |
| the user's own font files | `import_fonts` (absolute `.ttf` / `.otf` / `.ttc` paths or a folder; then the font's PostScript name goes in `font`) |
| a copy or a new name for the project | `duplicate_project`, `rename_project` |
| the project thrown away | `trash_project` only when the user asked (`restore_project` brings it back); never delete a project for good |

Read the tool's own description for its limits (for example a transition cannot be
longer than its clips). Use free options; for anything that costs credits, follow
the credit rules in the constraints reference (price first, then the user's yes).

## Re-export

`vn-design build <pack> --stage export ...`, run it (the first step is the
pre-export checkpoint), then `verify-export` and `metrics add` as in
`produce.md`.
