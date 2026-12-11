# Style card: stickman-director-styles

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
The names, palettes and caption rules were read from the style references of the `directing-stickman-videos` skill: [measured] where the references state the value, [chosen] where they do not. The data files hold every style's items: tokens (`tokens/tokens.json`, colours named by style), rules (`rules.json`), how VN makes each effect (`feasibility.json`), acceptance (`checklist.json`) and open questions (`unrecovered.json`).

## Choosing a style

- **minimal** (B1 Minimal Hand-Drawn): a stickman explainer on near-white paper: slim black-ink figures, a few warm marker colours, one plain caption line at the foot.
- **colorful** (B2 Colorful Hand-Drawn): a stickman explainer on warm paper with colour: round-headed figures, muted coloured props, a dark caption on a small ivory label.
- **classic-light** (A1 Classic Minimalist (light)): a stickman explainer on pure white: black line figures with a hollow round head and no face, accent colours for meaning (red, blue, golden yellow), one plain caption line.
- **classic-dark** (A1 Classic Minimalist (dark)): a stickman explainer on pure black: white line figures with a hollow round head and no face, accent colours for meaning (violet, red, gold), one plain caption line.
- **whiteboard** (B9 Whiteboard Animation): a stickman explainer drawn stroke by stroke on a white board: fine black pen lines that grow one after another, a little red, one grey caption line, clean cuts between scenes.
- **pixel** (B7 Pixel Theater): a stickman story in crisp pixel art on a 320 x 180 grid: a white pixel figure with a one-pixel shadow, cream captions with a dark shadow, no CRT effects.
- **modern-studio** (A2 Modern Beanie, 2A Modern Studio Tech): a tech or methods explainer in a bright white studio: a red-beanie, yellow-shirt stickman on a pale perspective floor grid, glowing cyan glass panels and ripples, one plain dark caption line.
- **retro-tv** (B3 Retro TV): a stickman explainer on a dark field: white and grey silhouettes, white capital captions, a restrained analog-broadcast finish.

The story decides: ideas drawn in ink on white want `minimal` (soft paper) or `classic-light` (pure white, meaning-coloured accents); the same on black wants `classic-dark`; a friendly, coloured everyday story wants `colorful`; a mystery or a curious fact wants `retro-tv`; a process or an explanation that should be drawn in front of the viewer wants `whiteboard`; a game-like story wants `pixel`; a tech tutorial, an AI tool or a method wants `modern-studio`. One style for the whole video.

## What every style keeps

- A scene is a card of the style's colour with the scene's animated SVG over it, as long as the scene.
- The figures and objects move: at least one part of the figure and one object in every scene, looping.
- One caption line at a time, centred near the foot of the picture, VN's own caption items.
- Quiet music of the user's own, if any; no voice of its own (see "Limits"; `prompts.md` 4a says how to add VN's voice).

## What you may change

- The words, the length of a scene, the story, the props and the figure's poses: this is where you use judgment. Keep the style's palette, line weight and head.
- The caption size and place a little (`caption_size`, `caption_y` in the style's recipe), when a scene needs the foot of the frame.
- Music.
- Not the colours and the finish: they are the style.

## Writing an animated scene

Each scene is **one SVG file** (`scene_svgs`, one for each scene, in order) that moves by itself:

- `viewBox="0 0 1280 720"`, transparent (no background rectangle: the card of the style is behind it), under 256 KB. Shapes, paths, groups, gradients and text are drawn; scripts, links, event-driven animation and embedded video are not.
- The figure is a group of parts, each with an `id`: `head`, `trunk`, `arm-left`, `arm-right`, `leg-left`, `leg-right`; every object (lamp, desk, screen, question mark, sun) is a part too. A part that moves is a `<g>` or a `<line>` with SMIL inside it.
- Motion is SMIL, looping (`repeatCount="indefinite"`), in periods of about 0.5 to 3 s: `animateTransform` with `type="rotate"` about the joint (`values="0 cx cy;-26 cx cy;0 cx cy"`), `type="translate"` for a bob, or `animate` on an attribute (`opacity`, `y2` of a line, `r` of a circle). VN plays the SVG from the start of its overlay, so a scene's motion starts with the scene.
- At least one part of the figure and one object move in every scene, and the motion means something (a hand that types, a light that breathes, a head that tilts while thinking, a hand that waves): not motion for its own sake.

```svg
<g id="arm-right">
  <line x1="520" y1="408" x2="582" y2="430" stroke="#111" stroke-width="5" stroke-linecap="round"/>
  <animateTransform attributeName="transform" type="rotate"
                    values="0 520 408;26 520 408;0 520 408" dur="1.6s" repeatCount="indefinite"/>
</g>
```

Two styles move differently. In `whiteboard` the motion is the pen: draw every stroke as a shape with `stroke-dasharray` as long as its outline (VN's renderer does not take `pathLength`) and an animated `stroke-dashoffset` from that length to 0, one stroke after another (`begin` later each time), `fill="freeze"` so that the finished stroke stays; add a spot of colour once the pen has passed (an `opacity` animation), and let one part (a wave, a blinking cursor) loop at the end. In `pixel` the SVG has `viewBox="0 0 320 180"`, `width="1280" height="720"` and `shape-rendering="crispEdges"`; draw with one-pixel `<rect>`s on whole coordinates, and move by switching between two poses with a discrete opacity animation (`calcMode="discrete"`, 0.4 s each) or a discrete `translate`, never a smooth curve.

`example/<style>/scene-1.svg` to `scene-4.svg` are four finished scenes for each style (a lamp, a desk, a question, a goodbye); read the one of the style you chose before you write new ones.

## Limits

The motion is looped inside each scene's SVG: it does not follow the voice or other events, and the figures do not walk or turn. The pack makes no voice of its own: the reference speaks with a named TTS voice, and here the voice is the user's recording, or VN's voice added by hand (`prompts.md`, section 4a; it spends credits). Say so plainly to the user. Do not fake an effect.

## Style minimal (B1 Minimal Hand-Drawn)

Paper #FDFDFC [measured]: near-white warm paper, not pure white. Figures: slim black ink lines (about 5 px of the 1280 plane), a hollow round head, hand-drawn warm marker colours for props [measured as a description]. Caption ink #1B2A41 [chosen] (the reference names ink and navy, not the caption colour), Inter Bold, about 34 design units of a 1280 wide plane [measured]. No label, no finish.

Font: Inter [chosen]; the references use Noto Sans and a hand font.

## Style colorful (B2 Colorful Hand-Drawn)

Paper #F6EBD9 [chosen] (warm paper, no value given). Figures: dark ink lines with sparse dot eyes and a short mouth, muted but varied coloured props [measured as a description]. Caption ink #2A2F3A [chosen] on a small ivory label #FFF8E7 [chosen], about 40 design units [measured]. No finish.

Font: Inter [chosen]; the references use Noto Sans and a hand font.

## Style classic-light (A1 Classic Minimalist (light))

Paper #FFFFFF [measured]: completely flat, pure white. Figures: black line art, a hollow round head with no face, exactly two arms and two legs, one medium line weight [measured as a description]. Accents for meaning only: a vivid red, a bright electric blue and a warm golden yellow (no values given: #E03C31, #2B6CB0, #F5B700 [chosen]). No grain, gradient, shadow or glow [measured]. The reference's prompts carry no captions: the caption ink #111111 [chosen] is the pack's own, plain.

Font: Inter [chosen]; the references use Noto Sans and a hand font.

## Style classic-dark (A1 Classic Minimalist (dark))

Paper #000000 [measured]: pure black. Figures: white line art, a hollow round head with no face, two arms and two legs, one line weight [measured as a description]. Accents for meaning only: violet #8B5CF6, red #FF3B30 and gold #FFD54A [measured]. No grain, gradient, shadow or glow [measured]. The caption ink #FFFFFF [chosen] is the pack's own, plain.

Font: Inter [chosen]; the references use Noto Sans and a hand font.

## Style whiteboard (B9 Whiteboard Animation)

Paper #FFFFFF [measured]: a white canvas. Figures: organic fine black pen lines (about 2.5 px of the 1280 plane [chosen]; the reference's stroke is 1.45 px at 1280 x 720), simple round-headed stickmen, a little red and grey for emphasis [measured as a description]; strokes grow along their paths, one pen, one stroke after another, and the finished picture stays, with clean cuts between scenes [measured]. Captions #565656 [measured], one static line, no panel, outline or shadow, Inter Bold standing in for the handwriting.

Font: Inter [chosen]; the references use Noto Sans and a hand font.

## Style pixel (B7 Pixel Theater)

A 320 x 180 grid enlarged four times to 1280 x 720, nearest neighbour [measured; the reference's 6 times is 1920 x 1080]. Cards #0C101C [chosen]. Figure: white pixel lines, a round head (outline #080E1C, white inside, two black dots), a one-pixel shadow #0C101C to the right, far limbs #C7CBD2 [measured]. Captions #FFF0CC [measured] with a dark one-pixel shadow #080E1C [measured], Inter Bold standing in for the bundled bitmap alphabet; teal #71C4C0 for emphasis [measured]. No CRT or scan lines [measured].

Font: Inter [chosen]; the references use Noto Sans and a hand font.

## Style modern-studio (A2 Modern Beanie, 2A Modern Studio Tech)

Paper #FFFFFF [measured]: a pure white high-key studio with subtle light-gray perspective grid lines on the floor [measured]. The figure is the beanie stickman [measured]: a bright red smooth beanie with no pom-pom, a yellow T-shirt, simple black stick limbs and shorts, a hollow round head with at most dot eyes (red #E5383B, yellow #FFD23F, shorts #2B3A55 [chosen]). Objects are glowing cyan and electric-blue glass panels [measured as words]: cyan #19C3E6 and blue #2F6BFF [chosen], flat and translucent, with a faint wider edge as the glow. The reference asks for physical, character-driven interactions: a sneaker that taps the grid and sends out a cyan ripple, a hand that touches a glass panel, a light-pen that draws a line [measured]; never a figure standing idle, no speech bubbles or text boxes, no circuit boards [measured]. The reference's prompts carry no captions: the caption ink #1F2933 [chosen] is the pack's own, plain.

Font: Inter [chosen]; the references use Noto Sans and a hand font.

## Style retro-tv (B3 Retro TV)

Field #0B0C0E [chosen] (a dark field, no value given). Figures: white and grey silhouettes, a blank solid round head, thick limbs, props in greys [measured as a description]. Captions #F2F2F2 [chosen] in capitals, about 34 design units [measured]. A restrained analog finish [measured as a wish, no strengths given]: a vignette and a little contrast on the cards, and VN's effect Retro 04 (faint film grain, slightly darkened corners; preset `analog_fx`) over the scenes.

Font: Inter [chosen]; the references use Noto Sans and a hand font.

