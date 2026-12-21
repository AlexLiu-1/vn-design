# logo-stings

Short stings that animate your own logo picture and a few words, built from VN items and animated SVG. They are inspired by the logo-stings category of an open-source library: the same kinds of sting and the same order of motion, with our own shapes, colours and words (on the theme of making a video with VN MCP). `feasibility.json` says where VN could not do an element exactly.

| Variant | What it shows |
|---|---|
| `spotlight` | A warm-white spotlight searches the dark, overshoots, lands on your logo and the house lights come up; your logo and name light up with it |
| `anamorphic-flare` | A glint stretches into a lens streak that sweeps the frame and wipes your logo in behind it, leaving a faint line. |
| `neon-sign` | Your logo, name and tagline light up like a neon sign: each tube stutters on, the sign buzzes off once and holds lit with a glow. |
| `inflate` | Your logo puffs up like a balloon toy, rings out with a glossy shine and a star, then the name slides out. |
| `snap-click` | your logo splits into two halves that slam together at a seam with a spark and a small bounce, then the name pops in and the tagline types out under it |
| `bounce-logo` | the wordmark and your logo bounce off the frame edges, changing colour on each hit, land in corners, bloom, then settle as a lockup with a line |
| `collab-lockup` | two logos glide in with light trails, a lemon x drops between them, a rule draws, the name and tagline rise under a glowing arc |
| `introducing` | An eyebrow settles and lifts, the name lands under a sweep of light beside your logo, and a tagline rises word by word. |
| `spell-out` | The letters of your name drop in one at a time with hyphens between them, close up into the word, and your logo and a tagline settle around it. |
| `title-converge` | The letters of your name drift in from off-frame on their own paths while the view pulls back, fill as they lock and settle between two colour-block rules; your logo drops in above. |
| `first-light` | A band of light climbs through your name and logo over a ruled baseline and lights them, then a tagline fades in. |
| `giant-mark-backdrop` | your logo balloons into a faint giant backdrop as a colour tide rises, then a prompt box springs up, types a request and lights its send button |
| `liquid-fill` | a drop falls onto your logo and liquid rises through it with a sloshing surface and bubbles, then the logo slides aside and the name wipes in |
| `accordion-unfold` | a tight paper zigzag opens sideways into a flat card with your logo, name and tagline printed on it |
| `orbit-lock` | five moons spiral on tilted orbits into a core that flashes and bursts into rings, and your logo springs into place, followed by the name and a line |
| `puzzle-snap` | your logo is cut into nine tiles that spin in from scattered places and snap together with small sparks, then slides left as the name and tagline slide out |
| `light-signature` | A red light streak runs out from the centre along a dashed line, lighting the logo and name as it passes, runs back and settles the line while an eyebrow and a tagline fade in. |
| `bracket-index` | Bracketed index labels step through the stages of making a video, then the brackets close around your logo and name. |
| `sequel-numeral` | The name opens beside your logo with a tiny superscript numeral that drops and swells into a giant one while the lockup shrinks beside it, then a tagline rises. |
| `ripple-mark` | a field of dots ripples outward and lights where your logo will sit, the logo is revealed ring by ring, then slides left as the name appears beside it |
| `transit-lines` | three metro-style lines draw in with stations and stop names and converge on a hub that grows around your logo, then the name and a line appear beside it |
| `flood-sting` | a ring hops across a row of app tiles and picks your logo, then a violet flood bursts out of it and fills the frame, and the logo, name and line land on it |
| `ink-bloom` | an ink drop falls on paper and blooms into a violet cloud that thins while your logo and name condense out of it |
| `bass-drop` | a tracked line builds over a rising glow, the frame goes silent for one beat and flashes, then your logo and name slam in with a blue gradient and shock rings |
| `split-match` | A split-flap board flips through Plan, Rough cut, Style and Export, then floods with colour and lands on your logo and name. |
| `glyph-matrix` | a round LED dot matrix counts 3-2-1, a ring of dots hops into a dotted frame around your logo, then logo and frame slide left as the name types in |
| `logo-construct` | A blueprint grid draws the construction lines of your logo's frame, the logo inks in through a growing circle, the camera pulls back and your name rises letter by letter onto a baseline. |
| `paper-plane` | a folded paper plane flies a dotted path past three stops while the camera follows, loops over your logo, skims the name and flattens into its full stop |
| `gravity-grid` | a grid sags into a gravity well as a glowing ball falls and the camera tilts down after it, then your logo springs in at the bottom of the well, followed by the name and a line |
| `neural-pulse` | your request types in, drops into a small neural network and a pulse of light hops through it to the output node, which traces your logo's frame before the logo and the name resolve |
| `signal-resolve` | noisy scope traces are swept into one clean line, a second scan reveals your logo, then the name wipes in and the tagline fades up |
| `dynamic-letter` | The first letter of your name cuts through eight looks on the beat and lands as a giant letter behind the name and your logo. |

## Inputs

- `logo` (optional): your logo as a picture (png, jpg or svg; a transparent ground works best). Without it the pack uses the VN logo. A sting shows the whole picture inside a fixed, roughly square frame (checked in VN with a wide, a tall and a tiny picture: none is cropped or stretched), so a very wide or tall logo appears smaller than a square one, a small picture is enlarged and looks soft, and a picture with a solid ground shows that ground as a box.
- `logo_b` (optional): the second logo of `collab-lockup`.
- `wordmark` (optional): the name shown with the logo.
- `tagline`, `eyebrow` (optional): the line under the name, and the small line above it in `introducing`; `prompt` is the request typed in `giant-mark-backdrop` and at the head of the network of `neural-pulse`; `letters` is the list of single letters of `spell-out` and `title-converge` (give it together with `wordmark`); `card` is the paper colour of `accordion-unfold`; `cloud` is the ink colour of `ink-bloom`; `light` is the light colour of `light-signature`; `build` is the trailer line of `bass-drop`; `numeral` is the big numeral of `sequel-numeral`; `prefix` and `steps` are the lead-in and the stage names of `bracket-index` (and `steps` the words the board of `split-match` locks on); `stops` are the three stops of `paper-plane`; `kicker` and `stations` are the small line and the station names of `transit-lines`.
- `accent`, `ink`, `page_color` (optional): the accent colour, the colour of words and lines, and the colour behind the sting. They recolour the sting's main accent and its words and page; parts that are deliberately many-coloured (the five moons of `orbit-lock`, the particles and ticks of a few stings) keep the pack's palette, and the logo picture is never recoloured. Change `page_color` and `ink` together so the words stay readable.

## Rules

1. Output uses only VN items, the pack's own SVG and your logo picture; nothing is uploaded.
2. Your logo is animated, never redrawn or recoloured.
3. Words are VN texts, never drawn in an SVG.
