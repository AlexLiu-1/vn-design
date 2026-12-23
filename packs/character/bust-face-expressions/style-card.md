# Style card: bust-face-expressions

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
This pack comes from one build, with no second reference, so what is essential and what is accidental cannot be told apart: the numbers below are [chosen] by the pack's authors (they are the values the build used) unless marked otherwise.

The data files are the source for tokens (`tokens/tokens.json`), rules (`rules.json`), how VN makes each effect (`feasibility.json`), acceptance (`checklist.json`) and open questions (`unrecovered.json`). This card explains the choices.

## 0. When to use

- **Fits:** a short promo or a title sequence where a friendly character reacts to a series of things that pop in (here ten pieces of headwear); a stand-in character used to line up composition, expressions and head motion before live footage is made.
- **Needs:** nothing from the user but a project name. The pack has a timeline of its own; the agent writes another into the facts when the user wants other effects or timing (see `README.md`).
- **Does not fit:** a different aspect ratio (the layout is for 16:9), speech, text on screen.
- **In one line:** a fixed-camera flat bust that tilts its head and changes expression for each effect that pops in.

**Core style (must keep)**

A fixed camera on a head-and-shoulders character, centred, with about a third of the picture free above the head for the headwear. Each effect: the headwear pops in, a reaction expression, a held expression, a tilt, back to straight. Small tilts only (7 degrees at most) and a still body. Expressions switch instantly, never fade. Flat colour: no gradients, no text, no snow.

**Adjustable**

- The background colour (`--theme`), and the character's colours in the SVG files.
- The number and the kind of headwear (11 pieces), each effect's length, and which expressions it uses.
- The tilt angles and the parallax amplitudes, within the rules of section 3.

If there are fewer than ten effects, keep each between 1.0 and 2.0 s and let the last one hold. An expression you do not want becomes `faceA` (the toothy smile): do not add layers.

## 1. Design tokens

See `tokens/tokens.json`. Background #1B2644 (a deep navy), hair #6B4226, skin #F2C4A3 with #E8B38F for the ears, sweater #C7322F, eye and brow ink #2E1A0F, mouth #8E2F3B and tongue #E9737F [chosen]. Accent colours of the faces and the head-wear: blush #F28B9C, heart eyes #E84A6F, star eyes #FFD86B, Santa red #C7322F, white #FFFFFF [chosen]. The themes `snow` (#DCE7F5) and `forest` (#173A2B) change only the background: the character's colours are inside its SVG files. Style: flat fills, no gradients, and no outlines except the stroked features (eyes, brows, mouth lines: 7 px for features, 8 px for brows).

## 2. Media and inputs

- The input is the project name. The canvas is 1920 x 1080 (16:9), 15 s.
- The character is three SVG layers (hair behind, body, head), the eleven faces and the eleven pieces of headwear are in `reusable/`. All are original and may ship.
- The position of the character as fractions of the canvas [chosen]: head centre about (0.5, 0.52), face centre (0.5, 0.565), neck pivot (0.5, 0.713), top of the head about y 0.31, chin about y 0.69. The body runs from y 0.637 to the bottom edge; the hair behind reaches about y 0.90.

## 3. How to make it in VN

See `feasibility.json`. Layers, from the bottom: hair behind (still), body (still), head (follows the tilt), face (one SVG for each effect, holding two expressions), headwear (pops in and follows). The background is a colour clip on the main track. Faces share one overlay row and the headwear the row above; the beard, which shows with the Santa hat, takes a row of its own.

**The eleven expressions** (`reusable/expression-*.svg`, one file each; the code is the letter in the name):

| Code | Name | Eyes | Brows | Mouth | Goes with |
|---|---|---|---|---|---|
| A | toothy smile | round dots | flat | open smile, teeth | the intro, a held ending |
| B | wink (right) | left dot, right arc | left raised | as A | a playful ending |
| C | wink (left) | left arc, right dot | right raised | as A | a playful ending |
| D | smirk | round dots | right brow high | one-sided line | frost antlers |
| L | big laugh | happy arcs | raised | wide open, tongue | Santa hat, antlers |
| S | surprise | large dots | very high | small round mouth | beard, small tree hat |
| T | tongue wink | left dot, right arc | left raised | smile line, tongue | red antlers |
| H | heart eyes | hearts | raised | open smile | headband, candy bow |
| K | blown kiss | happy arcs | slightly raised | pout with a small heart | bow |
| Y | shy | dots looking down | flat | small smile, pink cheeks | velvet bow |
| R | star eyes | yellow stars | raised | open smile | tree clips, gold antlers |

Rules: at most two expressions for an effect (the reaction, then the held one), and two neighbouring effects never open with the same reaction. Heart and star eyes belong to the drawn character: with live footage use "bright, delighted eyes" and "blissful" instead.

**Motion rules.** An effect starts at `t0` and lasts `D`; the sign `s` alternates between +1 and -1, the first being +1.

- `w1 = t0 + 0.4 D`: the reaction ends and the held expression starts; the head leans a little the other way (`-3 degrees x s`).
- `w2 = t0 + 0.72 D`: the head is at its widest tilt (`+7 degrees x s`), so the side of the headwear shows.
- `t0 + D`: straight again (0 degrees); the last keyframe of the video is 0.03 s early.
- A layer turns by the tilt about the neck pivot (960, 770) px, and moves sideways by `amp x tilt / 8` px (a fake turn of the head). The amplitudes are 26 px for the face, 15 px for the head, 11 px for headwear and 22 px for the beard.
- The headwear pops in at `t0`: opacity 0, scale 0.55, 45 px lower, turned 10 degrees extra; at `t0 + 0.25` it is at its place with the easing `back-out`.
- Moves use `cubic`. An expression switch is one picture ending as the next one starts: the reaction face is an overlay from `t0` to `w1` and the held face an overlay from `w1` to the end of the effect, both with the keyframes of the tilt.

**Changing the timeline.** The recipe reads `facts.timeline` when there is one (shape: `total_sec`, `intro`, `params`, `effects`, as `example/timeline-120bpm.json`); the effects, their number and their times all come from it, and the numbers above are `params` with these defaults. `example/timeline-as-built.json` is the same ten effects with each as long as it needs. An effect has to be long enough for its keyframes to be more than 0.05 s apart (about 0.8 s with the headwear popping in); a shorter one is refused when the stage is built.

**VN pitfalls.**
- `add_overlay` puts a new overlay on the lowest free row, so the order of adding is the order of the rows: the recipe adds the character, the faces, then the headwear, and the beard (which shows with the Santa hat) lands on its own row. After a change look at the rows with `get_project` (the summary), not with `get_items` on an SVG: it prints the whole source.
- Overlays added in one `add_overlay` call do not see the rows that same call takes: faces and headwear in one call ended in `invalid_edit` ("would run into the next clip on its track"). The recipe adds the character, the faces and the headwear in three calls; the overlays of one group are fine together.
- A face is cut at the second the expression changes: if you move an effect with `trim_clip`, move both of its faces and write their keyframes again.
- `replace_media` clears the crop: an SVG picture needs a frame of the same shape as its `viewBox`.
- Small pictures hide thin lines: check the expressions on a sheet with large cells (700 px or more), four to six at a time.
- Do not use an SVG `set` to switch a face (VN does not play it) and do not fade between expressions.

**The timeline of the template** (on a 120 BPM grid, every switch a multiple of 0.5 s; 15 s is 30 beats):

| From | Length | Effect | Reaction, then held |
|---|---|---|---|
| 0.0 | 0.5 | greeting | A |
| 0.5 | 1.5 | Santa hat | L, A |
| 2.0 | 2.0 | Santa hat and beard | S, L |
| 4.0 | 1.0 | tree hat | S, B |
| 5.0 | 1.5 | reindeer headband | H, A |
| 6.5 | 1.0 | tree clips | R, C |
| 7.5 | 1.5 | frost antlers | D, C |
| 9.0 | 1.5 | red antlers | T, L |
| 10.5 | 1.0 | velvet bow | Y, K |
| 11.5 | 1.0 | candy bow | H, B |
| 12.5 | 2.5 | gold antlers | R, L |

## 4. Cost and privacy

Free: no Pro resource, no credit step, nothing uploaded. Live footage and music made outside the pack (`prompts.md`) can cost money; that is the user's decision.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

A portrait clip was used only to choose the vocabulary of the motion (tilt, brow raise, wink). Do not copy a person, a voice or a picture from any reference into this pack, and do not put a brand or an app's interface into the character.

## 7. Open questions

See `unrecovered.json`: the second reference, other aspect ratios and a cold start from the pack alone are not done.
