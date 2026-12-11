# Cut a long video into short clips

For a long talking video (a panel, an interview, a lecture) and a style pack of kind
`clip-slicing`. Read `vn-constraints.md` (in this folder) first, then `produce.md` section 2
("Run each stage"): you run every stage the same way. This file says what is different: how the
clips are chosen, and that one long video becomes several projects.

## 1. Prepare

1. Make a work folder outside the pack, like `produce.md` says. Read `vn-design pack brief <pack>
   --format text` and note the build parameters: `min_sec`, `max_sec`, `max_clips`, the crop.
2. Call `inspect_media` on the long video: width, height, duration, rotation. A turned video
   (rotation other than 0) cannot be cropped: ask for an upright copy. Record
   `facts.source = { path, width, height, durationSec }`.
3. VN copies the whole long video into every project it puts a clip in. Tell the user the file
   size, the number of projects (one per clip) and that it needs about that much free disk space
   for each.
4. The transcript, as an UTF-8 SRT file with the video's own times, saved in the work folder:
   - The user may have one: use it.
   - Otherwise `transcribe_media` with a local engine first (free, nothing leaves the computer).
     An empty result (no segments) is not an error: the sound is music or silence. Check the file
     and ask the user. Use `whisper_base` only after `model_download_failed` or when the user asks.
   - A cloud engine spends credits and uploads the audio: quote first (`vn-constraints.md`, "Cost,
     privacy and Pro").

## 2. Choose the clips

1. `vn-design slice candidates --transcript transcript.srt --min-sec <min_sec> --max-sec <max_sec>
   --out candidates.json`. It splits the transcript into whole sentences (at end marks, or at
   pauses when the text has none) and lists runs of whole sentences that fit the length range.
   Read each candidate's `text`; the candidates overlap, so skim for the passages worth a clip.
2. Score the candidates against the pack's `rules.json` and its `selection/README.md`. Pick at most
   `max_clips` clips that do not overlap. Write `selection.json`:
   `{ "clips": [{ "id": "c1", "startSec": 16, "endSec": 47.4, "title": "...", "reason": "..." }] }`.
   Use the start and end of the candidates exactly: never move an edge by hand.
3. `vn-design slice check --selection selection.json --transcript transcript.srt --min-sec <min_sec>
   --max-sec <max_sec> --max-clips <max_clips> --source-sec <durationSec>`. Exit code 1 lists the
   problems (a clip that starts or ends inside a sentence, is too short or too long, overlaps,
   has no title, past the end, too many clips). Fix them and check again. Nothing is built before
   it passes.
4. Show the user one table: title, start, end, length, reason. Also say how it will be framed (a
   9:16 window of the picture, centred where the pack says; look at one frame with
   `extract_frame` and ask where the speaker sits if it is not in the middle; if the video has
   burned-in captions or a name plate at the bottom, `crop_y` 0 puts them outside the window: change it in
   a copy of the pack in the work folder, never in the pack itself) and how many
   projects it makes. Get one go-ahead for the whole selection; the user may change clips first.

## 3. Build each clip

For each clip, in order:

1. `vn-design slice captions --transcript transcript.srt --start <startSec> --end <endSec> --out
   <id>/captions.srt`. The file starts at 0 s, with the cues cut at the clip's edges.
2. Write `<id>/inputs.json` with the long video, the transcript and `clip_captions` set to that
   file, and `<id>/facts.json` with `source` and `clip` (`{ id, startSec, endSec, title }`).
3. Run `vn-design plan <pack> --inputs <id>/inputs.json` once, for the first clip, and show it
   with the other things the user is approving.
4. The stages `setup`, `rough`, `style`, `export` as in `produce.md` section 2, always with
   `--facts <id>/facts.json` (setup needs the clip too: its title names the project). Keep the
   other facts (`projectId`, `revision`, `items`) in that clip's own `facts.json`.
5. Every project has the stops of "The user works in the same project" (`vn-constraints.md`).
   After the first clip has passed all three, you may offer to run the others without the first
   two, still stopping before export. Never export unless the user said to.

## 4. When VN refuses another project

If `create_project` answers `project_limit_reached` (a free account holds a limited number of
projects), stop and tell the user. Never delete or trash a project to make room, and do not
suggest it as the first option. Two ways on:

- The user frees projects themselves, then you carry on with the clips not built yet.
- Single-project mode, for the clips not built yet. Write a second selection file with only those
  clips, then `vn-design slice captions --transcript transcript.srt --selection <that file>
  --out all/captions.srt` (the captions of every clip on one timeline). `facts.json` has `source`
  and `clips` (each `{ id, startSec, endSec, title }`, in playing order), and `plan` and `build` take
  `--mode single-project` (`vn-design plan <pack> --inputs <file> --mode single-project --clips <n>`
  shows that plan first). One project holds all the clips one after another; it is exported once
  (`export_project`, only when the user says to), and the `trim_media` steps of the `export`
  sequence cut the exported file into one file per clip. Before each `trim_media`, replace
  `{"$fact": "export.outputPath"}` with the `outputPath` of the export result. Each `trim_media`
  runs as a job: follow it with `get_job`. A piece's `durationSec` must match its clip's length
  within about 0.1 s. The pieces are named `<export name>_trim.mp4`, `_trim_1.mp4`, `_trim_2.mp4`, in the order of the clips: tell the user which file is which clip. Say that the pieces are new, re-encoded files and the full export stays.

## 5. Report

For each clip: its project (name and id) or its file, its start and end in the long video, and
what the user still has to do. Mention what was not checked.

When the clips are done, add one sentence: the way they were cut and styled can be kept as a style pack to use again
or share. Do not offer it before then and do not make one unasked; if the user says yes, follow `make-pack.md`.
