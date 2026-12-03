# Pages

A video of title cards is a list of cards, and a card is one clip on VN's main track. VN has no page (sub-project) tool, so there is one kind of card:

| Card | What it is | When to use it |
|---|---|---|
| Glitch card | the backdrop, a small line, a title in three colour copies, a line in amber and the status texts | every card |

Rules for a card (see also `../rules.json`):

- A title of one or two short words and one line of a few words.
- Every card lasts the same number of seconds, at least 4.5: `explain pages --each-sec`.
- A card has no photograph.

Layout, as fractions of the picture: the title in the middle (49% of the height), the small line at 29% and the line in amber at 70%, the status texts at 4.5% and 95.5%, the blocks in the corners. All of it, and the sizes, change in `build.params` of `../manifest.json`.
