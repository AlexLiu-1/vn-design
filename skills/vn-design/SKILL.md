---
name: vn-design
description: Make and edit editable VN video projects through the VN MCP server. Use for a video from an idea, a script or an outline, a video in a style pack's look, a one-to-one remake of a reference video, short clips from a long video, a new style pack, or changes to an existing project.
vn:
  kinds: [video-style, courseware, clip-slicing, effects, cover]
  tools: [add_audio, add_clips, add_magnifier, add_mosaic, add_overlay, add_sticker, add_svg, add_text, analyze_audio, analyze_music, cancel_job, change_voice, create_project, detect_beats, detect_scenes, duplicate_items, duplicate_project, export_project, extract_frame, freeze_frame, generate_captions_in_project, generate_tts, get_guide, get_item_raw, get_items, get_job, get_project, get_project_changes, get_resource, get_workspace, import_fonts, import_srt, inspect_media, list_projects, move_clip, move_to_track, preview_frames, remove_items, rename_project, replace_media, restore_project, reverse_clip, search_resources, set_animation, set_aspect_ratio, set_audio_denoise, set_background, set_beats, set_caption_style, set_clip_appearance, set_clip_audio, set_clip_extract_audio, set_clip_fx, set_clip_speed, set_clip_zoom, set_cover, set_crop, set_cutout_image, set_cutout_video, set_keyframes, set_locked, set_mask, set_text_voice, set_transition, set_video_quality, split_item, transcribe_media, trash_project, trim_clip, trim_media, undo, update_audio, update_overlay, update_svg, update_text]
  may_spend_credits: true
  may_upload_media: true
  needs: [node]
---

# vn-design

vn-design makes **editable VN projects** with you as the designer: from an idea you decide the look and build the
project from VN's own items (colour clips, texts, shapes, captions, animations, keyframes, transitions and effects), with
an animated SVG only for what VN cannot make; from a **style pack** (a saved,
reusable look) you follow its recipe. You make every VN MCP call yourself, one step at a time; the `vn-design` command
line only computes plans and call sequences from local files. The user watches and edits the same project in VN Desktop
while you work. The project is the result; a saved style is optional.

## Running the command line

Use the first that works:

1. `vn-design <command>` (installed globally), or
2. `node <this skill folder>/scripts/vn-design.mjs <command>` (copy of the whole `scripts/` folder).

Every command prints JSON, except `doctor`, which prints text; add `--format text` or
`--format json` to choose.
Exit code 0 is success, 1 a failed check, 2 a usage or input error.

## First time in a session

1. Run `vn-design doctor`. Fix failures; mention warnings.
2. Call VN's `get_workspace`. If the VN MCP server does not answer, tell the user
   to open VN Desktop and turn on its MCP server; do not guess or retry in a loop. Keep the first line of
   its answer ("VN 0.7.1.304 on windows, ..."): `vn-design plan` takes it as `--vn-version`.
3. Read `references/vn-constraints.md` and `references/work.md` once.

## How to work

`references/work.md` holds the rules every mode follows; in short:

- One work folder for each task, outside any pack; tell the user where it is. Write `BRIEF.md` (the user's request, what they
  agreed to spend and upload, what they reserved) first, and keep `PROGRESS.md`: another session must be able to carry on from
  the files.
- Mark what you wrote down as measured, seen or inferred. An element is not done until you have compared it with the
  reference or the brief in a picture.
- Say what you find at each stop, in a sentence or two.
- A video is done when you have looked at the exported file against the brief, checked the sound with the audio tools, and
  told the user what you did not check.

## Finding packs

Packs live in the folder `doctor` reports as `packs_root` (Windows:
`~/Videos/StylePacks`, macOS: `~/Movies/StylePacks`, or `STYLE_PACKS_ROOT`).
For each pack, `vn-design pack brief <pack> --format text` gives a short summary.
Read the brief, not the whole style card, unless you need a detail.

## Colours: preset palettes

`palettes/palettes.json` holds the preset palettes. `vn-design palette table` prints the fixed picker (number, name, background, accent, dark or
light, and how to answer): show it as it is. When the user wants a pack in other colours, let them
pick one by number or id (or give `custom:<bg>:<accent>`) and pass `--palette <id>` to `plan`, `build`, `showreel` or `recolor`: a pack that has
`tokens/theme-map.json` takes the colours from it, and `plan` lists any contrast that falls short. A pack without a map refuses
`--palette`: use its own `--theme` or tell the user it has no palette support yet.

## Always plan first

Before any production: collect the inputs, run `vn-design plan <pack> --inputs <file>` (with no pack, write the same
plan yourself, see `references/create.md`), and show the user the number of VN calls, where you will stop for them,
what costs credits and what uploads their media. Pass `--vn-version "<first line of get_workspace>"` so that the plan
warns when VN is older than the pack's `vn.min_version`; tell the user about that warning.

**When to wait for a yes:** only when the plan declares credits or uploads of the user's media, needs VN Pro the user lacks, or a
choice that changes the result is still open. When the user has chosen everything the plan is made of (the look, the colours, the
content) and it declares no credits and no uploads, show the plan as information and start at once: do not ask "start?" again.
A yes to a plan that lists uploads covers all of them, so do not ask about those again while you run; credits are still quoted
per call. Put every open choice (which components, which colours, the topic) into one round of questions, not several.

Ask only about what is the user's call. For a low-stakes choice (a free animation,
font or effect) pick what fits the pack and say what you picked; the user can change
it at the next stop.

## What the user wants

Pick one, read its file in full, and follow it. Read `references/vn-constraints.md`
first in every mode, and `references/vn-native.md` in every mode that puts something on screen: VN's own items first,
an SVG only with a reason (`references/vn-svg.md` before you draw one).

| The user wants | Read | Cost and uploads |
|---|---|---|
| A new video from an idea, a topic or a script, with no pack: you design the look and build the scenes | `references/create.md` (also read `references/vn-native.md`) | May spend credits (a voice: quoted per call) or upload text (a voice); the plan you write lists them, and the go-ahead on it covers the uploads it lists |
| A new video from a style pack and their own media | `references/produce.md` | May spend credits or upload media (voice, AI transitions, AI cutout, cloud captions, beats of their own music): `plan` lists them; credits are quoted per call, and the go-ahead on the plan covers the uploads it lists. A script-driven pack: its scripts need the user's yes (`references/produce.md`) |
| To change a project that exists: swap the photo, retime, restyle, re-export | `references/refine.md` | Free by default; never spend credits without asking |
| Short clips cut from a long video (a panel, an interview, a lecture), each its own project | `references/slice.md` | A cloud transcript spends credits and uploads audio: quoted first; VN copies the long video into every project, so it needs disk space |
| An explainer video: an outline or a script, a narration (their recording, or VN's voice), pages with titles and captions | `references/explain.md` | Their own recording is free; VN's voice spends credits and sends the text to VN's server (quoted first, one per project); a cloud transcript spends credits and uploads audio |
| The same video as a reference video, made in VN one to one (a remake, not a style to reuse) | `references/recreate.md` (also read `references/vn-native.md`) | Free by default; a transition VN has no preset for can use VN's AI transition, which spends credits (quoted first). Needs ffmpeg for its measurements (`vn-design doctor --path make`) |
| A new style pack from a reference video ("a style like this video, saved for reuse") | `references/make-pack.md` (also read `references/craft.md` and `references/vn-native.md`) | Transcribing speech may upload audio or spend credits: ask first. Needs ffmpeg for pixel, motion and contact-sheet measurements (`vn-design doctor --path make`) |
| A new effects pack, or a variant for one (a category of effects such as logo stings or caption effects, each variant one effect) | `references/effects-packs.md` (also read `references/make-pack.md` and `references/vn-native.md`) | Free; replaying a variant spends no credits and uploads nothing |

Asking which packs exist, or checking the setup, needs no mode file: use "Finding
packs" and "First time in a session" above. If the request is about a video or a
project but does not say which, ask one question: a new video (from an idea, or in a style pack), short clips from a long
video, an explainer video, a change to a project that exists, or a new style pack.

## Media the user does not have

A picture or a clip that neither VN nor the user's files can give may be generated with CawCut. It is optional, costs
CawCut credits and sends the prompt to CawCut: read `references/cawcut.md` before you offer it.

## File formats and the pack specification

`references/spec/` holds the style pack specification (`style-pack.md`) and the recipe blocks (`recipes.md`);
`references/formats/` the files the commands read and write (pack data files, project dumps, facts, analysis results,
slices, explainer pages, evals). The mode files point to the part you need: read only that part.

## Third-party sources

`vendor/` in this folder holds other people's work, listed in `vendor/index.json`. A mode reference points to the source
it uses; read `references/vendor.md` before you open one.
