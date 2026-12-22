# Prompts: swiss-stat-callouts

## 1. The video

Ask for the talking-head video: upright, one person speaking to the camera. Check it with `inspect_media`. If it is landscape, say this pack is 9:16 and ask for an upright one.

## 2. Captions

Transcribe it with VN (`transcribe_media`; the local engines are free, a cloud one spends credits and uploads the sound: ask first). Group the captions by three words: `vn-design captions group --srt <file> --max-words 3 --out captions.srt`. Read them to the user if the words matter.

## 3. Callouts

From the captions, find the numbers and the phrases worth showing. Propose a list and let the user choose: most numbers as panels, the one that matters most as a takeover (once or twice), a phrase as a side note, and the brand name at the end. Each callout starts when its words are said and ends shortly after (2 to 5 s; at least 2 s, so that it can slide in and out). Write them into `facts.json` as `callouts`, by kind, like `example/callouts.json`: the number or name is `title`, the label is `text`.

## 4. Chinese, Japanese or Korean

Inter has no CJK characters; VN draws them in a system font, which read well in a run on Windows. To choose the face, import a font the user has the right to use (`import_fonts`) and set `value_font`, `label_font` and `caption_font` in a copy of the pack. `captions group` counts a CJK character as a third of a word and may cut between two characters of one word: read the groups and fix a bad cut by hand in the SRT.

## 5. The look

Keep it: white boxes, red bars, charcoal takeover, black heavy type, black-on-white captions, four colours. Do not add colours, shadows or other effects. Sizes and places can change in `build.params` if a callout covers the face.

## 6. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN. Say what is next. Do not continue until the user says so, unless they asked to run through without stops.

## 7. When VN cannot do something

Say so plainly: the caption box has no red top edge, a curtain fades while it slides, a text has one colour. Do not fake it.
