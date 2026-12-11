# Prompts: film-chapter-cards

## 1. The cards

Ask what the cards say. If they have no cards, write four to six. Write them as a script: a heading for each card (`# A Quiet Year`) and, under it, one short line that says more (a place, a date, a sentence). Show the cards and let the user change them before anything is built: they are all the video has.

## 2. How long

A card lasts the same number of seconds as the others: 3 to 6 suit it. Ask, or use 5 seconds. Then `vn-design explain pages --script cards.md --each-sec <seconds> --out pages.json`, and record the `pages` list in the facts. There is no narration and no captions file.

## 3. Music

Ask whether they have music: their own file, free, nothing uploaded, no beat analysis. Without it the cards are silent.

## 4. The look

Keep the look: the wide frame, the warm glow backdrop (give `reusable/glow-warm.jpg` as the `backdrop` input), a cream serif italic title on the left. Do not add bright colours, photographs or fast animation.

## 5. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN. Say what is next. Do not continue until the user says so, unless they asked to run through without stops (see the working rules in `skills/vn-design/references/vn-constraints.md`).

## 6. When VN cannot do something

Say so plainly and offer the alternative from the style card. Do not fake an effect.
