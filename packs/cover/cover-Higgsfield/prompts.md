# Prompts (cover kind)

Prompts for models are in English; the notes around them say when to use them. Variables are written `{VARIABLE}`. The base-photo look parameters are in `tokens/photo-look.json`; the English blocks below are their text form.

## Group 0: shared rules

- **Split of work:** the base photo comes from the user or from **CawCut** (generate or edit); the headline, accent blocks, chips, arrows and the export are made with **VN's MCP**. VN's MCP has no AI image tool (its AI covers transitions, cut-outs, voices and captions only), so "make the base photo with VN" is not possible yet; change this line when VN adds one.
- **CawCut is an optional layer** (VN's own product: it needs a sign-in and costs credits). The manifest declares `cawcut.enabled: false` because the pack uses no generation references; the base-photo prompts below need none. A user who has a photo and does not want it edited never uses CawCut.
- Order of resources: VN presets, the user's own photo, local tools, a CawCut base image. Quote every credit step first and wait for the user's yes.
- **All headline text is typeset in VN.** A generation prompt never contains text.
- Reference covers are for comparison only: never shipped, never uploaded as a reference image (the style is carried by the text prompts).
- Ask before uploading the user's own photo to CawCut (`manifest.json` -> `vn.uploads_user_media`).

| Group | For | Use |
|---|---|---|
| 1 | the AI driving VN and CawCut | confirmation cards: layout, headline, base-photo source; the scene blueprint |
| 2 | the CawCut image model | the base photo: text-to-image (mode T) or an edit of the user's photo (mode I) |
| 3 | the AI driving VN | lay the cover out in VN, export, take the frame |
| 4 | the AI driving VN, local scripts | acceptance: photo check, 200 px phone preview, the checklist |

## Usage flow (preview first)

Lay the cover out in VN with the material at hand, look at it, and only then decide whether CawCut should make or edit the base photo. See `usage-flow.md` for the drawing.

| Step | What | Who | Credits |
|---|---|---|---|
| 0 | Confirmation cards 1 and 2: layout, headline, accent colour, base-photo source. Never decide an unanswered item for the user | the AI asks, the user answers | no |
| 1 | **VN preview:** `create_project` 16:9. The base is the user's photo; with no photo, a colour block (main-track colour clip plus `set_background`) stands in, so only layout and type are judged. Headline, bar, chip and arrow are made in VN and looked at with `preview_frames`. **To compare layouts, build each version as its own VN project** (the test cover had four: split, Originals, headline behind the subject, highlight box), export a preview of each, make a 2 x 2 picture plus a 200 px row, and pick one | VN MCP | no |
| 2 | **Assess and recommend** (table below) and quote with `--estimate` | the AI | no (a quote only) |
| 3 | CawCut runs only after the user agrees. Prompts from group 2, **always with the NO_TEXT block** | CawCut | yes |
| 4 | Download the result into the VN inbox, `replace_media` over the stand-in, leave the text layers, redo the crop (untested) | VN MCP | no |
| 5 | Export, take the still, check at 200 px (group 4) | VN + local | no |

**How step 2 recommends** (from what the preview shows):

| Situation | Recommendation | Why |
|---|---|---|
| The face is large enough (at least 35% of the frame height), eyes in the upper third, one side free for the headline, lower-right empty, expression fits the layout | **P: VN only** | the layout can be tuned in VN: crop, scale, adjust, filters, blurred background |
| F (host reaction) and a clear portrait | **try VN's cut-out first:** `set_cutout_image method quick` (local, free, checked on one portrait; VN's AI cut-out costs credits, ask), on a solid colour block | a deep red, black or blue backdrop needs no generation (the swap is untested) |
| C (clean proof) and the user has a product shot, logo or UI screenshot | **P: VN only** | the clean backdrop and the elements are the user's material; blocks and text are VN's |
| A photo exists, but scene, light, pose or expression is wrong, or it must go into an impossible scene (B2, D, the "after" of A) | **I: CawCut image-to-image** | this is what mode I is for; the photo is uploaded, ask first |
| No photo, and the layout needs a scene or a person (A, B, D, E, F) | **T: CawCut text-to-image** | VN cannot generate |
| Only a small element is missing (a background, a prop) | ask the user if they can supply it | save a credit step when possible |

Give one recommendation with one reason and the `--estimate` price. After the user refuses once, do not recommend a paid option again unless they ask.

**Hard rule, no text in the photo:** every generation prompt carries the NO_TEXT block. If a result has any letter, number, logo or watermark, it fails, does not go into VN, and counts as one of the at most 2 regenerations. Text, labels, chips and tool logos are added in VN.

## Group 1: confirmation cards

Ask twice before starting, stop and wait for the answer each time. Never decide an unanswered item for the user.

Card 1: layout (A split / B sunlit / C clean proof / D cinematic or Originals / E documentary quote / F host reaction), headline (1 to 3 words, 5 at most), an optional chip text (up to 3 words, such as SHORT FILM / EP.1 / NEW), the accent colour (default lime `#D2FD02`, or the user's brand colour), whether tool icon tiles and a brand tile are wanted (the user supplies the logos), and the **base-photo mode**:

- **P use my photo** (no generation, no credits, no upload);
- **I edit my photo** (it is uploaded to CawCut, the person is kept, light, background and expression change, credits);
- **T text-to-image** (no photo, credits).

Card 2: a five-line scene blueprint in plain words: 1 subject and expression, 2 scene and light, 3 layout and where the headline sits, 4 where the accent goes, 5 base-photo mode, model and expected credits. Start generating or laying out only after the user confirms.

```text
You are preparing a 16:9 YouTube cover in the "acid-lime close-up" style.
Ask the user, in two separate steps, and wait for each answer:
1) archetype {A|B|C|D|E|F}; main headline (1 to 3 words, max 5); optional label chip (max 3 words); accent colour (default #D2FD02); tool icons and brand tile (the user supplies logos);
   base-photo mode {P use my photo | I edit my photo with AI (uploads it, costs credits) | T text-to-image (costs credits)}.
2) a five-line plain-language scene blueprint: subject and expression; setting and light; layout and where the headline sits;
   where the single lime accent goes; base-photo mode, model and expected credits.
Never decide an unanswered item yourself. All text on the cover is typeset in VN, never generated.
```

## Group 2: the base photo (CawCut)

### 2.0 How to call it

Follow the CawCut workflow skill and its gates. Credit and upload steps: quote first, then wait for the user's yes.

| Mode | CawCut capability | Input | Command shape |
|---|---|---|---|
| T text-to-image | `text-to-image` | the prompt only | `cawcut workflow quick "<prompt>" --capability text-to-image --model <id> --param ratio=16:9 --param resolution=2K --param quality=medium --estimate --json` |
| I image-to-image | `image-to-image` | the user's photo (`cawcut asset upload` gives an `asset_id`) plus the prompt | `cawcut workflow quick "<prompt with {{Image 1}}>" --capability image-to-image --model <id> --image <asset_id> --param ratio=16:9 --estimate --json` |

- `--estimate` returns a `workflow_id` and the credits. Tell the user the model, the settings (ratio, resolution, quality, count) and the credits; after a yes, `cawcut workflow run <id> --wait --json`. An image task finishes in one round.
- Refer to an input image with the token `{{Image 1}}`, never "the first image".
- Download the result into a place VN can read (its inbox) and add it with `add_clips`; do not upload CawCut's cloud assets again. The cover's other files never contain `workflow_id`, `asset_id` or signed links; those go in a git-ignored `local.json`.
- Models (checked 2026-12-04 with `cawcut workflow nodes`; credits are a range, the `--estimate` price rules):

| Model | Text-to-image | Image-to-image | Note |
|---|---|---|---|
| `gpt-image-2.5-sunburst` (CLI default) | 0.6 to 111 | 1.7 to 131.3 | ratio 16:9 by default; quality low to max sets the price; start at medium for a photographic feel [inferred, untested] |
| `gemini-nano-banana-2.1` | 7 to 16 | 7.4 to 21.6 | up to 14 reference images for editing |
| `Flux 2 Pro` | 5 | not checked | described as realistic for products and ads [inferred] |
| `dola-seedream-5-5-261028` (Seedream 5.5) | 4 to 6 | 5.3 to 19 | up to 10 reference images |

- Which model gives the closest candid skin texture is untested: run the default model once for one image; if it is not right, try another (each change needs a new quote). At most 2 regenerations per cover, then ask the user.

### 2.1 Shared blocks (add all three to every prompt)

```text
[PHOTO_LOOK]
Candid close-up, 24mm lens look, subject about 0.5 to 1 m from the camera, eyes to camera with the eye line in the upper third of the frame.
{EXPRESSION_LINE}. One motivated light source with natural falloff, real shadows on one side of the face.
Shallow depth of field, background softly out of focus. Real skin texture with pores, flyaway hair and a little film grain, no plastic smoothing.
Slightly imperfect framing: part of the head or a prop may touch the frame edge. Natural colours.

[SAFE_ZONES]
16:9. Keep the lower-right corner (about 18% of the width and 14% of the height) empty and low-detail.
Keep the {TEXT_SIDE} area calm, evenly lit and free of faces and busy edges, so a headline can sit there.

[NO_TEXT]
No text, no letters, no numbers, no logos, no signs, no watermark, no captions, no UI.
```

`{EXPRESSION_LINE}` is one of two (source 2: tutorial covers are exaggerated, Originals and quote covers restrained):

```text
EXPRESSIVE (families B, C, F): wide-eyed shock, mouth open, raised eyebrows, or a big genuine laugh; direct eye contact; a dramatic pose such as reaching a hand toward the camera, pointing, or floating.
RESTRAINED (families D, E): serious or quiet, eyes to camera or just off it; skin looks lived-in (sweat, dust, rain); no smile.
```

### 2.2 Mode T: text-to-image by layout

Variables: `{SUBJECT}`, `{EXPRESSION}`, `{SETTING}`, `{PROP}`, `{TEXT_SIDE}` (left or right). Append the three blocks of 2.1 to each.

```text
[A: split, run twice with the same text except the BEFORE / AFTER lines; framing words must be identical]
Front-facing close-up of {SUBJECT}, face centred, camera at eye height, shoulders in frame.
BEFORE: {EXPRESSION_BEFORE: tired, flat}, dull grey wall, flat overhead light, desaturated, unflattering.
AFTER: the same person, same pose, same camera position and framing, {EXPRESSION_AFTER: confident}, warm key light, shallow depth of field, clean modern setting with bokeh.
(Prefer mode I for A so the AFTER is edited from the BEFORE; two text-only runs rarely give the same face.)

[B: sunlit editorial]
{SUBJECT} looking toward the camera, interacting with {PROP}, bright natural daylight, open sky or window light,
wide candid feel, the {TEXT_SIDE} third of the frame is open sky or plain wall for a headline.

[C: white studio proof]
{SUBJECT} on a clean seamless {BACKDROP: white | dark studio} background, soft even light, holding {PRODUCT},
subject on the right half, empty space on the left, a clear spot next to the product for a small proof element.

[B2: sunlit with a dramatic pose]
{SUBJECT} floating or flying in a bright saturated blue sky with soft clouds, {POSE: arms out | reaching toward the camera | lying on a prop}, {EXPRESSION_LINE: expressive},
the top third is open sky for a headline.

[F: host reaction]
{SUBJECT} large on the {FACE_SIDE} of the frame, face about 50% of the frame height, {EXPRESSION_LINE: expressive}, {POSE},
on a {BACKDROP: deep red | near-black | saturated blue} studio backdrop with a rim light, the {TEXT_SIDE} side and the top left are clean for a huge headline.

[D: cinematic spectacle]
Film still, {SUBJECT} with {CREATURE_OR_VEHICLE}, {SETTING}, dramatic motivated light with atmosphere (dust, smoke, snow or neon rain),
shallow depth of field, subject on the right of centre, the lower-left is darker and calm for a title, the upper-right corner is calm.

[E: documentary quote]
Quiet close-up portrait of {SUBJECT}, very dark background, soft window light from one side, honest expression,
face large in the right third and slightly cut by the right edge, the left half is dark and empty.
```

### 2.3 Mode I: edit the user's photo (`{{Image 1}}` is the user's photo)

```text
[I-GENERAL: recompose and relight, keep the person]
Use {{Image 1}} as the reference for the person: keep the same face, hair, age, skin tone and clothing exactly.
Recompose to 16:9 as a candid close-up. Change only: {CHANGES: background / light / expression / crop}.
Place the face in the {FACE_SIDE} part of the frame with the eyes in the upper third; leave the {TEXT_SIDE} side calm and uncluttered.
[then append PHOTO_LOOK, SAFE_ZONES, NO_TEXT from 2.1]

[I-A: AFTER half from the BEFORE photo]
Use {{Image 1}} as the BEFORE. Produce the AFTER: the same person, same pose, same camera position and framing as {{Image 1}},
{EXPRESSION_AFTER: confident}, warm key light, shallow depth of field, clean modern background. Do not change the face shape, hairstyle or clothes.

[I-F: host reaction from the user's photo]
Use {{Image 1}} as the person. Keep their face and hair. Recompose as a large close-up on the {FACE_SIDE} of a 16:9 frame, {EXPRESSION_LINE: expressive},
{POSE}, on a {BACKDROP} backdrop with a rim light. Leave the {TEXT_SIDE} side and the top left clean for a headline.

[I-B2: put the person into an impossible bright scene]
Use {{Image 1}} as the person. Keep their face and hair. Place them {SCENE: floating in a blue sky above a cliff | on a floating slab | between two animals}, {POSE}, {EXPRESSION_LINE: expressive}.
Leave the top third open for a headline.

[I-D: put the person into a film-still scene]
Use {{Image 1}} as the person. Keep their face and hair. Put them in {SETTING} with {CREATURE_OR_VEHICLE}, dramatic light and atmosphere, subject on the right of centre, lower-left dark and calm.

[I-C: clean studio proof from the user's photo]
Use {{Image 1}} as the person. Keep their face, hair, age, skin tone and clothing exactly.
Place them on a clean seamless {BACKDROP: white | dark studio} background with soft even light, {EXPRESSION_LINE: expressive}, {POSE: holding up one hand | pointing at the empty side},
subject on the right half, the left half empty and calm for a headline, and a clear spot beside the subject where a proof element (product shot, UI card, chart or tool icons) will be added in VN.
Do not draw any product, screen, chart, logo or icon: those come from the user's files and are placed in VN.
[then append PHOTO_LOOK, SAFE_ZONES, NO_TEXT from 2.1]
(Optional, only if the user supplies an unbranded product photo: add it as {{Image 2}} with "Use {{Image 2}} as the product, keep its shape and colours exactly, no text or logo on it, held by the person". A product with printed branding conflicts with NO_TEXT, so add its logo in VN instead.)

[I-E: documentary quote portrait from the user's photo]
Use {{Image 1}} as the person. Keep their face, hair, age and skin tone exactly. Recompose as a quiet close-up portrait on a very dark background,
soft window light from one side, honest restrained expression, eyes to camera or just off it, no smile,
face large in the right third and slightly cut by the right edge, the left half dark and empty for a quote.
[then append PHOTO_LOOK (RESTRAINED expression line), SAFE_ZONES, NO_TEXT from 2.1]
```

- I-C and I-E are written from the layout descriptions and have never been run on a model; E has only one real sample, so I-E is the least reliable.
- Most real covers of the channel put the same person into different scenes, so mode I is the main use and mode T the substitute when there is no photo.
- Tool logos (YouTube, ChatGPT and so on) and the brand tile are never drawn by the model: every prompt says "no logos" and the user's logo files are placed in VN.
- The biggest risk of editing is that the person no longer looks like them: only the user's yes counts, at most 2 regenerations, and never write a prompt that changes the face noticeably (age, face shape).
- Only the user's own photo goes in as `{{Image N}}`; never a reference cover.

### 2.4 A small scene library (starting points for `{SETTING}` / `{PROP}`, our own wording)

- D: `a flooded city street at night with neon reflections`, `a snowy mountain ridge at dawn with drifting snow`, `an abandoned workshop with shafts of dusty light`.
- B: `a rooftop under a clear blue sky`, `a bright home studio next to a big window`.
- C: `a white seamless studio`, `a dark studio with a single soft key light`.
- E: `a quiet workshop interior, one window, dark walls`.

## Group 3: lay the cover out in VN (the AI driving VN)

Variables: `{BASE_PHOTO}`, `{HEADLINE}`, `{ARCHETYPE}`, `{CHIP_TEXT}`, `{ACCENT}` (default `#D2FD02`; "lime" below means it), `{TITLE_FONT}` (see `tokens/fonts.json`).

```text
Build the cover in VN, using the ratios in layouts/layouts.json for {ARCHETYPE} as starting values.
1. create_project with aspectRatio 16:9; add {BASE_PHOTO} as the main clip, scaleMode fill (crop, never cut the file).
   For archetype A use one shared source twice with two crops, or the BEFORE and AFTER images side by side.
2. Headline: add_text, font {TITLE_FONT}, textCase upper, white (black on bright covers), negative lineSpacing, anchored per the layout.
   A lime word is a separate add_text in #D2FD02 placed next to the white one.
3. Accent: pick ONE or TWO of: vertical bar (add_overlay color #D2FD02), highlight box (add_text backgroundColor #D2FD02 with black text), chip.
4. Optional: white Arrow sticker, handwritten label (DancingScript-Regular), label chip {CHIP_TEXT}:
   outline chip (SHORT FILM / FEATURE FILM) = add_text with a border, filled chip (EP.1 / BTS / NEW) = add_text backgroundColor lime, white, yellow or #FD4949.
   Tool icon tiles and the brand tile are the user's logo files added with add_overlay (rounded with set_mask, untested); never draw logos.
   For archetype D / Originals use the ratios in layouts.json -> originals_template: bar x 0.040 to 0.050, title left 0.081, bottom 0.92, one-line cap height 0.127.
5. After every step run preview_frames and look. Keep the lowest-right 18% x 14% of the frame empty.
   Calibration (BebasNeueBold, 16:9 canvas; starting values, measure and adjust): cap height about 0.0033 x fontSize of the frame height;
   character width about 0.043 x frame width at fontSize 46 (scale with fontSize); text x is the CENTRE of the text box, so for left-aligned text x = left margin + text width / 2.
   White text over a busy background: shadowColor #000000B3, shadowBlur 30.
   Highlight box: add_text with a space on each side, backgroundColor lime, color #000000; the box extends about 0.03 of the frame width past the text on each side, so shift its x left by that much to keep the left edges aligned.
   Headline of 5-6 words: split into a small label (HOW TO, fontSize 18-34) plus a 3-4 word big headline.
   If the subject is centred and no side is clear, crop the clip to 75% (crop {x:0,y:0,width:0.75,height:0.75}) to push the subject right instead of moving the text.
6. If the headline must sit behind the subject, say that it needs a cut-out and ask first; do not fake it.
   Recipe (verified on one image): add_overlay the same image, set_cutout_image method quick (local, free; any other method may cost credits),
   then add_text with track overlay on a layer BELOW that overlay, headline fontSize about 90 (cap height about 30% of the frame height).
   Preview after every x change and move the text until the lime word is fully readable (a letter hidden by the subject is a failure).
7. Export with export_project, then extract_frame to a PNG in the outbox. Report anything VN could not do plainly.
To compare layouts, build each version in its own VN project (list_projects first: the free plan has a project limit), preview all, then export only the one the user picks.
Stop for the user after step 2 (rough layout) and before export.
```

## Group 4: acceptance

```text
0. Base photo, before layout (look at it, then say which items were only looked at):
   - no letters, numbers, logos or watermark anywhere in the image;
   - lower-right 18% x 14% is empty and low-detail;
   - the headline side is calm and evenly lit;
   - eyes in the upper half, expression honest, skin has texture, no extra fingers or warped teeth;
   - archetype A: the two halves share pose, camera and framing;
   - a user's own portrait (mode I): the user confirms the person still looks like them.
1. Make a 200 px wide copy of the final PNG, paste a "12:34" duration badge in the lower-right corner, and look at it.
2. Tick every item in the style-card checklist; list the ones that fail and what would fix them.
3. If the user has a reference cover of the same layout of their own, compare against it (look only; never copy its content).
4. Report which checks were measured and which were only looked at.
```

## Known limits

- VN's MCP has no AI image generation; the base photo can only come from CawCut (sign-in, credits). VN cannot make the photo look. The headline behind the subject needs the `quick` cut-out (checked on one image); rounded chips, `replace_media` and the still export are untried.
- The base-photo prompts (2.1 to 2.4) were written back from the 87 reference covers and a pasted skill description and have **never been run on a model**; which model gives the closest texture is untested (see `unrecovered.json`).
- The style is carried by text prompts, with no reference cover uploaded; whether text prompts give the candid skin texture reliably is only known after the first run.
- A VN text item has one colour, so a recoloured word is a second item. VN exports mp4, so a still needs one more step.
