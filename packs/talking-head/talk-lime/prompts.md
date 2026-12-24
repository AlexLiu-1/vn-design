# Example prompts

Tell the agent the video path, the variant and the texts. Keep each text within the limit in `text-slots.json`.

## checklist
Use talk-lime checklist for a recording-prep list: replace the four rows, keep the original sound of the video.

## highlight
Use talk-lime highlight with the rows "Set a goal", "Pick a format", "Plan the sequence", "Final review". Rows and summary at most 24 characters each.

## keywords
Use talk-lime keywords with the column titles "DESIGN" and "AGENT" and three keywords per column, at most 10 characters each including the bullet.

## chapter
Use talk-lime chapter as a chapter opener: first title part at most 20 characters, second part at most 16, top label "SECTION 02".

## archive and archive-flat
Use talk-lime archive for a year recap. If the machine has no Apple silicon, use archive-flat instead. Replace the year and the two title parts.

## gallery
Use talk-lime gallery with these four clips as cards. Each clip must be at least 6.9 s long; they play muted.

## Chart variants
Give the real numbers first, then ask the agent to change the values, the lengths and the keyframes together (peak, signals, growth, ranking). For `peak` this includes the keyframes of the round speaker window, which ride the line. Always run all four stages: motion lives in `style`. Do not publish the sample numbers.

## Several variants
Join chapter, highlight, keywords and checklist into one talking-head video with showreel, taking each from a different part of the footage, then check the speaker windows and the end of the last part.

## Other colours
Build the same variant with `--theme lime` or `--theme ice`.
