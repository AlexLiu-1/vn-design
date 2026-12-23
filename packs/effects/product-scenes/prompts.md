# Prompts

Ask which scene the user wants (the variants in `manifest.json`).

Ask for their app or product icon as a picture, the product name, and, where the scene shows them, a headline, a typed request and up to six of their own pictures. Ask for an accent colour, a colour for the words and a page colour only if they want to change the scene's own. Without a logo the pack uses the VN logo, and without pictures its own colour tiles; say so.

bento-build, deploy-pipeline and prompt-to-app show tool names in JetBrains Mono, an open font in `reusable/fonts/`. Importing it changes the user's VN font library for good. Ask first; if they agree, run `import_fonts` on `reusable/fonts/JetBrainsMono-Regular.ttf`, otherwise say those names will show in a default face.

Say that nothing is uploaded and nothing costs credits.

Build the stages with `vn-design build product-scenes --variant <scene> --stage setup|rough|style|export`. A scene that recolours its SVG or masks an item does it in the style stage, so build the style stage with the item ids of the rough stage as facts.
