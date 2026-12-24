# Produce a video from a style pack

Read `vn-constraints.md` and `vn-native.md` (in this folder) first. Commands below are `vn-design ...`;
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
   Its scripts follow "Style pack content and scripts" in `vn-constraints.md`: list the
   pack's script and program files for the user and ask before you run any of them.
   A pack whose brief has a **Styles (variants)** section offers several styles, each with
   its own recipe: choose one for the whole video from the `use` line of each (tell the user
   which and why, and let them change it), then give `--variant <id>` to `plan`, `build` and
   `verify-export`, and read the brief again with `pack brief <pack> --variant <id>`. Do not mix
   styles in one video.
   **Colours:** if the pack has `tokens/theme-map.json` (`pack brief` shows it), offer the pack's own colours or a preset
   palette in the same round as the other open choices (which components, the topic): print `vn-design palette table` as it is
   (number, name, background, accent, dark or light) and ask once; the answer is a number, an id, `custom:<bg>:<accent>`, or
   "keep". Do not ask a second question to narrow it down. Use the same `--palette <id>` in `plan`, in every `build` and in
   `showreel`. Read the plan's `palette` lines: tell the user about a contrast warning, and give a pack in engine mode the printed
   argument (`give the pack's own script: ...`). Look at a preview before going on: a palette is not verified for every variant.
4. Run `vn-design plan <pack> --inputs inputs.json` (with `--variant <id>` for a pack with
   styles). Fix every `inputProblems`
   entry with the user. For each `agentChecks` entry, call `inspect_media` and
   check it; a photo whose `rotation` is not 0 cannot be cropped by VN, so ask the
   user for an upright copy. A `warnings` entry saying VN is older than the pack's
   oldest means some steps may fail or look different: tell the user and let them decide (pass `--vn-version` with the
   first line of `get_workspace` to get it). A `warnings` entry saying a list input has no files
   yet means the step counts are only an estimate: get the files and plan again. When
   you already have facts the recipe reads (a `timeline`, `callouts`, `pages`), give them
   with `--facts <file>`: the counts and the problems then follow them (the project, its
   revision and the item ids in the file are left out of a plan).
   Show the plan, including its `permissions` (the VN tools the production uses,
   uploads, credits). Wait for the user's go-ahead only when it declares credits or uploads, or something is still open
   (`SKILL.md`, "When to wait for a yes"); when the user has chosen everything and it declares neither, start at once.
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
   - A result can also list `alsoRemovedItemIds`, `addedItemIds`, `moved` and
     `clearedSettings`: VN changed more than the item you named (with `trackLinkage` on,
     a main-track clip takes the items attached to it). Drop removed ids from facts.json,
     tell the user what else changed and offer `undo`.
   - A result with `status: "running"` or `"queued"` and a `jobId`: call `get_job`
     with that id and `waitSeconds` until it completes or fails. Never repeat the
     original call.
   - `quote: true` (credits) and `upload: true` (media or text goes to VN's server):
     follow "Cost, privacy and Pro" in `vn-constraints.md`. A quoted step that also
     uploads: say so when you give the price.
   - On an error, run `vn-design session classify --tool <tool> --code <code>
     [--reason <reason>]` and do what it says. `job_not_found` does not mean the work
     failed: read the item's status or the output before starting it again.
   - `preview_frames` steps: look at the frames; say if something is off.
3. Record every fact in the sequence's `needsFacts`, and read its `notes`.
4. A step with `checkpoint` (the last step of rough and style, the first of
   export) is a stop: show the frames, tell the user what is next, and wait. When
   the user may run through or skip the pre-export stop: "The user works in the same
   project" in `vn-constraints.md`.

### After a checkpoint

When the user says to go on:

1. Call `get_project_changes` with `sinceRevision` = `facts.revision` (your own
   last revision). Every change after it is the user's. Tell them what changed.
   Its result's `toRevision` is the project's current revision: that is the new
   `facts.revision` to use (step 5). When the result says `truncated`, its lists are
   cut: read the project again (`get_project`) and treat it as a replan.
2. Build the next stage's sequence (step 2.1 above).
3. If anything changed, run `vn-design session overlap --sequence
   sequence.<next stage>.json --from s01 --facts facts.json --changed <ids>`,
   where `<ids>` are all item ids the changes added, removed or modified (add
   `--incomplete` when the changes were `truncated`: it then always says `replan`). Skip the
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
  --max-words 3 --out captions.srt`. Format in `formats/production-files.md`.
- `items.<name>`: the ids a step saved with `saveAs <name>`, in order. A block
  that works on clips already on the track (transitions, zoom, speed, effects)
  needs one id per clip, so keep every id, including those of later batches.
- `music.beatsSec` and `music.beatSource` from the `analyze_music` result:
  - It has beats: record them, `beatSource: "vn"`.
  - No beats, VN library music: run `detect_beats` (free, nothing uploaded).
    It runs as a job: follow it with `get_job`, then record `beatsSec` from the
    finished result, `beatSource: "vn-auto"`. Do not call `analyze_music` again.
  - No beats, the user's own music: `detect_beats` uploads the music (check that the
    plan's `uploads` line names it; the upload rule is in `vn-constraints.md`, "Cost,
    privacy and Pro"); run it as above. If the user said no to the upload, or there are still no beats,
    record `beatSource: "interval"` (cells then appear at a fixed interval).

### Notes for particular steps

- `import_srt`: the files must be UTF-8 `.srt`. `srt_parse_failed` or
  `file_not_found`: tell the user which file. `captions_exist`: the project
  already has captions; ask before replacing them.
- `set_caption_style` replaces the style and font size that `import_srt` set, so a
  sequence normally has one or the other. A caption style change reaches every caption
  except the translated lines of a bilingual caption (`set_caption_style` lists them in
  `skippedItemIds`): tell the user.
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
  `update_overlay` (frame) and say so. After a call that adds several stickers, check
  `get_project_changes`: one such call was seen followed by a step that removed
  stickers and moved later overlays. A library frame that shows VN's placeholder takes only
  `replace_media`; a shape frame takes no mask and cannot move to the main track; `mediaPath`
  fills only the first device screen of a frame.
- `update_audio` and `set_clip_audio` keep VN's fade limit (about half the item's
  length); photos and silent videos have no sound for `set_clip_audio`.
- `set_mask` with the `custom` shape needs VN Pro (`get_workspace` says whether the
  user has it); a free account gets `pro_required`: use the pack's free fallback or another
  shape, and offer Pro as `vn-constraints.md` says. `set_mask` refuses an item that
  already has keyframes (`keyframed`), a text too: add the mask first, then the keyframes.
  A masked item takes `x`, `y` and `scale` keyframes, and the mask moves with it.
- `set_clip_appearance` with a filter needs the filter id from `search_resources`.
- Two different things, both called a text mask:
  - A shape mask on a text: `set_mask` on the text, so only the part of the text inside the shape shows.
  - A text as the mask of a picture or a video (a solid plate over the frame, the video shows only inside the letters):
    the text style `cutout` (the Text library's MASK text), `add_text` `textStyleId: "cutout"` or a recipe's
    `title_text.text_style_id`. Heavy letters and a short word suit it.
  The built-in categories are not in the catalog of `search_resources` kind `text_template` (it
  lists the online ones), so there is no id for `add_text`: do not claim to have made one. Say that
  the user adds it in VN, or read the project after they did (`get_items`, `get_item_raw`) to see how
  VN stores it. A custom `set_mask` outline (3 to
  64 corners, straight edges, one closed outline without holes) can only approximate a letter such
  as 1, 7 or L; tell the user it is an approximation.
- `add_svg` adds an SVG you write as one editable overlay, only for an element VN cannot make with its own items
  (`vn-native.md`); what it draws, its limits and how to change it are in `vn-svg.md`.
  An SVG with SMIL animation can make a figure or an object move by itself: give each moving part an `id`,
  animate it (`animateTransform` rotate about a joint or translate, or `animate` on an attribute, looping), and put
  the file on a page with the recipe block `overlays` (`paths` and `pages`): it plays from the start of its overlay.
  A figure that moves by itself (the pack `stickman-director-styles`) is an SVG element (reason `group`, `vn-native.md`)
  over a card of the style; the titles and captions of the scene stay VN texts.
  An effect (`clip_fx`) can be set on that overlay like on a clip: VN's grain effect over an SVG overlay was checked.
  A pack can make a moving video look like a rounded card with two svg overlays
  that follow it (the recipe block `rounded_frame`): a drop shadow added before the video, which puts it
  below, and the four corners in the colour of the page added after it. `add_svg` takes the `frame` (checked in
  VN 0.5.2.230); the recipe also sets it with `update_overlay`, which keeps older VN builds right.
- `set_cutout_video` and `set_cutout_image` take the `dotted` and `paper` outlines in the VN of 2026-12-02
  and later (an older build refuses them: `invalid_edit`, reason `not_available`); `paper` has its own
  colour and opacity.
- `add_mosaic` and `add_magnifier` become overlays: like stickers, the `frame` may
  be ignored with a warning; set the place afterwards with `update_overlay`.
- `set_cover` with a photo: png, jpg or jpeg only (convert a heic photo first).
- `remove_items` deletes for good and a project keeps at least one main-track clip;
  only run it for what the user asked to delete. With `trackLinkage` on, deleting,
  trimming or re-timing a main-track clip also deletes or moves the items attached to it
  (their `attachedToItemId`): check those before you remove a main clip. `move_clip` can move a transition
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
  `quote` and `upload` (rules in `vn-constraints.md`, "Cost, privacy and Pro"). The
  call without `maxCredits` answers `credits_confirmation_required` with
  `requiredCredit` and `remainCredit`; the call after the user agrees gives `maxCredits`
  equal to the price they agreed to. They run as jobs: follow them with `get_job` and never start one again
  (it would charge again). Voice ids come from `search_resources` kind `tts_voice`
  (VN online and signed in). A project has one voice-over (`tts_exists`);
  `set_text_voice` cannot voice a plain imported caption on Windows.
- `set_clip_appearance`: `blendMode` and `chromaKey` are for overlays only (a
  main-track clip is `unsupported_clip`); `color` is for colour blocks only;
  `applyToAll` goes with `border`, `blendMode` or a filter.
- AI and cloud steps follow the same credit rules as voice: `set_transition` with an
  `ai:` style, `set_cutout_image` with `method` `ai` and `generate_captions_in_project`
  with `engine` `cloud` are flagged `quote` and `upload` (the quick cutout and the
  whisper engines are free and local: nothing to ask). Quote them as above, and run them
  as jobs with `get_job`; never repeat one. An
  AI cutout of a photo VN already has the AI result of is not charged again. An AI
  transition adds a generated clip to the main track and can push the later clips back:
  read the result's placement and the project afterwards, and rebuild the stages that use
  timeline times; a pack puts its AI transitions last (`seq.ai_transition_shift` flags a
  timed step after one). `cancel_job` on one only stops the waiting: the placeholder stays
  and the credits are spent. A removed placeholder comes back with a `videoPath` once the
  clip is made; one `undo` goes back to the placeholder, a second removes it.
  `generate_captions_in_project` refuses a project that has captions (`captions_exist`)
  unless `replaceExisting` is true, and the first whisper run downloads a model. By default
  it takes the main-track and picture-in-picture videos: tell the user what it skipped.
  Check `detectedLanguage` in the result, and ask which language to translate into before
  a translation. A second language goes in as one bilingual SRT (or VN's cloud translation
  that keeps the original), not as a second caption track.
- `set_keyframes`: a clip with keyframes refuses the opacity, rotation, border, blur and
  adjust of `set_clip_appearance` (a filter is still taken),
  the volume and mute of `set_clip_audio` (`keyframed`), and with `x`,
  `y` or `scale` keyframes also `set_crop`, so set those first. Adjust can still go on
  the whole clip with `overwriteKeyframes: true`, but only after the user chose "the whole
  clip"; otherwise set it at the current keyframe with `set_keyframes`. `move_to_track` keeps
  the keyframes, but position keyframes are relative to the track's base size: check
  the result with `preview_frames`. Keyframes inside a clip are on the timeline's seconds.
- `set_keyframes` can also animate adjust, blur, border, filter intensity, a mask the item
  already has and a text's look. Blur, mask and filter need that effect on the item
  first. A mask goes with `x`, `y` and `scale` keyframes and moves with the item (a text's
  mask moves with its animations and can be keyframed for a wipe); a custom svg mask cannot
  be keyframed. `scale` on a text is its size (1 = its font size): a word can pop in from a
  larger scale to 1.
- `export_project` can run long: when it returns `running` with a `jobId`, follow it with
  `get_job` and never start the export again (every edit is `project_busy` meanwhile).
  It is refused for an empty project (`empty_project`), for VN Pro materials without a Pro
  account (`pro_required`) and while another export runs (`project_busy`: wait and try
  again). An item that is still being made (status `generating`: a cutout, an AI
  transition, denoise, a voice, ...) is left out of the export: before exporting, read
  `get_project` for items that are `generating` or `failed` and tell the user. Settings the pack
  does not give are VN's automatic ones.
- `freeze_frame` splits the clip like `split_item` (its id is gone; read the project
  again for the new ids) and inserts a 1.5 s picture. `reverse_clip` mutes the clip.
  `move_to_track` to the overlay lanes drops the clip's transition, and the clip may
  get a new id (read `newItemId`; store it under the step's `saveAs`). After
  `reverse_clip` read the project's revision again: it can change once more.
  `set_locked` items refuse every edit until unlocked.
- `set_aspect_ratio` clears the crops of main-track clips: change the shape first,
  then crop with `set_crop`. `set_beats` takes no `expectedRevision` and is not an
  undo step. `set_video_quality` and `set_cutout_video` run as jobs, and `set_audio_denoise`
  can: when a result has a `jobId`, follow it with `get_job` and never repeat the call; they
  are free.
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
   `formats/production-files.md`) with steps, credits, interventions and the
   checklist result, and run `vn-design metrics add record.json`.
5. If this was the first good run of the pack, offer to append a run to the pack's
   `verification.json`; edit the pack only if the user agrees.
