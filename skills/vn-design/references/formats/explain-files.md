# Explainer files

Files of the explainer-video flow (`vn-design explain ...`, kind `courseware`). An explainer video is a script
read by one narration; each page of the script is a clip on VN's main track, as long as the narration of that
page. VN has no page (sub-project) tool, no charts or formulas and keeps one narration per project, and a main-track clip
takes no preset entrance or exit animation (`set_animation`; keyframes can fade, scale or move it), so a page is a
picture or a colour card with a title; one page changes into the next with a VN transition (a dissolve, by default).

## The script

A line that starts with `# ` is the title of a page, and the text after it, up to the next title, is what the
narration says on that page. Blank lines are ignored; the lines of a page are joined.

```markdown
# Why the sky is blue
Sunlight looks white. It holds every colour.

# What the air does
Air scatters short waves most. Blue wins.
```

A sentence ends at `.`, `?` or `!` followed by a space or the end of the text (a number such as 3.5 is not
split), or at an ideographic full stop, question mark or exclamation mark. A closing quote or bracket stays with
its sentence. An abbreviation such as "e.g." is cut too: write it out.

A script without a heading, text before the first heading, and a page without a sentence are usage errors.

## Narration and timing

`vn-design explain sentences --script script.md --out narration.json` writes `{ "narration": [...] }`, the
sentences of the whole script in reading order. Give that file to `analyze timing --narration`, so that the
sentences timed are exactly the sentences of the script (see [Analysis files](analysis-files.md)).

## pages.json

`vn-design explain pages --script script.md --timing timing.json [--tail-sec 0.5] --out pages.json` reads the file
`analyze timing --out` wrote and writes:

```json
{
  "format": "vn-design.pages/1",
  "pages": [
    { "id": "p1", "title": "Why the sky is blue", "text": "Sunlight looks white. It holds every colour.", "startSec": 0, "endSec": 6.5, "durationSec": 6.5 }
  ]
}
```

The first page starts at 0 and every other page where its first sentence starts, so the pages tile the narration
with no gap and no overlap; the last page ends `--tail-sec` (default 0.5) after the last sentence. The number of
sentences of the script and of the timing must be the same: otherwise the command fails and names both numbers.
The `pages` list goes into `facts.json` (see [Production files](production-files.md)).

## Cards without narration

A pack whose recipe makes the narration optional (`narration_audio` with `optional: true`, `music` optional, and
`span_of` for the length of the video) can also make cards: pages with a title and no voice, each as long as the
others. Write the pages as headings; a heading may stand alone, and a line of text under it is kept in `pages.json`
but a recipe does not show it.

```sh
vn-design explain pages --script cards.md --each-sec 4 --out pages.json
```

`--each-sec` takes the place of `--timing`: give one of them, not both and not neither. The pages start at 0 and each
lasts the given number of seconds (above 0, rounded to thousandths), one after another, with no tail, so
`--tail-sec` is a usage error with it. The file is the same as the one above. Record its `pages` in `facts.json`
and leave out `narration`: a recipe that does not need one asks for `pages` only. Captions and the narration are not
made; the user's own music, if any, plays under all the pages, as long as the last page ends.

## Captions

`vn-design explain captions --timing timing.json --out captions.srt [--max-chars 84]` writes one cue per
sentence. A sentence longer than `--max-chars` is split near its middle, after a comma when there is one and
else at a space, and its time is shared by the length of the pieces.
