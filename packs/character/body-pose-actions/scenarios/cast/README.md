# Cast of characters (cast)

The same skeleton, actions and cameras, with a different **person**: 3 men, 3 women, 1 boy and 1 girl, told apart by hair, clothes and build. The character data is in `reusable/cast.json`, the drawing is in `engine/look.py`, and choosing a character and switching it from shot to shot is in `engine/cast.py`.

![Cast line-up: flat](boards/cast-flat.png)

The line-ups of the other styles are in the same directory: `cast-outline`, `cast-skeleton`, `cast-tube`, `cast-greybox` and `cast-pillar` (`.png` and `.svg`).

| id | Who | What tells them apart (flat / outline) | Build (relative to man_1) |
|---|---|---|---|
| `man_1` (default) | Man 1 | Curly dark-brown hair, red T-shirt, blue trousers (outline: blue T-shirt, brown trousers) - **the original figure, not changed at all** | 1.00 |
| `man_2` | Man 2 | Shaved head + short beard + black-framed glasses, green top, grey trousers, darker skin | 1.00 |
| `man_3` | Man 3 | White baseball cap (blue in outline), orange-yellow top, blue sports shorts | height 1.05, width 1.14 |
| `woman_1` | Woman 1 | Long black hair worn down with a fringe, light purple top, beige trousers | height 0.95, narrow 0.90 |
| `woman_2` | Woman 2 | Chestnut high ponytail, coral-red top, purple leggings, darker skin | height 0.96, narrow 0.88 |
| `woman_3` | Woman 3 | Blonde chin-length bob + fringe, teal top, raspberry knee-length skirt, bare legs | height 0.95, narrow 0.90 |
| `boy` | Boy (about 7) | Short spiky black hair, sky-blue T-shirt, khaki shorts | height 0.62, head x1.32 |
| `girl` | Girl (about 6) | Black pigtails + pink bows, short pink dress, bare legs | height 0.58, head x1.34 |

## Choosing a character

Write `"character": "woman_2"` at the top level of the timeline, or in one shot (the character can change from shot to shot within one film); without it the character is `man_1`. The command line `--character woman_2` overrides the top-level value:

```bash
python3 -m engine.build my-timeline.json out/ --style outline --character girl
python3 -m engine.sheet walk --out sheets/ --style flat --character woman_3
python3 -m engine.cast --style flat --out boards/        # the line-up picture (front + side)
python3 -m engine.cast --list                            # every id with a one-line description
```

`script.md` gets one more line, **Character: ...**, for every shot: the look of that character, which can go straight into a video prompt as `{{character description}}`. `shots[].character` in `plan.json` records who is in each shot.

## The build is real, not a rescale

`body.height` scales every bone length, `body.head` enlarges the head on top of that, and `body.width` scales the shoulder width, the hip width and the stroke widths (`engine/look.py`). So the stride, the running cadence, the height of the chair to sit on and the reach of the hands all follow the build (stride: boy 0.61, girl 0.57, women 0.95-0.96, man 3 is 1.05, all relative to a man = 1). `x1` and `dur` in the timeline do not need to change: the engine solves the cadence from each character's own leg length, and the feet do not slide.

## How they look in the six drawing styles

| Style | What tells them apart |
|---|---|
| flat, outline | Hair (curly / shaved head + beard + glasses / baseball cap / long hair / high ponytail / bob / spiky / pigtails), top, trousers or skirt, shorts, skin colour, build; the colours of the far-side limbs are darkened automatically from the near-side colours |
| greybox | A box doll in the grey room: each character has one body colour of its own (man_1 pink, man_2 mustard yellow, the others take the colour of their top), and the build changes the width of the boxes; no hair or clothes are drawn |
| pillar | One long box per person, in the same body colour as greybox; the build changes the height of the column, and nothing else tells the characters apart (no hair, clothes or limbs) |
| skeleton | Stays a white skeleton on black: only the build (bone length, head size), the outline of the hair, the ring of the glasses and the outline of the skirt; no colour |
| tube | No hair or clothing styles: told apart by the head shape, the torso shape, accessories and one main colour, see the table below |

## The 8 characters in the tube style

The tube style has no hair; the characters are told apart by **the shape of the head, the shape of the torso, one or two accessories and one main colour** (the `tube` block of each character in `reusable/cast.json`; the character description in `script.md` also switches to the `tube_desc` of the tube style):

| Character | How it looks in tube |
|---|---|
| man_1 | The grey round-tube figure (as in reference picture 1): a round grey head with two small black dot eyes, no hands and no shoes |
| man_2 | A black top hat (pink hat band), a black rectangular suit torso, a small yellow tie, dark grey tube legs |
| man_3 | Tall, a mustard-yellow rectangular top torso, carrying a small blue-grey backpack |
| woman_1 | A coral-red bow + a coral-red trapezoid dress (to the knee) |
| woman_2 | A white round head, a purple bow, a purple rectangular top |
| woman_3 | A sky-blue bow + a sky-blue ankle-length trapezoid long skirt |
| boy | An all-white figure: a white square head (the top right corner folded over like a sticky note), carrying a small grey school bag (reference pictures 2 and 4) |
| girl | A white round head, a pink bow, a pink trapezoid dress (reference picture 3) |

## Sample `16s/`

8 shots, 16.2 seconds, one shot for each person: 6 walks (2 s) + 2 runs (2.1 s), side tracking. The pack ships `timeline.json` only; build it with `python3 -m engine.build scenarios/cast/16s/timeline.json OUT/ --style flat|outline|skeleton|tube` (add `--video` for the reference video). There are no warnings: every cadence falls inside the allowed range of the walk / run.

## Limits (read this first)

- **Only one person at a time in a timeline**: the character can change between shots, but two characters cannot be on screen in the same shot (a mother walking with a child cannot be done yet).
- **The numbers of the parkour, car show and desk scenarios were calibrated for man_1**: other characters go through the same engine checks and raise warnings. Measured: the parkour sample with the boy has hands that cannot reach the top of the obstacle (28-36 px short) and a run-up stride that does not fit (0.8x); the 20 s car show sample has no warnings with woman_1 / woman_3 / girl, and man_3 has two car-touch deviations of 3 px; the 8.5 s desk sample has no warnings with woman_2 / man_2 / boy. **To make a child do parkour, adjust the obstacle heights and `x0/x1` first**.
- A hand-held cup or phone does not scale with the build (a boy holding a cup looks larger).
- Hair, glasses and beard are drawn separately for the side, front and back views; `curly` (the original drawing of man_1) is a bunch of curls in outline and a dark circle in flat.
- Skin colour has only three shades (light / medium / dark) and no further features; for anything else, edit `reusable/cast.json` (all colours are 6-digit hex).
