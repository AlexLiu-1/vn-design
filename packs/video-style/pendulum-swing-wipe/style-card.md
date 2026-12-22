# Style card: pendulum swing wipe

Sources: **[measured]** read by a tool, **[seen]** looked at, **[inferred]** reasoned, **[chosen]** decided by the pack's authors.

## 0. When to use

Fits: a short vertical promo or hook that asks a run of questions and answers them all with one line ("Need X? ... Solved."), a studio or
service intro, a looping social card. Prerequisites: six short question phrases, one answer word, a footer line. Does not fit: a story with
shots, a talking head, long sentences, or anything that needs cuts.

**Core style (must keep)**
- One continuous shot on a still colour card, 9:16.
- One pendulum, period 2.4 s **[measured]**, swing angle 8.65 degrees (ink-dark) or 10.13 degrees (lime-glow) **[measured]**, starting at one extreme.
- The string is the wipe edge. The question phrase sits on one side of it, the constant answer on the other, centred on the same spot.
- The phrase changes at every second swing extreme, when it is fully covered.
- Sine in-out easing between extremes: slowest at the ends.

**Adjustable**
- Colours (tokens; the `paper` theme recolours ink-dark), the words, the footer, the fonts within VN's list.
- Swing angle and phrase count only by editing the recipe (the mask positions depend on them).

## 1. Design tokens

Mirrored in `tokens/tokens.json`.

ink-dark colours: card #090909, answer word #EDEBE4, question phrases #9A9A97, string #C9C9C9, dot and full stop #EE1820, footer title #FAFAFA, tagline #D2D2CE.
lime-glow colours: card #3A6328, wide glow #67A348, glow core #88D15F, question phrases #142E14, answer and tagline #FFFFFF, wordmark and link #A6F06A, tile and string #102A0F.

Fonts (all in VN's own list, on Windows and macOS): Inter Bold (answer), Inter Medium (questions), Inter SemiBold (tagline), Poppins SemiBold (ink-dark footer title),
Poppins Black / Black Italic / Bold (lime-glow). The references use heavier grotesque and geometric faces **[seen]**; these are the closest VN fonts **[chosen]**.

Type scale in VN font-size units: ink-dark answer 76, phrases 41, footer title 17.5, tagline 8.5; lime-glow phrases and answer 40, wordmark 30, footer 10.5.
Positions are fractions of the frame: ink-dark answer centre (0.476, 0.459), phrases (0.5, 0.447); lime-glow text centre (0.5, 0.457), wordmark y 0.12.

## 2. Media and inputs

No media. Text only: `answer_text`, `question_texts` (6), `closing_text` (ink-dark, exactly 5 letters), `brand_name`, `tagline`, `link_text` (lime-glow).

## 3. How to make it in VN

See `feasibility.json`. Short version: every text is a VN text with a rotated rectangle mask that is keyframed at each swing extreme; the pendulum is
one own-drawn SVG overlay rotated by keyframes with a custom curve; the dot is a colour overlay with a circle mask; the glow is two colour overlays with
feathered masks. The SVG is the only non-native item: string and bob move as one rigid body around a pivot above the picture (reason `group`).

### Flow of ink-dark

Script confirmed first, then the voice and its word times, then the animation and sound (see README). The voice and the word times come first because the
sound effects and the check that every phrase fits its slot depend on them. The animation grid itself stays fixed (period 2.4 s, a phrase every 2.4 s).

### Colour themes

`tokens/themes/paper.json` (warm light card) and `ocean.json` (blue) each name every colour role of both variants. Recolour a finished project in one step with
`vn-design recolor <dump> --project <id> --pack <pack> --theme <id>`, or build in a theme with `--theme <id>`. Both were tried on the verification projects
(paper on ink-dark, ocean on lime-glow). The roles of one variant must keep distinct colour values: the recolour maps values, not roles.

### Sound

- **Swing grid [measured]:** the references' loudness peaks sit at every pass through the middle of the swing (0.6 s, 1.8 s, 3.0 s ...) and the lime reference has a short silent gap at every swing extreme (1.3 s, 2.5 s, 3.7 s ...). The recipe imitates it: a whoosh 0.12 s before every pass through the middle, a soft click on every phrase swap.
- **VN sound effects [chosen]:** whoosh, a tiny pop and a menu click from VN's own list (free). Volumes: ink-dark whoosh 0.6, click 0.3, dot pop 0.7, word pops 0.3; lime-glow (no voice) whoosh 1.0 (the most a recipe may set), pop 0.6. Keep the effects clearly under the voice (about 15 dB). With the voice at its original level the ink-dark mix measured about -22 LUFS and the sound-effects-only lime-glow mix about -27 LUFS at lower first volumes (about -7 dB under the recipe values): VN has no loudness normaliser, so check the exported file with `analyze_audio` and raise the volumes if it is far below -14 LUFS.
- **ink-dark voice:** every question and the closing word is spoken by one VN voice at the start of its slot. An invisible text carries each voice, because a voice sets the length of its text. The voice is Mark (natural, mid-low); change `ink_voice` in `reusable/vn-presets.json` for another. Each voice must end before its slot ends (the style stage checks it).
- **Word hits:** VN's text to speech has no word times. The rough stage voices the invisible carrier texts. Then export the audio only, recognise it in the cloud with word times, convert each word start to timeline seconds and record them as `voice.wordsSec` (and each phrase's last word end as `voice.endsSec`) in the facts; the style stage then puts a pop on each. See `prompts.md`.
- **lime-glow:** sound effects only, plus optional music of your own (not analysed, nothing uploaded).

## 4. Cost and privacy

lime-glow: no Pro resources, no credits, no uploads. ink-dark: text to speech spends credits (0.008 per character, about 0.8 for the example) and sends the phrase texts to VN's server; the word-time step uploads the exported voice-only audio for cloud recognition (about 0.3 credits). Matches the `vn` block of the manifest. Quote both steps to the user and wait for a yes.

## 5. Acceptance checklist

See `checklist.json` (C1 to C10).

## 6. Do not copy

Do not reuse the originals' words, brand names, logos, handles or sound. The tile mark in lime-glow is a neutral spark, not anyone's logo; replace it with your own mark.

## 7. Open questions

See `unrecovered.json`: exact fonts, the sound under the swing, the exact glow profile. Phrase width matters: the mask edge shifts when a phrase is much wider or narrower than the example (E11).
