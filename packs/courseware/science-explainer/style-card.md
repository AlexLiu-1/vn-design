# Style card: science-explainer

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
This pack was designed by its authors, not copied from a reference, so its values
are design decisions marked [chosen].

The data files are the source for tokens (`tokens/tokens.json`), rules
(`rules.json`), how VN makes each effect (`feasibility.json`), acceptance
(`checklist.json`) and open questions (`unrecovered.json`). This card explains
the choices; it does not repeat the values.

## 0. When to use

- **Fits:** a short talk that explains one idea in a few steps: a science topic, how something works, a lesson of
  a few minutes, narrated by you.
- **Needs:** an outline, a script of one to four sentences for each page, and a narration (your recording, or
  VN's voice reading the text).
- **Does not fit:** anything that needs charts, formulas, animation inside a page or several voices; a video of
  a person talking (use a clip-slicing pack).
- **In one line:** one page for each step of the script, timed by the narration, with a title and captions.

**Core style (must keep)**

The rules are in `rules.json` (R1 to R5). In short: one point for each page, the time of every page comes from
the narration, and the captions are the narration word for word. The pages follow the voice, not the other way
round.

**Adjustable**

- The colour of a card, the size, place and line width of the titles, the size and place of the captions.
- Pictures for the pages that need them.

## 1. Design tokens

See `tokens/tokens.json`. The titles are the accent #FFD400, a warm yellow that stays readable on navy, with a thin black (#000000) outline so that they also read over a picture; the
captions are white (#FFFFFF) with a black (#000000) outline; the cards are navy so that a picture or a title
stands out; the title font Montserrat is a plain geometric face. The VN font is chosen with the user and recorded
in `reusable/vn-presets.json` as `title_font` (empty until then). [chosen]

## 2. Media and inputs

- The script is a text file: a line `# Title` starts a page and the lines below it are what the narration says.
- The narration is your recording, or one line of text for VN's voice.
- Pictures are optional, one for a page in page order.

## 3. How to make it in VN

See `feasibility.json`. `vn-design explain sentences` lists the sentences of the script; the narration of those
sentences is timed with `analyze timing`; `explain pages` gives each page its start and end and `explain captions`
the captions. Each page is added to the main track as one clip as long as the page, its title is a text over the
page, and the captions are imported. VN has no page tool, so a page is a clip, not a slide.

## 4. Cost and privacy

- Pro resources: none. With your own recording: no credits, no uploads.
- With VN's voice: one quote, and the text goes to VN's server.
