---
name: vn-design-refine
description: Change a VN project that vn-design built or the user already has open - swap the photo, adjust a cell, re-check and re-export - without overwriting the user's own edits. Use vn-design-produce to build a new video from a pack.
vn:
  kinds: [video-style]
  tools: [get_project, get_items, get_project_changes, replace_media, update_overlay, update_text, preview_frames, export_project, inspect_media, get_job]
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
3. After every editing call, store the returned revision in `facts.revision`.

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

## Re-export

`vn-design build <pack> --stage export ...`, run it (the first step is the
pre-export checkpoint), then `verify-export` and `metrics add` as in
vn-design-produce.
