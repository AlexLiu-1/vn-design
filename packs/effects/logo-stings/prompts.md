# Prompts

Ask which sting the user wants: `spotlight`, `anamorphic-flare`, `neon-sign`, `inflate`, `snap-click`, `bounce-logo`, `collab-lockup`, `introducing`, `spell-out`, `title-converge`, `first-light`, `giant-mark-backdrop`, `liquid-fill`, `accordion-unfold`, `orbit-lock`, `puzzle-snap`, `light-signature`, `bracket-index`, `sequel-numeral`, `ripple-mark`, `transit-lines`, `flood-sting`, `ink-bloom`, `bass-drop`, `split-match`, `glyph-matrix`, `logo-construct`, `paper-plane`, `gravity-grid`, `neural-pulse`, `signal-resolve` or `dynamic-letter`.

Ask for their logo as a picture (a transparent ground works best; `collab-lockup` takes two), the name to show with it and, where the sting has one, a tagline. Ask for an accent colour, a colour for the words and a page colour only if they want to change the sting's own. Without a logo the pack uses the VN logo; say so.

Say that nothing is uploaded and nothing costs credits.

Build the stages with `vn-design build logo-stings --variant <sting> --stage rough|style|export`. A sting that recolours its SVG or masks the logo does it in the style stage, so build the style stage with the item ids of the rough stage as facts.
