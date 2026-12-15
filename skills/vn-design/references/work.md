# How to work

Every mode follows this file. It says where the work lives, what to write down so that another session can carry on, how to
tell what you saw from what you guess, and when a video is done.

## The work folder

One folder for each task, outside any style pack and outside this repository (for example `~/Videos/VN-Design/<task>/`).
Tell the user where it is. Everything you write down, and everything you measure from a reference, stays there.
Use material from another folder on the machine only when the user names it: a similar earlier project is not an answer to
"is this task done".

The files are the memory. A session that starts from nothing continues the work by reading, in this order: `BRIEF.md`,
`PROGRESS.md`, then the file of the mode:

| Mode | Files in the work folder |
|---|---|
| every mode | `BRIEF.md`, `PROGRESS.md` |
| `recreate.md`, `make-pack.md` | `analysis/` (the measurements), `TIMELINE.md`, `ELEMENTS.md` |
| `create.md` | the plan you showed the user, the element list |
| `slice.md`, `explain.md` | the candidates or pages file the mode writes |

`PROGRESS.md` holds the question you are on, what is done, what is left, and the questions you could not answer yet with
their times. Update it at each stop for the user and before you end a turn.

## BRIEF.md

What the user wants, and only what only the user can say. As short as the request allows, in the user's own words where a
rewording could change it:

```markdown
# Brief

Request: <the user's words>
Reference / material: <paths, and what to take from each>
Must stay true: <facts, names, claims, language, length, format>
Replace / add / remove: <what the user asked to change>
Credits: <what the user agreed to spend and on what, e.g. "VN voice, up to 5 credits"; "none">
Uploads agreed: <what may leave the machine, e.g. "narration text to VN's voice server">
The user decides: <choices they kept for themselves>
```

Credits and uploads are written down only when the user said yes in the chat; an estimate you made is not an agreement.
When the user changes it, change the file. Anything not named here that a reference does is inherited from the reference.

## Evidence and reading

Write what a frame, a number or a transcript shows, and write your own reading as a reading. A claim about a picture that
nothing in front of you supports stays unknown; say what you would look at to settle it, and look when the answer would change
the work. In the files, mark each line as `measured` (a number from a tool), `seen` (you looked at the picture) or
`inferred` (you worked it out); the analysis files carry the same marks in `source` and `confidence`.

An element is not "done" until you have compared it with the reference or the brief in a picture (`preview_frames`,
`analyze range`) and, for a remake, with `compare video` after the export. Say what you did not check.

## Say what you find

At each stop say in a sentence or two what you saw, what it means for the work and what you will do next. Findings,
choices and progress go in the chat; the long evidence stays in the files. A question to the user names the actual choice.

## Done means watched

Before you say a video is done: look at it (`preview_frames` at the times that matter, `inspect_media` with `layout: "sheet"`
for the whole), and compare it with the brief, not with your plan. Check the exported file, not only the project. You cannot
hear: check the sound with `analyze_audio` (levels, gaps, clipping) and say that you did not listen to it. List what the user
should look at and the limits you know of ("VN cannot do X, so Y").

## Where the question is answered

| The question | Read |
|---|---|
| What costs credits, what is uploaded, what VN refuses | `vn-constraints.md` |
| Which VN item makes an element, and when an SVG is allowed | `vn-native.md`, then `vn-svg.md` |
| Which transition, animation or effect matches what I see in a reference | `recreate.md` section 4 |
| How to measure a reference video (cuts, motion, colour, sound) | `recreate.md`, and `formats/analysis-files.md` for the output |
| How to plan and build a video from an idea | `create.md` |
| How a style pack is built into a project | `produce.md` |
| Changing a project that exists | `refine.md` |
| Cutting short clips from a long video | `slice.md` |
| Pages, narration and captions for an explainer | `explain.md` |
| Making a style pack from a reference | `make-pack.md`, `craft.md` |
| The format of a file a command reads or writes | `formats/` |
