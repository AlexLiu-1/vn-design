# Pages

A video of section cards is a list of cards, and a card is one clip on VN's main track. VN has no page (sub-project) tool, so there is one kind of card:

| Card | What it is | When to use it |
|---|---|---|
| Section card | the stage picture, an orange card, a number, a row of names, a small line and a title | every card |

Rules for a card (see also `../rules.json`):

- A name of one word and a headline of at most two short lines.
- Every card lasts the same number of seconds: `explain pages --each-sec`.
- A card has no photograph.

Layout, as fractions of the picture: the number at 5% from the left and 12.6% from the top, the row of names ending 5% from the right, the orange card from 38.5% of the width to the right edge and from 22% to 78% of the height, the small line and the title 44.3% from the left. All of it, and the sizes, change in `build.params` of `../manifest.json`.
