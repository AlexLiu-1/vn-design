---
name: vn-design
description: Entry point for making VN video projects from style packs through the VN MCP server. Use when the user wants a video "in the style of" a pack, asks which packs exist, or wants to check their setup. To build a video from a pack, continue with vn-design-produce; to change a project that already exists, use vn-design-refine; to make a new style pack from a reference video, use vn-design-pack-making.
vn:
  kinds: [video-style, courseware, clip-slicing]
  tools: [get_project, get_workspace, get_guide]
  may_spend_credits: false
  may_upload_media: false
  needs: [node]
---

# vn-design

vn-design turns a **style pack** (a reusable description of a video style) plus the
user's own media into an **editable VN project**. You make every VN MCP call
yourself, one step at a time; the `vn-design` command line only computes plans and
call sequences from local files. The user watches and edits the same project in
VN Desktop while you work.

## Running the command line

Use the first that works:

1. `vn-design <command>` (installed globally), or
2. `node <this skill folder>/scripts/vn-design.mjs <command>` (single-file copy).

Every command prints JSON; add `--format text` for a short human-readable view.
Exit code 0 is success, 1 a failed check, 2 a usage or input error.

## First time in a session

1. Run `vn-design doctor`. Fix failures; mention warnings.
2. Call VN's `get_workspace`. If the VN MCP server does not answer, tell the user
   to open VN Desktop and turn on its MCP server; do not guess or retry in a loop.
3. Read `references/vn-constraints.md` once.

## Finding packs

Packs live in the folder `doctor` reports as `packs_root` (Windows:
`~/Videos/StylePacks`, macOS: `~/Movies/StylePacks`, or `STYLE_PACKS_ROOT`).
For each pack, `vn-design pack brief <pack> --format text` gives a short summary.
Read the brief, not the whole style card, unless you need a detail.

## Always plan first

Before any production: collect the inputs, run `vn-design plan <pack> --inputs
<file>`, and show the user the number of VN calls, where you will stop for them,
what costs credits and what uploads their media. Start only after they agree.

## Where to go next

- Make a new video from a pack: **vn-design-produce**.
- Change, re-export or swap media in an existing project: **vn-design-refine**.
- Make a new style pack from a reference video the user has: **vn-design-pack-making**.
