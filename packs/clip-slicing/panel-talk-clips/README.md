# Style pack: panel-talk-clips

Short vertical clips cut from one long talking video: a panel, an interview or a lecture.
Each clip is 20 to 60 seconds, starts and ends on a whole sentence, is cropped to 9:16 around
the speaker, and has its captions and a title. Each clip is its own editable VN project.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the style: what to keep, what you can change, how VN makes it |
| [selection/README.md](selection/README.md) | how clips are chosen, and the commands that check them |
| [prompts.md](prompts.md) | prompts for the agent |
| [manifest.json](manifest.json) | inputs, cost and privacy declaration, build parameters |
| [rules.json](rules.json) | the selection rules |
| [checklist.json](checklist.json) | acceptance checklist |
| [verification.json](verification.json) | the runs in VN and what they checked |

## Inputs

- `source_video`: the long video (at least two minutes).
- `transcript`: its SRT transcript, in the video's own times.
- `clip_captions`: the captions of one clip, written by `vn-design slice captions --transcript <srt> --start <sec> --end <sec> --out <file>`; in single-project mode, `--selection selection.json` instead of `--start` and `--end` writes all clips joined into one file.

## Cost and privacy

- Building the projects spends no credits and uploads nothing.
- A transcript made with the cloud engine of VN spends credits and uploads the audio of the long
  video; the local engines are free. The agent asks before either.
- VN copies the whole long video into every project: check the free disk space first.

## Try it

`example/` holds a 4-minute test-pattern video, an invented transcript of 30 sentences, a
selection of three clips, the captions of the first clip and of all three, sample inputs and the
call sequences `vn-design build` generates for them. The video is only a test pattern.

## Status

Version 0.2. One run on Windows with VN 0.7.0.287 is recorded in `verification.json` as partial: three clip projects and one single-project build of a 15-minute Chinese lecture went through setup, rough and style, and the preview frames were looked at. The single project was exported once and cut into three files with `trim_media` (each within 0.03 s of its clip); the user has not looked at the acceptance items. macOS is not checked.
