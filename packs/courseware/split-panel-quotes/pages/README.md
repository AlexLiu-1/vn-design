# Pages

A video of quote cards is a list of cards, and a card is one clip on VN's main track. VN has no page (sub-project) tool, so there is one kind of card:

| Card | What it is | When to use it |
|---|---|---|
| Quote card | a white card, a blue lower panel, a bar, a quote across the seam, a name, a small line and two marks | every card |

Rules for a card (see also `../rules.json`):

- A name for the speaker and a quote of one sentence that wraps to two to four lines.
- Every card lasts the same number of seconds, at least 4: `explain pages --each-sec`.
- A card has no photograph.

Layout, as fractions of the picture: the seam at the middle (50% of the height), the bar from 5% of the width and 320 px long, the quote from 5% of the width, centred on the seam, the name and its line at the bottom left, the marks at 5% from the right edge at the top and the bottom. All of it, and the sizes, change in `build.params` of `../manifest.json`.
