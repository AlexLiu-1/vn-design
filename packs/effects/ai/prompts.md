# Prompts: ai

## 1. Which scene

Ask which scene the user wants: `claude-chat`, `chat-gpt`, `v0`, `claude-code`, `opencode`, `terminal-arcade` or `agent-run`. Each is one `--variant`. If they are unsure, suggest `chat-gpt` for a general product video and `agent-run` for a video about an agent that works.

## 2. The words

Ask for the prompt (what the person types), in one sentence. For `agent-run` the run is the pack's own example (a launch teaser built with VN's MCP tools); to change it, edit the params of a copy of `builds/agent-run.json` (`tool_names`, `plan_lines`, `head_text`, `bullets`, `chip_text`). There are always three tool rows of 1.5 s under a timer that counts 4.5 s (the build stops otherwise); `tools/make-timer-svg.mjs` makes another timer for a later version. Show the words and let the user change them before anything is built. Never put a product logo in the scene: if the user wants a mark, ask for their own logo picture (the `logo` input), one they may use.

## 3. Font for terminals

claude-code, opencode and the agent-run timer look right in JetBrains Mono, an open font in `reusable/fonts/`. Importing it changes the user's VN font library for good. Ask first. If they agree, run `import_fonts` on `reusable/fonts/JetBrainsMono-Regular.ttf`; if not, do not make claude-code or opencode (their layout is measured in JetBrains Mono letters): offer terminal-arcade, which uses VN's own Press Start 2P, and say that the agent-run timer then shows in a default face.

## 4. The look

Keep one accent colour. Do not add glow, gradient text, a second accent colour or photographs.

## 5. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN. Say what is next. Do not continue until the user says so, unless they asked to run through without stops (see the working rules in `skills/vn-design/references/vn-constraints.md`).

## 6. When VN cannot do something

Say so plainly: VN has no monospaced font of its own, a main-track clip cannot be animated, a custom mask shape needs VN Pro and has straight edges. The blinking block, the spinner and the timer are SVG parts because VN has no item for them. Do not fake an effect.
