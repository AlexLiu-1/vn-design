# Prompts

Ask which look the user wants: `line-boil`, `riso-print`, `blueprint`, `comic-panels`, `long-shadow`, `synthwave`, `brick-mosaic` or `x-ray-scan`.

Ask only for what the look uses, and leave the rest out for the pack's own: a short `label`, an `accent` colour, an `ink` colour, a `page_color`; for `comic-panels` a `tagline`; for `long-shadow` a `shadow_color`; for `x-ray-scan` a `line` and a `shell` colour.

`blueprint` and `x-ray-scan` show their numbers and label in JetBrains Mono, an open font in `reusable/fonts/`. Importing it changes the user's VN font library for good. Ask first. If they agree, run `import_fonts` on `reusable/fonts/JetBrainsMono-Regular.ttf`; if not, say the words then show in a default face.

Say that nothing is uploaded and nothing costs credits.

Build the stages with `vn-design build graphic-looks --variant <look> --stage rough|style|export`. A look that recolours its SVG does it in the style stage, so build the style stage with the item ids of the rough stage as facts.
