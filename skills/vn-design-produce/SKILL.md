---
name: vn-design-produce
description: Build a new VN project from a style pack and the user's media, stage by stage, with the user reviewing at three checkpoints, then export and verify it. Use after vn-design has picked the pack. For changes to an existing project use vn-design-refine.
vn:
  kinds: [video-style]
  tools: [create_project, add_clips, add_audio, analyze_music, detect_beats, add_overlay, set_animation, add_text, preview_frames, export_project, inspect_media, get_project_changes, get_items, get_job, search_resources]
  may_spend_credits: false
  may_upload_media: true
  needs: [node]
---

# Produce a video from a style pack

Read `../vn-design/references/vn-constraints.md` first. Commands below are
`vn-design ...`; see the vn-design skill for how to run them.

## 1. Prepare

1. Make a work folder outside the pack, e.g. `<packs_root>/../vn-design-runs/<date>-<pack>/`.
2. Read `vn-design pack brief <pack> --format text`. For a pack the user
   downloaded, first run `vn-design pack check <pack> --public` and report problems.
3. Write `inputs.json` in the work folder: one key per input id in the brief
   (media as paths, text as text). Relative paths are read from the work folder.
4. Run `vn-design plan <pack> --inputs inputs.json`. Fix every `inputProblems`
   entry with the user. For each `agentChecks` entry, call `inspect_media` and
   check it; a photo whose `rotation` is not 0 cannot be cropped by VN, so ask the
   user for an upright copy. Show the plan, including its `permissions` (the VN
   tools the production uses, uploads, credits), and get the user's go-ahead.
5. Missing preset ids in the pack's `reusable/vn-presets.json`:
   - `music`: only needed when the user gave no music of their own (their music
     always wins).
   - `cell_in`, `title_font`: optional; without them the flow skips the cell
     animation or uses VN's default font.
   To fill one, follow the pack's `prompts.md` (`search_resources`), let the user
   choose, and record what search_resources returned (`id`, and `tool_value`
   where there is one). Ask before writing into the pack; never edit a pack inside
   the vn-design repository itself. Then run `plan` again: if its permissions say
   `complete: false`, some stage could not be planned and the list is not final.

## 2. Run each stage

Stages in order: `setup`, `rough`, `style`, `export`. For each:

1. `vn-design build <pack> --stage <stage> --inputs inputs.json --facts facts.json --out sequence.<stage>.json`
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
     (several steps can share one saveAs, e.g. batches of overlays).
   - A result with `status: "running"` or `"queued"` and a `jobId`: call `get_job`
     with that id and `waitSeconds` until it completes or fails. Never repeat the
     original call.
   - `quote: true`: call without `maxCredits` first, tell the user the price, and
     continue only if they agree. `upload: true`: ask before running.
   - On an error, run `vn-design session classify --tool <tool> --code <code>
     [--reason <reason>]` and do what it says.
   - `preview_frames` steps: look at the frames; say if something is off.
3. Record every fact in the sequence's `needsFacts`, and read its `notes`.
4. A step with `checkpoint` (the last step of rough and style, the first of
   export) is a stop: show the frames, tell the user what is next, and wait.

### After a checkpoint

When the user says to go on:

1. Call `get_project_changes` with `sinceRevision` = `facts.revision` (your own
   last revision). Every change after it is the user's. Tell them what changed.
2. Build the next stage's sequence (step 2.1 above).
3. If anything changed, run `vn-design session overlap --sequence
   sequence.<next stage>.json --from s01 --facts facts.json --changed <ids>`,
   where `<ids>` are all item ids the changes added, removed or modified. Skip the
   steps it lists under `skip` and tell the user which and why.
4. If it says `replan`, the user changed something the rest of the plan depends
   on: stop and ask the user how to go on (keep their version and continue by
   hand, or undo their change). Do not rebuild earlier stages.
5. Store the new revision in `facts.revision`, then run the sequence.

### Facts the grid-beat flow needs

- `image`: `{ path, width, height }` of the main photo, from `inspect_media`.
- `music.beatsSec` and `music.beatSource` from the `analyze_music` result:
  - It has beats: record them, `beatSource: "vn"`.
  - No beats, VN library music: run `detect_beats` (free, nothing uploaded).
    It runs as a job: follow it with `get_job`, then record `beatsSec` from the
    finished result, `beatSource: "vn-auto"`. Do not call `analyze_music` again.
  - No beats, the user's own music: ask before `detect_beats` (it uploads the
    music). If they agree, as above. If they decline or there are still no beats,
    record `beatSource: "interval"` (cells then appear at a fixed interval).

## 3. After export

1. `inspect_media` the exported file and write `spec.json`:
   `{ "durationSec", "width", "height", "fps", "hasAudio" }`.
2. `vn-design verify-export --spec spec.json --pack <pack>`. Report failures.
3. Walk the user through `remainingChecks` (the pack's acceptance items).
4. Record the run: write a metrics record (format in the repository's
   `docs/formats/production-files.md`) with steps, credits, interventions and the
   checklist result, and run `vn-design metrics add record.json`.
5. If this was the first good run of the pack, offer to append a run to the pack's
   `verification.json`; edit the pack only if the user agrees.
