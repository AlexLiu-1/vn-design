# pendulum-spotlight-steps

A vertical (9:16, about 27 s) explainer style: an orange ball swings like a pendulum
and uncovers bold hook lines, a black wipe and a soft spotlight reveal the claim, then
a rounded vertical timeline walks through four steps and an outro card closes the
video. Everything is built from native VN items, so it stays editable in the VN draft.

| File | What it is |
|---|---|
| `style-card.md` | Why the style works, look, motion, rhythm, where it breaks |
| `tokens/tokens.json` and `reusable/motion-spec.json` | Colours, fonts, sizes, corner radii, pendulum and spotlight numbers |
| `prompts.md` | Prompt for an agent and the 13-stage build order with VN calls and pitfalls |
| `reusable/tools/pendulum_kit.py` | Keyframe generator (pure Python 3, no paths); `--selftest` to check |
| `reusable/vn-presets.json` | Fonts, music and sound effects found in the VN library |
| `checklist.json` | 12 acceptance items |
| `feasibility.json` | What VN can and cannot do for each effect |
| `unrecovered.json` | What was not measured or checked |
| `00-style-board/style-board.png` | Frames from the build made with this style |
| `example/inputs.json` | Example inputs for `vn-design plan` |

## Quick start

1. Tell the agent your topic, five hook lines, a two-line claim, four steps, a logo and
   a call to action.
2. `python3 reusable/tools/pendulum_kit.py --selftest`, then generate keyframes.
3. Build in the order in `prompts.md`; check every stage with `preview_frames`.

## Honest notes

- The reference build was checked frame by frame; the sound was **not** listened to.
- The VN library has no monospace font; Menlo is a macOS system font. On Windows pick a
  system mono (for example Consolas) and re-measure the text width.
- Timings in `tokens.json` came from one build. Change step length freely, but keep
  every step at least 2.5 s.
- Windows has not been tried.
