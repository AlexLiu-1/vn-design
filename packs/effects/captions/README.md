# captions

Word-timed caption effects that VN does not have as a caption animation of its own, built from VN items over your SRT captions.

| Variant | What it shows |
|---|---|
| `underline` | plain captions with an accent bar under the word being spoken: the bar slides to the next word and hides between captions |
| `marker` | a highlighter swipe behind the keyword of each caption as it is spoken (the longest word, or the keywords you give) |
| `redact` | each caption starts blacked out and shows word by word, a black bar covering what is still hidden |
| `dim-progress` | each caption sits dimmed and each word brightens as it is spoken and stays bright |
| `stamp` | the keyword of each caption is stamped over in red: a tilted red copy and a rounded red frame slam down as it is spoken |
| `drop` | each word falls into its place from above and bounces as it is spoken; the phrase drops out at the caption's end |
| `emoji` | an emoji pops up above a chosen word as it is spoken and stays until the caption ends |
| `speaker` | dialogue captions in each speaker's colour, dim until each word is spoken (captions written as `Name: words`) |
| `weight` | the words sit in a light weight; a heavy copy of the word being spoken swells over it and goes back as the voice moves on |
| `slice` | each word is uncovered by its top half from the left and its bottom half from the right and locks together as it is spoken |
| `blur-in` | each word resolves out of a soft blur as it is spoken (a wide soft glow around a faint word tightens into the sharp word) |
| `stack` | kinetic captions stacked two words a line, the keyword of each caption large, in the accent, on a line of its own |
| `teleprompter` | the transcript scrolls through the middle of the picture, the caption being spoken centred and the lines before and after it dimmed |
| `timeline` | the words sit on a strip where a second is a fixed width, so a pause shows as a gap; the strip slides left under a fixed playhead and the word under it lights |
| `karaoke` | each word fills with the accent colour from left to right through the time it is spoken |

Effects that VN has of its own (a highlighted word, a box behind the word, words that pop or type out) are VN caption styles and text animations: use them through VN MCP directly. `feasibility.json` lists every effect of the reference category and where each one stands.

## Inputs

- `captions`: an SRT file, one short line a caption.
- `accent` (optional): the accent colour (the bar, the highlighter, the karaoke fill).
- `page_color` (optional): the colour behind the captions.

Before the build, place and time the words with `vn-design captions words` and give its result as `facts.timeline` (see `prompts.md`).

## Rules

1. Output uses only VN items and the user's captions; nothing is generated and nothing is uploaded.
2. A caption takes one line.
