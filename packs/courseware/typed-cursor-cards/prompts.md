# Prompts: typed-cursor-cards

## 1. The cards

Ask what the cards say. If they have none, write three to six. Write them as a script: a small line after `# ` (a name, a source, a step) and, under it, the text that will be typed: one sentence or two, up to about 60 letters (three lines of about 20). Show the cards and let the user change them before anything is built: they are all the video has.

## 2. How long

The typing takes `typing_sec` seconds on every card (3 by default): one value for all of them, so a short text types slowly and a long one fast. Choose it for a typical card (about its letters divided by 15, or by 10 for a calmer pace) and keep the texts of the cards about as long as each other. The full text should stay about two seconds more: 6 seconds a card suits. A card shorter than `typing_sec` is refused when the style stage is built. Then `vn-design explain pages --script cards.md --each-sec <seconds> --out pages.json`, and record the `pages` list in the facts.

## 3. Music

Ask whether they have music: their own file, free, nothing uploaded, no beat analysis. Without it the cards are silent.

## 4. The look

Keep the look in the style card ("Must keep"); use judgment for what it lists under "You may change". Give `reusable/cursor-bg.jpg` as the `backdrop` input. The small texts are in `build.params` (`header_*`, `footer_*`): ask what they should say.

## 5. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN, and to play a card in the editor. Count the lines of each text in the preview: a fourth line covers the small line under it, so shorten that text: the typing can look different there than in a preview. Say what is next. Do not continue until the user says so, unless they asked to run through without stops (see the working rules in `skills/vn-design/references/vn-constraints.md`).

## 6. When VN cannot do something

Say so plainly: the cursor is VN's own block and goes when the typing ends, the text has no pink and cyan edges, one word cannot be pink, the light rays do not move. Do not fake an effect with stacked copies of the text.
