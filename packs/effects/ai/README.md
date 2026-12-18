# Style pack ai

> Seven AI interface scenes made of VN text and shapes, one for each component of the AI category of an open-source Remotion library plus an arcade terminal: three chat inputs, three terminal screens and an agent run. Kind: effects.
>
> The scene names follow the components of the library's AI category; the looks are inspired by those tools' interfaces. This pack is not affiliated with or endorsed by any of them. The Claude Code pixel mascot and the opencode block wordmark are copied from the library's components (MIT code); the marks belong to their owners.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the look, the scenes and how VN makes them |
| [prompts.md](prompts.md) | prompts for the agent: which scene, the words, the mono font, checkpoints |
| [manifest.json](manifest.json) | assets, cost and privacy declaration (`vn`), inputs, the variants |
| [feasibility.json](feasibility.json) | every scene of the library's AI category, with its status here |
| [reusable/primitives.md](reusable/primitives.md) | how each small move is made in VN: typing, the blinking block, the button, a finished row, the timer, a reveal |
| [tokens/tokens.json](tokens/tokens.json) | colours and faces |

## The scenes (one `--variant` each)

| Variant | What it shows |
|---|---|
| `claude-chat` | a warm light page, a serif greeting, a white input box; the prompt is typed and the wave button turns into a send button |
| `chat-gpt` | a plain page, a pill input with a plus; the prompt is typed and the wave button turns into a send arrow |
| `v0` | a black page, a large greeting and a dark rounded prompt box; the prompt is typed and the microphone button turns into a white send button |
| `claude-code` | a dark window with three lights, a rounded welcome panel (greeting, pixel mascot, model and folder; Tips for getting started and Recent activity) and a prompt typed after a `>` sign; then a reply line and three MCP tool calls follow one after another, each with a `Running… (Ns)` timer that counts the seconds and is replaced by its result, and a final line closes the 14.5 s scene |
| `opencode` | a dark page with the block wordmark and a rounded composer card; a query is typed where the placeholder was, a block blinks at its end, a plus, the model with a chevron and a square send button sit under it, and a project row (avatar, project, where it runs, branch, folder) below the card |
| `terminal-arcade` | the same screen in a pixel face with chunky bars |
| `agent-run` | a light panel with a title and a running clock: the prompt bubble, Thinking turning into Thought for 5s, a numbered plan, four tool rows whose spinners turn into checks (the last with source chips), then an answer with a heading, cited lines, bullets and a code block that scrolls up |

## Rules

1. Output uses only what is in `reusable/`: VN presets and the user's own words.
2. The pack ships two marks copied from the library: the Claude Code mascot and the opencode wordmark. The optional `logo` input takes the user's own logo picture, which takes their place (and goes before the model name in v0).
3. claude-code, opencode and the agent-run timer need JetBrains Mono (an open font in `reusable/fonts/`). Importing it changes the user's VN font library for good, so ask first; without it, use terminal-arcade instead of claude-code.
4. No credits are spent and nothing is uploaded.

## Build

The recipe of each scene is one file in `builds/`, made of vn-design's blocks.

1. `vn-design plan <pack> --inputs example/inputs.json --variant <scene>`: the steps, checkpoints, credits and uploads.
2. `vn-design build <pack> --variant <scene> --stage setup --inputs example/inputs.json`, then `rough`, `style` and `export` with `--facts`: the VN calls of each stage.
3. After a run in VN, add it to `verification.json`.

## Status

- Version 0.1, created 2026-12-18.
