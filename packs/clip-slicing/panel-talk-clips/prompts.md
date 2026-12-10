# Prompts: panel-talk-clips

## 1. Choosing the clips

Read the candidates from `vn-design slice candidates` and the rules in `rules.json`. Score each
candidate on the rules: does it make one point, does it stand alone, does it end cleanly, is it a
concrete tip or story. Pick at most `{MAX_CLIPS}` clips that do not overlap, spread over the
whole talk unless the user wants one part. Write `selection.json` with an `id`, `startSec`,
`endSec`, a short `title` that states the point (in the language of the talk) and a one-line
`reason` for each. Show the user the table (title, start, end, length, reason) and let them change
it before anything is built.

## 2. Checking the cut

Run `vn-design slice check` with `--max-clips {MAX_CLIPS}` (`max_clips` in `build.params`). A clip that starts or ends inside a sentence is not shown to the
user: pick the nearest sentence edge from the candidates and check again.

## 3. Framing

Look at one frame of the long video (`extract_frame`) before building. If the speaker is not in
the middle, ask the user where they sit and change `crop_cx` in the build parameters of a copy of
the pack; do not guess. If the video has burned-in captions or a name plate near the bottom, set
`crop_y` to 0 in that copy so they fall outside the window.

## 4. Titles

Write the title the user gave, unchanged. If you wrote it, keep it short (about 30 characters)
and say what the clip is about, not what it is called. VN does not wrap a title: the recipe breaks it
into lines of `title_wrap` characters, so keep it to about two lines (under 18 Chinese characters).

## 5. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN. Say
what is next. Do not continue until the user says so, unless they asked to run through without
stops (see the working rules).

## 6. When VN cannot do something

Say so plainly and offer the alternative from the style card. When VN answers
`project_limit_reached`, do not delete projects: offer to free some themselves or to continue in
single-project mode.
