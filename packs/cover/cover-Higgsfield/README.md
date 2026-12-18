# Style pack cover-Higgsfield

> Higgsfield-style 16:9 YouTube covers: a full-bleed frame with a large person or a cinematic still on one side and a huge 1 to 3 word headline on the other, in a brand accent colour (acid lime `#D2FD02` by default). Series use a fixed template: a vertical bar and title bottom-left, a brand tile top-left, a label top-right. Kind: cover (a still, not a video). Two reference sources: a gallery of 21 covers and 66 channel thumbnails, not shipped.

## Read first

| File | What it holds |
|---|---|
| [style-card.md](style-card.md) | the style card: core vs adjustable, six layouts, how to make it in VN, checklist |
| [layouts/layouts.json](layouts/layouts.json) | the layouts as ratios of the frame (usable as VN overlay frames) |
| [tokens/](tokens/) | `tokens.json` (checked) and longer notes: colours, fonts with VN presets, type scale and margins, the base-photo look |
| [prompts.md](prompts.md) | confirmation cards, base-photo prompts (text-to-image and image-to-image), VN layout prompt, acceptance |
| [usage-flow.md](usage-flow.md), [usage-flow.svg](usage-flow.svg) | the usage flow: steps, how to advise, stop points |
| [reusable/vn-presets.json](reusable/vn-presets.json) | VN font and arrow sticker candidates, and what the user must supply |
| [checklist.json](checklist.json), [feasibility.json](feasibility.json), [unrecovered.json](unrecovered.json), [verification.json](verification.json) | acceptance items, what VN can and cannot do, open questions, the one test run |
| [manifest.json](manifest.json) | the asset index, cost and privacy declarations, the replaceable inputs |

## How to use

Tell the agent: "Make a cover with cover-Higgsfield, layout {A to F}, headline {1 to 3 words}, my photo is at {path} (or say there is none)." Then:

1. The agent lays the cover out in VN with your photo (or a plain colour block), so the headline, bar, chip and arrow are all made in VN, at no cost.
2. The agent looks at the preview and suggests whether CawCut should make or edit the base photo, with a price and a reason; it runs only after your yes.
3. A generated image has no text in it; it replaces the stand-in in the same project, and the cover is exported.

## Rules of use

1. The reference covers are for analysis and comparison only; none is shipped, and no person, title or logo of them goes into a cover.
2. Only the user's own photos and logos, and this pack's VN presets, go into a cover.
3. Order of resources: VN presets, the user's own photo, local tools, a CawCut base image. Quote every credit step with `--estimate` and wait for a yes.
4. The headline is always typeset in VN; an image model never renders text.
5. Ask before uploading the user's portrait for an edit.
6. CawCut is optional (it needs a sign-in and costs credits); without it the pack still works with the user's own photo.

## Status

- Version 0.4. Spec 2.1, kind `cover`.
- Not done: a finished cover from a user photo or a CawCut image, a cold-start run, the exported still. `verification.json` records one partial run (four layouts of one photo, preview and a 200 px check, VN only).
- Open questions are in [unrecovered.json](unrecovered.json).
