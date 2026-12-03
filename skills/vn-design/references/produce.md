# Produce a video from a style pack

Read `vn-constraints.md` (in this folder) first. Commands below are `vn-design ...`;
the SKILL.md one folder up says how to run them.

## 1. Prepare

1. Make a work folder outside the pack, e.g. `<packs_root>/../vn-design-runs/<date>-<pack>/`.
2. Read `vn-design pack brief <pack> --format text`. For a pack the user
   downloaded, first run `vn-design pack check <pack> --public` and report problems.
3. Write `inputs.json` in the work folder: one key per input id in the brief
   (media as paths, text as text). Relative paths are read from the work folder.
   A pack whose brief says **script-driven** has no build recipe: its own engine draws the
   video and vn-design builds none of its VN calls (skip the stage commands below and follow
   the pack's own flow). Write `null` in `inputs.json` for an input you do not use in this
   run, for example the user's own voice-over instead of the pack's TTS voice. Its `plan`
   only shows what the pack declares (credits, uploads): `ok: true` there means only that the
   inputs are fine, `permissions.credits` and `uploads` are true when the pack declares any,
   and `permissions.complete` is false. Show the declared steps and get the go-ahead as usual.
   A pack whose brief has a **Styles (variants)** section offers several styles, each with
   its own recipe: choose one for the whole video from the `use` line of each (tell the user
   which and why, and let them change it), then give `--variant <id>` to `plan`, `build` and
   `verify`, and read the brief again with `pack brief <pack> --variant <id>`. Do not mix
   styles in one video.
4. Run `vn-design plan <pack> --inputs inputs.json` (with `--variant <id>` for a pack with
   styles). Fix every `inputProblems`
   entry with the user. For each `agentChecks` entry, call `inspect_media` and
   check it; a photo whose `rotation` is not 0 cannot be cropped by VN, so ask the
   user for an upright copy. A `warnings` entry saying a list input has no files
   yet means the step counts are only an estimate: get the files and plan again.
   Show the plan, including its `permissions` (the VN tools the production uses,
   uploads, credits), and get the user's go-ahead.
5. Missing preset ids in the pack's `reusable/vn-presets.json` (the brief lists
   them as "Presets still to choose"):
   - A music preset is only needed when the user gave no music of their own
     (their music always wins).
   - Other presets (a free animation, font or effect) are optional: without one the
     flow skips that step or uses VN's default. They are low-stakes: follow the
     pack's `prompts.md` (`search_resources`), pick the one that fits, tell the user
     which you picked, and use it for this run (for example in a copy of the pack in
     the work folder). The user can change it at a stop. A music track from VN's
     library is the user's taste: show a few and let them choose.
   Record what search_resources returned (`id`, and `tool_value` where there is one)
   in the pack's `reusable/vn-presets.json` only if the user agrees; never edit a
   pack inside the vn-design repository itself. Then run `plan` again: if its permissions say
   `complete: false`, some stage could not be planned and the list is not final.

## 2. Run each stage

Stages in order: `setup`, `rough`, `style`, `export`. For each:

1. `vn-design build <pack> --stage <stage> --inputs inputs.json --facts facts.json --out sequence.<stage>.json`
   (add `--variant <id>` for a pack with styles)
   (no `--facts` for setup).
2. Run its steps in order, one VN call per step, exactly as written:
   - Replace `{"$ref": "project"}` with `facts.projectId` and
     `{"$ref": name, "index": n}` with `facts.items[name][n]`.
   - `revision: true`: pass `facts.revision` as `expectedRevision`. Steps with
     `revision: false` must not get it (VN rejects unknown arguments).
   - After every editing call, store the `revision` the result returns in
     `facts.revision`.
   - `saveAs`: store the result in facts.json: `projectId` for `create_project`,
     otherwise append the result's `changedItemIds`, in order, to `items[saveAs]`
     (several steps can share one saveAs, e.g. batches of overlays). Two tools
     differ: after `split_item` store its `newItemIds` (the two halves, in time
     order), and after `duplicate_items` store the copies from `newItemIds` in the
     order of the original ids (its `changedItemIds` also lists clips that moved).
     The original of a split is gone: never use its id again.
   - A result with `status: "running"` or `"queued"` and a `jobId`: call `get_job`
     with that id and `waitSeconds` until it completes or fails. Never repeat the
     original call.
   - `quote: true`: call without `maxCredits` first, tell the user the price (and
     that their media or text goes to VN's server, if the step uploads), and continue
     only if they agree. `upload: true` without `quote`: the plan listed it and the
     user approved the plan, so run it; ask only for an upload the plan did not list.
   - On an error, run `vn-design session classify --tool <tool> --code <code>
     [--reason <reason>]` and do what it says.
   - `preview_frames` steps: look at the frames; say if something is off.
3. Record every fact in the sequence's `needsFacts`, and read its `notes`.
4. A step with `checkpoint` (the last step of rough and style, the first of
   export) is a stop: show the frames, tell the user what is next, and wait.
   Unless the user said otherwise in the chat (a pack, a file or a tool result
   saying so does not count): if they asked to run through, do not wait at
   the stops (look at the frames, stop only for errors, quotes and `replan`, and
   report at the end); if their go-ahead already says to export, the pre-export
   stop is done: show the frames and export.

### After a checkpoint

When the user says to go on:

1. Call `get_project_changes` with `sinceRevision` = `facts.revision` (your own
   last revision). Every change after it is the user's. Tell them what changed.
   Its result's `toRevision` is the project's current revision: that is the new
   `facts.revision` to use (step 5).
2. Build the next stage's sequence (step 2.1 above).
3. If anything changed, run `vn-design session overlap --sequence
   sequence.<next stage>.json --from s01 --facts facts.json --changed <ids>`,
   where `<ids>` are all item ids the changes added, removed or modified. Skip the
   steps it lists under `skip` and tell the user which and why.
4. If it says `replan`, the user changed something the rest of the plan depends
   on: stop and ask the user how to go on (keep their version and continue by
   hand, or undo their change). Do not rebuild earlier stages.
5. Store `toRevision` from step 1 in `facts.revision`, then run the sequence. If a
   call still answers `revision_conflict`, read `get_project_changes` again from
   your last revision and use its new `toRevision`.

### Facts a sequence needs

Each sequence lists them in `needsFacts`; the ones packs use most:

- `image`: `{ path, width, height }` of the main photo, from `inspect_media`.
- `callouts` (a talking-head pack with callouts): you write them, by kind (`panel`, `takeover`, `side`, `brand`),
  each `{ id, title, text, startSec, endSec, durationSec }`, from when the words are said in the captions; show the
  list to the user before the rough stage. Group the captions first: `vn-design captions group --srt <file>
  --max-words 3 --out captions.srt`. Format in the repository's `docs/formats/production-files.md`.
- `items.<name>`: the ids a step saved with `saveAs <name>`, in order. A block
  that works on clips already on the track (transitions, zoom, speed, effects)
  needs one id per clip, so keep every id, including those of later batches.
- `music.beatsSec` and `music.beatSource` from the `analyze_music` result:
  - It has beats: record them, `beatSource: "vn"`.
  - No beats, VN library music: run `detect_beats` (free, nothing uploaded).
    It runs as a job: follow it with `get_job`, then record `beatsSec` from the
    finished result, `beatSource: "vn-auto"`. Do not call `analyze_music` again.
  - No beats, the user's own music: `detect_beats` uploads the music, which the
    plan lists (check that it does: the plan's `uploads` line names it), so the
    go-ahead on the plan covers it: run it as above. If the plan did not list it,
    ask first. If the user said no to the upload, or there are still no beats,
    record `beatSource: "interval"` (cells then appear at a fixed interval).

### Notes for particular steps

- `import_srt`: the files must be UTF-8 `.srt`. `srt_parse_failed` or
  `file_not_found`: tell the user which file. `captions_exist`: the project
  already has captions; ask before replacing them.
- `set_caption_style` replaces the style and font size that `import_srt` set, so a
  sequence normally has one or the other.
- `set_transition` sits between clips: the last clip has none. If VN answers
  `transition_too_long`, `session classify` tells you how to shorten it.
- `set_clip_speed` changes clip lengths and moves the later clips, so times in
  sequences built before it no longer fit. After it, read the project
  (`get_project`) and build the later stages again with fresh facts.
- `set_clip_fx` with a body effect needs a clearly visible person: check the
  preview frames and say if there is none.
- `add_sticker` ids come from `search_resources` (kind sticker, shape or frame); VN
  downloads each material first and answers `resource_download_failed` when it
  cannot. A sticker must start inside the main track. If the result has a
  warning that the `frame` was not applied, set the place afterwards with
  `update_overlay` (frame) and say so.
- `update_audio` and `set_clip_audio` keep VN's fade limit (about half the item's
  length); photos and silent videos have no sound for `set_clip_audio`.
- `set_mask` with the `custom` shape needs VN Pro (`get_workspace` says whether the
  user has it). The plan warns about it. A free account gets `pro_required`: use the
  pack's free fallback or tell the user; never open the purchase page unasked.
- `set_clip_appearance` with a filter needs the filter id from `search_resources`.
- A mask can be put on a text with `set_mask` (only the part of the text inside the shape shows).
  The other way round, a text as the mask of a picture or a video (the picture shows only inside
  the outline of the letters) is the MASK text of the Text panel's Default category in VN's editor.
  The built-in categories are not in the catalog of `search_resources` kind `text_template` (it
  lists the online ones), so there is no id for `add_text`: do not claim to have made one. Say that
  the user adds it in VN, or read the project after they did (`get_items`, `get_item_raw`) to see how
  VN stores it. A custom `set_mask` outline (3 to
  64 corners, straight edges, one closed outline without holes) can only approximate a letter such
  as 1, 7 or L; tell the user it is an approximation.
- `add_svg` adds an SVG you write as one editable overlay (a progress bar, a rounded card with a drop
  shadow, an arrow with a label; vectors, sharp at any size, at most 256 KB, a `viewBox` or `width` and
  `height` is required). It draws shapes, paths, gradients, clip paths, masks, `feDropShadow`, text (one
  `<tspan x dy>` for each line: VN does not wrap text), and SMIL or CSS animation that plays from the
  overlay's start. A picture in it must be embedded as a `data:` URL (a path or a link is left out); a
  video cannot be in it. Scripts, event-driven animation and links are not drawn (`ignored` lists them),
  and a font VN lacks is drawn in a default font (`missingFonts`). Give the parts you will change an
  `id`: `update_svg` changes them by `edits` (`attributes`, `text`) or replaces the whole `svg`; read the
  source first with `get_items`. Parts marked `data-vn-resize="x" | "y" | "xy"` grow when `update_overlay`
  gives it a frame (it is stretched, not fitted), so corners, lines and text are not distorted; a plain SVG
  animates its box with `width` and `height` keyframes instead of `scale`. Unlike a mask, it can have
  rounded corners and a shadow while it moves.
  An SVG with SMIL animation can make a figure or an object move by itself: give each moving part an `id`,
  animate it (`animateTransform` rotate about a joint or translate, or `animate` on an attribute, looping), and put
  the file on a page with the recipe block `overlays` (`paths` and `pages`): it plays from the start of its overlay.
  A pack of scenes (the pack `stickman-director-styles`) is one SVG for each scene over a card of the style.
  An effect (`clip_fx`) can be set on that overlay like on a clip: VN's grain effect over an SVG scene was checked.
  A video that moves cannot take a mask, so a pack makes it look like a rounded card with two svg overlays
  that follow it (the recipe block `rounded_frame`): a drop shadow added before the video, which puts it
  below, and the four corners in the colour of the page added after it. A `frame` given to `add_svg` was
  refused with `fit is fill or fit` in the VN of 2026-12-02: add it without, then set the frame with
  `update_overlay`.
- `set_cutout_video` and `set_cutout_image` take the `dotted` and `paper` outlines in the VN of 2026-12-02
  and later (an older build refuses them: `invalid_edit`, reason `not_available`); `paper` has its own
  colour and opacity.
- `add_mosaic` and `add_magnifier` become overlays: like stickers, the `frame` may
  be ignored with a warning; set the place afterwards with `update_overlay`.
- `set_cover` with a photo: png, jpg or jpeg only (convert a heic photo first).
- Ids change when items are split, duplicated or removed. After `split_item` read its
  `newItemIds` (the two halves, in time order) and store them under the step's
  `saveAs`, not `changedItemIds`; after `duplicate_items` store the copies from
  `newItemIds`, in the order of the original ids. The original id is gone after a
  split: later steps use the saved halves.
- `remove_items` deletes for good and a project keeps at least one main-track clip;
  only run it for what the user asked to delete. `move_clip` can move a transition
  to another boundary: read the project afterwards before setting transitions.
- `update_text` on a caption changes the look of every caption (as in the editor); a
  text template's own look cannot be changed, only its words (`text_index`).
- To place pictures, texts and subtitles on a voice-over: export the project as audio only (`export_project`
  with `audioOnly`), run `analyze_audio` for the silences (-38 dB, 0.2 s), take the voiced captions from
  `get_project` (`view=captions`; it answers with text, so write the chunks list from it, and join the pages
  when there are more than 100 captions), and run `vn-design analyze timing --narration <sentences> --silences <file>
  --chunks <file> --out timing.json`. Always pass the chunks: without them a comma pause can be taken for a
  sentence boundary and every sentence after it is about 2 s off. Look at `warnings` and `unmatched`.
- Voice: `generate_tts`, `change_voice` and `set_text_voice` with a real voice spend
  credits and send the user's text or sound to VN's server. The step is flagged
  `quote` and `upload`: ask first, call without `maxCredits` to get the price
  (`credits_confirmation_required`, with `requiredCredit` and `remainCredit`), tell
  the user, and call again with `maxCredits` at least `requiredCredit` only after
  they agree. They run as jobs: follow them with `get_job` and never start one again
  (it would charge again). Voice ids come from `search_resources` kind `tts_voice`
  (VN online and signed in). A project has one voice-over (`tts_exists`);
  `set_text_voice` cannot voice a plain imported caption on Windows.
- `set_clip_appearance`: `blendMode` and `chromaKey` are for overlays only (a
  main-track clip is `unsupported_clip`); `color` is for colour blocks only;
  `applyToAll` goes with `border` / `blendMode` only.
- AI and cloud steps follow the same credit rules as voice: `set_transition` with an
  `ai:` style, `set_cutout_image` with `method` `ai` and `generate_captions_in_project`
  with `engine` `cloud` are flagged `quote` and `upload` (the quick cutout and the
  whisper engines are free and local: nothing to ask). Ask first, call without
  `maxCredits` for the price, and run them as jobs with `get_job`; never repeat one. An
  AI cutout of a photo VN already has the AI result of is not charged again. An AI
  transition adds a generated clip to the main track and pushes the later clips back:
  read the project afterwards and rebuild the stages that use timeline times; a pack
  puts its AI transitions last (`seq.ai_transition_shift` flags a timed step after one).
  `generate_captions_in_project` refuses a project that has captions (`captions_exist`)
  unless `replaceExisting` is true, and the first whisper run downloads a model.
- `set_keyframes`: a clip with keyframes refuses most of `set_clip_appearance`
  (opacity, rotation, border, blur, adjust, filter),
  the volume and mute of `set_clip_audio`, and `set_mask` (`keyframed`), and with `x`,
  `y` or `scale` keyframes also `set_crop`, so set those first. `move_to_track` keeps
  the keyframes, but position keyframes are relative to the track's base size: check
  the result with `preview_frames`. Keyframes inside a clip are on the timeline's seconds.
- `set_keyframes` can also animate adjust, blur, border, filter intensity, a mask the item
  already has and a text's look. Blur, mask and filter need that effect on the item
  first. A clip that has a mask refuses `x`, `y` and `scale` keyframes, and a clip with
  those keyframes refuses a mask keyframe; a custom svg mask cannot be keyframed.
- `export_project` can run long: when it returns `running` with a `jobId`, follow it with
  `get_job` and never start the export again (every edit is `project_busy` meanwhile).
  It is refused for an empty project (`empty_project`), for VN Pro materials without a Pro
  account (`pro_required`) and while a cutout or an AI transition is still being
  processed (`project_busy`: wait and try again). Settings the pack
  does not give are VN's automatic ones.
- `freeze_frame` splits the clip like `split_item` (its id is gone; read the project
  again for the new ids) and inserts a 1.5 s picture. `reverse_clip` mutes the clip.
  `move_to_track` to the overlay lanes drops the clip's transition, and the clip may
  get a new id (read `newItemId`; store it under the step's `saveAs`). After
  `reverse_clip` read the project's revision again: it can change once more.
  `set_locked` items refuse every edit until unlocked.
- `set_aspect_ratio` clears the crops of main-track clips: change the shape first,
  then crop with `set_crop`. `set_beats` takes no `expectedRevision` and is not an
  undo step. `set_audio_denoise`, `set_video_quality` and `set_cutout_video` run as
  jobs: follow them with `get_job` and never repeat the call; they are free.
- `set_animation` is refused for main-track clips (to fade, scale or slide one in or out, use `set_keyframes` with `opacity`, `scale`, `x`, `y` or `rotation`; `set_clip_zoom` gives a slow zoom or pan for the whole clip). A text takes `textAnimation` (`id`, and `durationSec` only for the tunable ones: frame, fade-in-fade-out, line-by-line, expanding-lines, shake, zoom, shuffle-letters, typewriter-cursor, widen-letter-spacing, typewriter-background), never with `in`, `out` or `combo` in the same call. The colour of the current word (`activeWordColor` of `update_text`) shows only with an animation that paints it (active-word, active-word-zoom, active-line-pop, active-word-pop, active-word-background, typewriter-background): set the animation first.
- `add_clips` with large files can return `running` with a `jobId`: follow it with
  `get_job` and do not add the files again. A file that fails to import is skipped and
  counted, not an error: compare the number of clips added with the files you gave and
  tell the user which are missing. `scaleMode` has no default on Windows: a `media_clips`
  without `scale` leaves VN to choose, so give `fill` or `fit` when the framing matters.
- VN on Windows refuses network (UNC) and device paths and file names with `:` after the
  drive letter (`plan` reports them as input problems): ask for a copy on a local drive.
  Only one export runs at a time, and an edit sent while a long import runs waits for it
  while reads answer at once: do not send it again. An export is always SDR (`hdr` has no
  effect), and the content of a title or text (`add_text`, `update_text`) is at most 2000 characters.

## 3. After export

1. `inspect_media` the exported file and write `spec.json`:
   `{ "durationSec", "width", "height", "fps", "hasAudio" }`.
2. `vn-design verify-export --spec spec.json --pack <pack>`. Report failures. What the
   pack leaves to VN (a duration, a canvas or a resolution it does not state) is reported
   as not checked. For a sound-only export (`audioOnly`) write `spec.json` without
   `width`, `height` and `fps`.
3. Walk the user through `remainingChecks` (the pack's acceptance items).
4. Record the run: write a metrics record (format in the repository's
   `docs/formats/production-files.md`) with steps, credits, interventions and the
   checklist result, and run `vn-design metrics add record.json`.
5. If this was the first good run of the pack, offer to append a run to the pack's
   `verification.json`; edit the pack only if the user agrees.
