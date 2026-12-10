# Style pack: science-explainer

An explainer video made of pages. The narration is a script read aloud, and each page of the script is a clip on
VN's main track as long as the narration of that page: a picture you give it, or a navy colour card, with the
title of the page above it and the narration's captions below. Nothing is burned into the picture.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the style: what to keep, what you can change, how VN makes it |
| [prompts.md](prompts.md) | prompts for the agent |
| [manifest.json](manifest.json) | inputs, cost and privacy declaration, build parameters |
| [rules.json](rules.json) | the rules for the script and the pages |
| [checklist.json](checklist.json) | acceptance checklist |
| [verification.json](verification.json) | the runs in VN and what they checked |

## Inputs

- `title`: the name of the project, up to 40 characters.
- `narration` (optional): your recording of the script. Free, and nothing is uploaded.
- `narration_text` (optional): the whole narration as one line, for VN's voice when there is no recording.
- `page_media` (optional): one picture per page, in page order.
- `captions` (optional): the captions from `vn-design explain captions`. Leave them out when VN's voice reads
  the text: it makes captions of its own.

## Cost and privacy

- With your own recording nothing is uploaded and no credits are spent.
- Without one, VN's voice reads the text: it sends the text to VN's server and spends credits. The agent quotes the
  price first, and the video can have only one such voice-over.

## Limits

VN has no page tool and no charts or formulas, and `set_animation` refuses a main-track clip: a page changes into
the next with a transition (a 0.6 s dissolve by default, `transition` and `transition_sec` in `build.params`). A
page could also fade, scale or slide in with `set_keyframes` (not used by this pack yet, not tried on a main-track
clip).

## Try it

`example/` holds a five-page script about how a rainbow forms, and the files the commands make from it:
`narration.json` (`explain sentences`), `timing.json`, `pages.json` (`explain pages`) and `captions.srt`
(`explain captions`), with sample inputs and the call sequences `vn-design build` generates for them.

The example narration `narration.m4a` is a placeholder, not a voice: one tone for each sentence, as long as the
sentence would take to say. It stands in for a recording so the example has a narration.

## Status

Version 0.2. One run on Windows with VN 0.7.0.287 is recorded in `verification.json` as partial: the example went through setup, rough, style and export with the placeholder narration, with and without pictures on the pages, and the exported file passed `verify-export`. VN's voice was run once (6.05 credits) and its export also passed `verify-export`; the user has not looked at the acceptance items. macOS is not checked.
