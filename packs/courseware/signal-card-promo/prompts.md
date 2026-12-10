# Prompts: signal-card-promo

## 1. The cards

Ask what the cards say. If they have none, write three to six. Write them as a script: a heading of one word for each card (`# Signal`, shown in the row at the top) and, under it, the headline of a few words, in at most two short lines. Show the cards and let the user change them before anything is built: they are all the video has.

## 2. How long

A card lasts the same number of seconds as the others: 3 to 6 suit it. Ask, or use 4 seconds. Then `vn-design explain pages --script cards.md --each-sec <seconds> --out pages.json`, and record the `pages` list in the facts. There is no narration and no captions file.

## 3. Music

Ask whether they have music: their own file, free, nothing uploaded, no beat analysis. Without it the cards are silent.

## 4. The look

Keep the look: the dark stage (give `reusable/stage-dark.png` as the `backdrop` input), the orange card, the big number, the row of names. The small line above each title and the footer are text in `build.params` (`label_text`, `footer_text`): ask what they should say. Do not add colours, photographs or other effects.

## 5. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN. Say what is next. Do not continue until the user says so, unless they asked to run through without stops (see the working rules in `skills/vn-design/references/vn-constraints.md`).

## 6. When VN cannot do something

Say so plainly: the card has no glow, the title and the small line come in with the card. Do not fake an effect.
