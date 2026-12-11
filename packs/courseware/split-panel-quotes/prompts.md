# Prompts: split-panel-quotes

## 1. The cards

Ask what the cards say. If they have none, write three to six. Write them as a script: a heading for each card (`# The editor`, the one who says it, shown at the bottom left) and, under it, the quote, one sentence of about 20 to 60 letters. Show the cards and let the user change them before anything is built: they are all the video has. Do not put words in the mouth of a real person: use a role, or the user's own name for their own words.

## 2. How long

A card lasts the same number of seconds as the others: 4 to 8 suit it, and a card is never shorter than 4. Ask, or use 5 seconds. Then `vn-design explain pages --script cards.md --each-sec <seconds> --out pages.json`, and record the `pages` list in the facts. There is no narration and no captions file.

## 3. Music

Ask whether they have music: their own file, free, nothing uploaded, no beat analysis. Without it the cards are silent.

## 4. The look

Keep the look: white above, blue below, the bar on the seam, the quote across it. The small line under the name and the two marks are text in `build.params` (`role_text`, `brand_top_text`, `brand_bottom_text`): ask what they should say. Do not add colours, photographs or other effects.

## 5. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN. Say what is next. Do not continue until the user says so, unless they asked to run through without stops (see the working rules in `skills/vn-design/references/vn-constraints.md`).

## 6. When VN cannot do something

Say so plainly: only the blue panel opens, the quote rises in two groups, the colour changes by line. Do not fake an effect.
