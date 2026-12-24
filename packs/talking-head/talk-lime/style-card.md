# Talk Lime - Style Card

Overlay animations for talking-head videos: dark warm-black ground with an orange highlight. Eleven 16:9 variants, all built from VN's own items (colour blocks, texts, masks, stickers, keyframes), so every variant stays editable in VN. The default theme is orange-black; `lime` and `ice` themes ship with the pack and you can add your own. Values live in `tokens/tokens.json`; this card holds the rules.

## Colours (default orange-black theme, chosen)
Every colour is used by role. A theme changes the value of a role, never the layout.
- accent #FF7A1A: highlight bars, keywords, selected items, label fills. accent_soft #FFB36B: icons, secondary emphasis. accent_dark #3A2412: dark accent blocks inside cards.
- text #FFF5EA: main text. muted #B9ABA0: secondary text and numbers. dim #9A8C80: weaker text. dim_dark #55483D: faint numbers and tracks.
- ground #0C0907: base colour and label plates. ground_deep #070504: deepest base. ground_alt #17100B: card and panel base. panel #261C14: panels and progress tracks. line #43362B: separator lines.
- secondary #FFC145 and secondary_light #FFE2A6: gains and values. tertiary #FFD7B5 and tertiary_deep #E39A5F: third chart colour.
- warm_tint #7A3B0A and warm_ground #1C0D04: warm tints (the archive gradient ends in warm_tint).
- One theme per video; do not mix themes.

## Themes
- A theme is `tokens/themes/<id>.json`: `{"colors": {"<role>": {"value": "#RRGGBB"}}}`. Name only the roles you change; the others keep the default.
- Shipped themes: `lime` (the original lime-green look: accent #C7FF4A, ground #090E09) and `ice` (blue: accent #3DA9FF, ground #080B10).
- Use a theme with `vn-design plan <pack> --theme <id>` and `vn-design build <pack> --theme <id>`. A theme works with every variant.
- To add one, copy `lime.json` and change the values. Roles must already exist in `tokens.json`; colours are `#RRGGBB` or `#RRGGBBAA`.
- Text on accent fills uses the ground colour, so keep the accent bright, or change ground too.

## Fonts
- Titles: Inter-SemiBoldItalic (two-part titles: a text-colour word plus an accent-colour word). Body, labels and numbers: Inter-Bold. A few light labels: Inter-Medium.
- All three come from VN's built-in font library, so they are the same on macOS and Windows. VN downloads a font the first time it is used.

## Motion
- Entrance: opacity 0 to 1 while rising about 4.4% of the frame height, 0.35 s, cubic-out.
- Elements of one group enter 0.14 to 0.4 s apart. After the entrance they hold still: no loops, no wobble.
- Numbers, progress bars, lines and bars grow within 1 to 3 s, then hold until the end.
- Label plates sit at about 0.84 opacity over the video and keep clear of the face.

## Text rules
- Text is anchored by its left or right edge (`left` or `right` in the recipe), so a longer or shorter text keeps its edge. Per-slot character limits are in `text-slots.json`.
- Label plates and highlight bars have a fixed size; a text must fit inside it (keywords plates: at most 10 characters including the bullet; highlight row 4: about 24 characters).
- Chart numbers in the examples (line, bars, percentages, ranking scores) are samples, not data. Replace them with real data and change the keyframes together with the numbers.
- Only glyphs that Inter contains are used for icons and bullets, so they look the same on both systems.

## gallery: card media
- Inputs `card1` to `card4` are videos (muted, played from the start; at least 6.9 s long). A picture also works as a card but was not checked.
- Cards are landscape windows of about 4:3; media is cropped to fill.

## archive: 2.5D cutout (and archive-flat)
- Layers from bottom to top: gradient background (ground, ground_alt, warm_tint, 20 degrees), speaker on the main track (cut out, audio kept), two side cards, a muted cut-out copy of the speaker above the cards, texts. The copy hides part of each card, which gives the depth.
- The speaker slowly scales up (1.47 to 1.515) while the cards drift 0.8% of the frame width the opposite way.
- Do not give the cutout a `shadow` stroke: it turns the speaker into a black silhouette.
- Video cutout is local and free, but VN's tool description says it needs a Mac with Apple silicon. On other machines use `archive-flat`, which has no cutout.

## peak: the speaker window rides the line
- The round speaker window (the sticker `el13` in `builds/peak.json`) is part of the chart. It starts on the first point of the line (about x 0.10, y 0.63 of the frame at 1.39 s) and moves with the tip of the line: one `x`/`y` keyframe about every 0.107 s on the line points, up and right, until it stops on the peak (about x 0.69, y 0.39 at 3.1 s). It then stays there, with its ring and the MAX tag, while the +68% card appears to its left.
- These keyframes are in the `style` stage, not in `rough`. Without `style` the window stays at the start of the line: that is a wrong result.
- When the line numbers change, move the window keyframes with them: every keyframe must sit on the same point as the line at that time. This is the one place where an element moves after its entrance; all other elements hold still.
- Check on a preview at 1.5, 2.5, 3.4 and 5 s: the window must be at the tip of the line, then on the peak.

## Length and media
- Variant lengths are in README. The speaker video must be 16:9, have sound and last at least 7.3 s.
- The main track is 0.02 to 0.05 s longer than the overlays, so frame rounding never pushes an overlay past the main track.
- When several variants go into one video they play one after another; take each from a different part of the footage so the same sentence does not repeat.
