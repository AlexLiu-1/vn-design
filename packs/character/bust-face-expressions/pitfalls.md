# Pitfalls from the real builds

Collected from nine exported versions of this pack's video. They apply to building it in VN with the recipe and to editing the project afterwards.

| Problem | Cause | How to avoid it |
|---|---|---|
| A new overlay lands behind the body | `add_overlay` and `add_svg` put a new item on the **lowest free row**, not on top; after layers were removed the low rows are empty | After every add, check the row with `get_project` (the summary) or `get_items` on one small item, and fix a wrong row with `update_overlay` and its `layer` |
| `update_overlay` with `layer` says "Another item on that track is in the way" | The target row already holds an item at the same time; row numbers close up after a delete | Read the rows of the items first, then pick a row that is free during that time |
| `get_items` prints a very long answer for snow or a big SVG | It returns the whole SVG source | Use it only on small items; use the `get_project` summary or `preview_frames` for the rest |
| The headwear looks stretched after a picture was replaced by an SVG | `replace_media` clears the crop, and the SVG's ratio must match the frame | Draw the SVG with a `viewBox` whose ratio equals the frame's pixel ratio |
| An expression does not switch when `<set>` is used | VN does not fully support `<set>` | Use `<animate attributeName="opacity" from to begin dur fill="freeze">` |
| `update_text` says "item in the way" when the time changes | Neighbouring texts on the same row overlap in time | Change them in reverse time order: move the later one first |
| Copying the project costs more calls than it saves | Every copy needs the ids and rows checked again | Edit one project; `update_svg`, `replace_media` and `trim_clip` change most things |
| The same keyframes get typed twice | Printing them and pasting them again | Let the recipe write them (`plan`, then `build` for each stage) and do not type keyframes by hand |
| The beard hides the mouth, so the mouth shape cannot be read | The beard sits above the face | When the mouth must show, make the beard half transparent or cover only the lower half |
| The preview thumbnails are too small to read the face | Thin lines vanish at small size | Check the key moments with 4 to 6 large frames (`cellSize` 700 or more) |
| The music made together with live footage has accents tens of milliseconds off | Video models do not keep half-second marks exactly | Check with VN's beat detection and nudge the time of each effect; if it is not good, use B2 with the separate music (C) in `prompts.md` |
| The prompt and the reference animation do not match | The reference animation used the as-built timeline and the prompt the 120 BPM grid | Make the reference animation from `timeline-120bpm.json` first |
| A photo of a real person is refused, or its use is risky | Portrait rights and platform limits | Use a photo you have the right to use, or a character you made yourself |

## Cost

- Once the context passes about 300 000 tokens, every call is billed at that size: in a long session write what is decided into a summary and start a new session.
- Do not use a high reasoning effort for mechanical work such as writing keyframes in batches.
