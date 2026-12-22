# Hook Opening Kit

A VN style pack for 3-5 s promo "head" clips placed in front of a talking-head video. Four hooks: **impact title**, **suspense question**, **brand wall** and **number hook**, in 16:9 and 9:16. Text sits behind and in front of the cut-out speaker (2.5D) with a face guard so it never covers the face. Kind: `video-style`. Language: English.

| | |
|---|---|
| Built with | VN's own items: colour overlays, texts, photo overlays, cut-out, masks, keyframes, music and sound effects |
| Cost | 0 credits, no uploads, no VN Pro |
| Needs | VN 1.9.0 or newer (macOS) or 0.7.0.298 or newer (Windows), VN MCP server on, the `vn-design` command line |
| You bring | a talking-head video (the pack ships none) |
| Systems | macOS and Windows; every path inside the pack is relative |

## Install

Unzip so that the folder `hook-opening-kit` is inside your style-pack folder. `vn-design doctor` prints that folder as `packs_root` (macOS usually `~/Movies/StylePacks`, Windows `%USERPROFILE%\Videos\StylePacks`). Then:

    vn-design pack check hook-opening-kit --format text
    vn-design pack brief hook-opening-kit --format text

## Use

1. Read `style-card.md` (look, layer stack, hooks, limits) and `checklist.json`.
2. Ask your agent: "Make a 5 s Hook 1 with the hook-opening-kit pack from my video, 9:16." It follows `prompts.md` and builds the hook step by step in VN.
3. Switch colours with a theme in `tokens/themes/`.

This pack has no automatic build recipe: the agent builds each hook from the style card. That keeps every result a normal, editable VN project.

## Folder

| File | What |
|---|---|
| `style-card.md` | the rules and parameters |
| `prompts.md` | prompts for the agent |
| `manifest.json` | index, inputs, VN requirements |
| `tokens/` | colours, font, themes |
| `reusable/vn-presets.json` | VN music, sound effects, font and text effects (ids) |
| `reusable/logos/` | 20 product logos for the brand wall |
| `checklist.json`, `feasibility.json`, `rules.json`, `unrecovered.json`, `verification.json` | acceptance, what VN can do, rules, open questions, test runs |
| `example/inputs.json` | sample inputs (the video name is a placeholder) |

## Notes and limits

- Tested on macOS with VN 1.9.0 and one speaker. Windows and listening checks are not done (see `verification.json`).
- Logos are product marks of their owners, included only to show tool compatibility. Remove them if you do not have the right to show a mark.
- Music, sound effects and fonts are VN built-ins and are not part of this pack.

## License

The pack's text and data are released for free use. Logos remain the property of their owners.
