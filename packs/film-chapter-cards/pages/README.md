# Pages

A video of title cards is a list of cards, and a card is one clip on VN's main track. VN has no page (sub-project) tool, so there is one kind of card:

| Card | What it is | When to use it |
|---|---|---|
| Title card | the backdrop picture on the wide frame, a title and one small line | every card |

Rules for a card (see also `../rules.json`):

- A title of a few words, in one or two lines, and at most one short line under it.
- Every card lasts the same number of seconds: `explain pages --each-sec`.
- A card has no photograph; the title and the small line above it fade in and out with the card.

Layout, as fractions of the picture: the title and the line start 8% from the left (as in the template; the recipe estimates the width of each text, because VN places a text by its middle), the small line above the title at 58.6% from the top, the title at 68%, the line under it at 80%; the six small captions at 5% and 95% from the top, 2.5% from each side. The sizes follow the template (the title 18, the line under it 5, the small captions 2). All of it, and the texts of the captions, change in `build.params` of `../manifest.json`.
