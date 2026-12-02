# Prompts: swiss-grid-stat-cards

## 1. The video

Ask for the talking-head video: wide (16:9), one person speaking to the camera. Check it with `inspect_media`. If it is upright, say this pack is 16:9 and ask for a wide one. Record its path, size and length as `source` in the facts.

## 2. The intro

Ask for the title (a few words) and the line under it. They are shown in capitals for about two seconds before the first callout.

## 3. Captions

Transcribe it with VN (`transcribe_media`; the local engines are free, a cloud one spends credits and uploads the sound: ask first). Group the captions by five words: `vn-design captions group --srt <file> --max-words 5 --out captions.srt`. Read them to the user if the words matter.

## 4. Callouts

From the captions, find two or three numbers worth showing. Propose them and let the user choose. Write them into `facts.json` as `callouts`, by kind, like `example/callouts.json`: the number is `title`, the label is `text`. Use `panel` for a plain card on the left, `takeover` for a card on the left with a progress bar, `side` for a card on the right with four squares. Each callout starts when its words are said and ends before the next one starts (2 to 5 s; a takeover at least 3 s, so that its bar can fill); the first starts after the intro. Do not use `brand`.

## 5. The look

Keep it: the grid, the gold-edged cards, navy type, the frame on the free side. Do not add colours, photographs or other effects. Sizes and places can change in `build.params` if a card covers the speaker's face.

## 6. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN. Say what is next. Do not continue until the user says so, unless they asked to run through without stops.

## 7. When VN cannot do something

Say so plainly: the frame has no mask, so its rounded corners are covered by an svg in the page colour (it hides a little grid line at each corner), it keeps its first shape while it changes size, the squares come in together. Do not fake it.
