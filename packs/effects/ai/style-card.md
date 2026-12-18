# Style card: ai

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
The scenes are described from the AI interface components of one open-source Remotion library (see `source/source.json`): which parts each scene has, how they move and in what order are [seen] in its source; the sizes, colours and wording are the pack's own [chosen]. No code, text, logo or picture of it or of any product is copied.

The data files are the source for tokens (`tokens/tokens.json`), rules (`rules.json`), how VN makes each scene (`feasibility.json`), acceptance (`checklist.json`) and open questions (`unrecovered.json`). This card explains the choices; it does not repeat the values.

## 0. When to use

- **Fits:** a product video that needs the moment a person asks an AI for something and the AI answers: a prompt typed into a chat box, a command typed into a terminal, an agent that works through tool calls and streams its answer.
- **Needs:** the prompt text, and for the agent scene the tool steps with their seconds and the answer.
- **Does not fit:** a real product screen recording, long conversations, voice assistants.
- **Names:** The scene names follow the components of the library's AI category; the looks are inspired by those tools' interfaces. This pack is not affiliated with or endorsed by any of them. The Claude Code pixel mascot and the opencode block wordmark are copied from the library's components (MIT code); the marks belong to their owners.
- **In one line:** a quiet interface that fills in by itself: typed words, one blinking block, a button that changes shape, rows that finish one by one.

**Core style (must keep)**

Neutral surfaces and one accent colour; plain shapes, only the two marks copied from the library; motion that is a few small, readable steps (type, morph, finish, stream); no glow, no gradient text, no more than one accent.

**Adjustable**

The words, the accent colour, the model name, the timing of each step (the `params` of a scene's file in `builds/`), and which scene is made (`--variant`).

## 1. Design tokens

See `tokens/tokens.json`. The claude-code window follows the library's dark theme (page #2B2A28, bar #3A3633, body #1B1A18, text #E8E5DD, the accent #D97757 for the panel lines and the mascot), opencode is a near-black page #131313 with a composer card #232323, and agent-run is the library's light panel (#FFFFFF on #ECECEA, text #1C1C1A, greys #63635E and #9A9A94). The older terminal colours are ink #101418 with panels #1C2128 and text #E6EDF3 (the arcade scene has its own colours: #0B0B1A, #12122B and bars #FFD23F); the light scenes use paper #F5F4EF with panels #FFFFFF and text #1F1E1D; small labels are muted #73726C. The send-button file is drawn in blue #2563EB; the chat-gpt scene recolours it to black #0D0D0D unless an accent is given, the warm chat scene uses #D97757, and a finished step is green #3FB950 [chosen]. Faces: Inter for interface text, Playfair Display for the warm greeting, JetBrains Mono for terminals and the timer (an open font shipped in the pack, imported into VN only with the user's consent) and Press Start 2P for the arcade terminal [chosen]; without the import, terminal-arcade replaces claude-code.

## 2. Media and inputs

- Every scene is made of text and shapes: no photograph or video is needed. An optional logo picture of the user's own goes before the model name in v0 and takes the place of the copied mark in claude-code (the mascot) and opencode (the wordmark).
- The inputs are in `manifest.json`: the prompt (all scenes), a greeting, a model name and an accent colour. The other words (the title, plan, tool rows, sources and answer of the agent scene, written for this pack; the title, tips and prompt hint of the terminals; the chips of the pill chat) are `params` in the scene's file in `builds/`: change them there.
- Music is not part of the scenes; add the user's own file if they ask.

## 3. How to make it in VN

See `feasibility.json` and `reusable/primitives.md`. The scene's cards, panels and buttons are VN shapes and colour blocks on the overlay track; every word is a VN text, with `typewriter-cursor` for the typed lines. Moving small parts are SVG overlays, each with a reason written on its root: the blinking block and the spinner that turns into a check mark (undrawable motion), the counting timer (text that changes every frame). The button that changes shape is two overlays that cross-fade while the second grows, with a custom easing of two points.

The scenes, one `--variant` each:

- `claude-chat`: a warm light page, a serif greeting, a rounded white input box with a placeholder, the prompt typed in, and the voice button turning into a send button in the warm accent.
- `chat-gpt`: a plain page, a pill input with a small plus and the prompt typed in, and the voice button turning into a send arrow in the blue accent.
- `v0`: a black page, a large greeting, a dark rounded prompt box with a project label and a model label, the prompt typed in, and the microphone button turning into a white send button.
- `claude-code`: a dark window with a bar and three lights that springs up; a rounded panel with the title cut into its top border, a centred welcome line, the pixel mascot and the model and folder lines, a vertical rule, and a right column (Tips for getting started, a rule, Recent activity) fade up in turn; then a prompt typed after a `>` sign under a faint rule, the block cursor after it; then the session runs under the prompt: a reply line, then per tool call a green dot, the tool name and arguments, a grey `Running… (Ns)` line whose seconds count up while the call runs and which the result line replaces when it ends, and a closing line.
- `opencode`: a dark page with the opencode block wordmark and a rounded composer card; a query typed where the placeholder was, with a block blinking at its end; under it a plus, the model with a chevron and a light square send button; below the card a project row with an avatar letter, the project, a monitor and where it runs, a branch icon and the branch, and the folder path on the right.
- `terminal-arcade`: the same screen as claude-code in Press Start 2P, with chunky bars instead of thin rules.
- `agent-run`: a light panel with a title, a spinner and a clock that counts the run's seconds; the prompt as a bubble, a breathing "Thinking" line that turns into "Thought for 5s", a numbered plan beside a rule, four tool rows in a box (icon, name, detail, time, a spinner that turns into a check; the last with source chips), then the answer line by line (a heading, two lines with citation pills, three bullets, a code block, a bold fix line) while the panel scrolls it up under the header.

## 4. Cost and privacy

No Pro resources, no credits, no uploads. Importing the mono font changes the user's VN font library (it stays there); the prompts ask first.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

No screenshot of any AI product appears; the only marks are the two copied with the library's components (the Claude Code mascot and the opencode wordmark), and the scene names point at the library component each one follows. The wording on screen is the user's.

Every word on screen is the pack's own: the examples show a video being made with VN's MCP tools (the agent run calls inspect_media, detect_scenes, add_clips and preview_frames), and the model labels read VN MCP or VN Design; only the claude-code scene shows the model its session runs on (Opus 5.5 High), as Claude Code does.

## 7. Open questions

See `unrecovered.json`: the timing of each step is read from the source, not measured on a screen.
