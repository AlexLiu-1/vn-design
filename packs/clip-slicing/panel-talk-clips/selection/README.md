# Selection

How clips are chosen from a long talking video. The rules are in `../rules.json`; the
commands that do the exact part are:

1. `vn-design slice candidates --transcript <srt> --min-sec 20 --max-sec 60 --out candidates.json`
   lists runs of whole sentences that fit the length range.
2. The agent reads the candidates, scores them against the rules, and writes `selection.json`
   (see `../example/selection.json`): at most `max_clips` clips, each with an id, a start, an end
   and a title.
3. `vn-design slice check --selection selection.json --transcript <srt> --min-sec 20 --max-sec 60 --max-clips 5`
   (`--max-clips` is `max_clips` in `build.params`) refuses a clip that starts or ends inside a sentence, a clip outside the length range,
   overlaps, a missing title and too many clips.
4. `vn-design slice captions --transcript <srt> --start <sec> --end <sec> --out clip.srt` writes the
   captions of one clip, starting at 0 s. With `--selection selection.json` instead of `--start` and
   `--end` it writes the captions of all clips joined into one file, one clip after another
   (single-project mode).

Framing: the picture is cropped to a 9:16 window as high as `crop_height` of the long video,
centred on `crop_cx` (0 is the left edge, 1 the right) and starting `crop_y` down from the top
(0 is the top edge). Change them in `build.params` when the speaker sits to one side, or when the
video has burned-in captions or a name plate at the bottom: put `crop_y` at 0 so they fall outside
the window.
