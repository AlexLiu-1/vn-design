# Pages

A video of text cards is a list of cards, and a card is one clip on VN's main track. VN has no page (sub-project) tool, so there is one kind of card:

| Card | What it is | When to use it |
|---|---|---|
| Typed card | the backdrop, a text typed out, a small line and the status texts | every card |

Rules for a card (see also `../rules.json`):

- A sentence or two of up to about 60 letters: three lines of about 20 letters at most.
- Every card lasts the same number of seconds, long enough for the typing and about two seconds more: `explain pages --each-sec`.
- A card has no photograph.

Layout, as fractions of the picture: the text in the middle (47% of the height), the small line at 68%, the status texts at 5% and 95%. All of it, and the sizes, change in `build.params` of `../manifest.json`.
