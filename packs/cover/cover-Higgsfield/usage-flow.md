# cover-Higgsfield usage flow

Principle: preview first, all text is typeset in VN, and any generated image contains no text at all.

![Usage flow](usage-flow.svg)

Teal is VN's MCP (free), purple is CawCut (costs credits), grey is the AI checking with the user.

## Step by step

| Step | What happens | Who | Credits |
|---|---|---|---|
| 0 | Cards 1 and 2: layout, headline, accent colour, base-image source (photo or none). Unanswered items are never decided for the user | the AI asks, the user answers | no |
| 1 | VN preview: create a 16:9 project, use the user's photo (or a colour block as a stand-in), typeset headline, chip and bar in VN, look with `preview_frames`. To compare layouts, one VN project per version | VN MCP | no |
| 2 | Assess and give one recommendation with an `--estimate` price | the AI | no |
| 3 | CawCut runs only after the user agrees; prompts come from `prompts.md` group 2 and must include the NO_TEXT block | CawCut | yes |
| 4 | Download the result into the inbox, `replace_media` over the stand-in, text layers untouched, redo the crop (untested) | VN MCP | no |
| 5 | `export_project` to mp4, `extract_frame` to PNG; make a 200 px wide copy with a duration badge; tick the checklist | VN + local | no |

## How step 2 recommends

| Situation | Advice |
|---|---|
| Face at least 35% of the frame height, eyes in the upper third, one side free for the headline, lower right empty | **P: VN only** |
| Layout F with a clear portrait | try VN's `quick` cut-out on a solid background first (local, free) |
| Layout C with product shots, logos or UI screenshots | **P: VN only** |
| A photo, but scene, light, pose or expression is wrong, or it must go into an impossible scene | **I: CawCut photo edit** (the photo is uploaded; ask first) |
| No photo, and the layout needs a scene or a person | **T: CawCut text-to-image** |
| Only a small element is missing | ask whether the user can supply it |

After one refusal, stop recommending paid options unless the user asks.

## Stop points

1. The two confirmation cards in step 0: wait for the answers.
2. After the rough layout: wait for the user to look.
3. Before any step that spends credits or uploads the user's photo: wait for approval.
4. Before export: wait for confirmation.

## VN layout notes

The numbers (font size, character width, text x, shadow, highlight box, crop, cut-out recipe) are in `style-card.md` section 3 and 3.1; `prompts.md` group 3 turns them into steps.

## Known limits

VN's MCP has no AI image generation; rounded chips, `replace_media` and the still export are not verified yet; the base-image prompts have never been run on a model.
