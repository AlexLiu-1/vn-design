# pendulum-swing-wipe

A pendulum hangs from above the frame and swings once every 2.4 seconds. Its string is the edge of a wipe: on one side a question
phrase, on the other a constant answer. Each time the string reaches the end of its swing, the next question appears. One still
colour card, no cuts. Two looks in one pack (variants): `ink-dark` (spoken, with word-timed sound) and `lime-glow` (sound effects only).

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the look, the motion and sound rules, flow, colour themes |
| [prompts.md](prompts.md) | prompts for the agent: script, voice, word times, recolour |
| [manifest.json](manifest.json) | inputs, variants, assets, cost and privacy declaration |
| [builds/](builds/) | one recipe per variant |
| [tokens/tokens.json](tokens/tokens.json) | colours, fonts, sizes |
| [tokens/themes/](tokens/themes/) | colour themes (`paper`, `ocean`), each naming the roles of both variants |
| [reusable/](reusable/) | the two own-drawn pendulum SVGs and the VN preset list |
| [example/](example/) | sample inputs for each variant |

## Flow

**ink-dark** (script first, then voice, then animation and sound):
1. Write the script (six questions, the answer word, the closing word, the footer) and **confirm it with the user**: the next step spends credits and sends the phrase texts to VN.
2. `setup`: the project, the card, every static text and shape, and one invisible text per phrase that will carry its voice.
3. `rough`: text to speech on the invisible texts (credits, text uploaded). Stop and listen.
4. Word times: export the audio only, recognise it in the cloud with word times (credits, voice-only audio uploaded), record `voice.wordsSec` and `voice.endsSec` in the facts. Confirm the times with the user.
5. `style`: the pendulum, the wipes, the ending, the swing sound effects and a pop on every word start. The build stops if a spoken phrase is longer than its slot.
6. `export`.

**lime-glow**: `setup`, `rough` (items), `style` (motion and sound effects), `export`. Free; no voice.

## Colour themes (one step)

Each theme in `tokens/themes/` recolours either variant. For a project that is already built: write it as a dump with each item's `itemId`, then
`vn-design recolor <dump> --project <id> --pack <pack> --theme <theme>` and run the calls it lists. For a new build: `vn-design build ... --theme <theme>`.
To add your own palette copy a theme file, change the values, keep the role names, and keep every colour value in `tokens.json` different from the others
(the recolour maps colour values, so two roles with one value cannot go to two colours).

Needs VN for Windows 0.7.0.298 or later, or VN for macOS 1.8.0 or later (SVG overlays). No Pro resources.
The recipes use VN's own fonts (Inter, Poppins) and sound effects, so they work the same on Windows and macOS.
