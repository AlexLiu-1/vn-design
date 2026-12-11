# Prompts: glitch-title-cards

## 1. The cards

Ask what the cards say. If they have none, write three to six. Write them as a script: the title of one or two short words after `# ` and, under it, a line of a few words. Show the cards and let the user change them before anything is built: they are all the video has.

## 2. How long

A card lasts the same number of seconds as the others: 5 suits it, and a card is never shorter than 4.5 (the glitch is at 3.7 s). Ask, or use 5 seconds. Then `vn-design explain pages --script cards.md --each-sec <seconds> --out pages.json`, and record the `pages` list in the facts. There is no narration and no captions file.

## 3. Music

Ask whether they have music: their own file, free, nothing uploaded, no beat analysis. Without it the cards are silent.

## 4. The look

Keep the look: the dark backdrop (give `reusable/signal-lost-bg.jpg` as the `backdrop` input), the three-colour title, the status texts. The small texts are in `build.params` (`label_text`, `header_*`, `footer_*`): ask what they should say. Do not add colours, photographs or other effects.

## 5. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN. Say what is next. Do not continue until the user says so, unless they asked to run through without stops (see the working rules in `skills/vn-design/references/vn-constraints.md`).

## 6. When VN cannot do something

Say so plainly: the glitch does not split the colours further, the small texts are not monospaced, part of the line under the title is not struck through. Do not fake an effect.
