# Building this pack in VN, step by step

Rule: work in **one VN project**, use small calls, and do not read an SVG's source with `get_items` (the answer is very long).

## 0. Prepare

1. The timeline: **by default use `example/timeline-120bpm.json`** (a 120 BPM grid, every switch point a whole multiple of 0.5 s). If the user does not name a rhythm, do not change it. To change the rhythm, an expression or a piece of headwear, copy it into your own version (for example `my-timeline.json`) and edit each effect's start, length, reaction expression, held expression and headwear; give it to the stages as `facts.timeline`.
2. Run `vn-design plan <pack> --inputs example/inputs.json` (add `--facts` for your own timeline) and show the user the effects, the times and the number of calls before anything starts.
3. In VN the main track is one picture of the background colour (`background` in `tokens/tokens.json`, or a theme: `--theme snow`, `--theme forest`), as long as the timeline's `total_sec`.
4. `begin_task` with the user's words and the plan.

## 1. Build, stage by stage

`vn-design plan` lists four stages; run `vn-design build` for each and make the calls one at a time. For the example timeline: `setup` 1 step, `rough` 5 steps, `style` 34 steps, `export` 2 steps; no credits and no uploads.

1. `setup`: creates the 16:9 project.
2. `rough`: the background picture on the main track, then the character from the bottom up (hair back, body, head), the face of every effect and every piece of headwear. **Look at the rows right after each add:** the face must be above the head and the headwear above the face. A beard and a hat that show at the same time need two different rows. The stage stops at `rough_cut`: show preview frames (sheet layout, 5 to 7 frames a row) and wait for the user.
3. `style`: the keyframes (tilt, parallax, pop-in), head first, then each face, then each piece of headwear. It stops at `styled`: show the preview frames again and wait.
4. `export`: stops at `pre_export` for the user's go-ahead, then exports.

Do not look at the whole video at once; look at the key moments.

## 2. The rows (the most common mistake)

- `add_overlay` and `add_svg` put a new item on the **lowest free row**, not on top. After some rows were deleted the free low rows put a new item behind the body.
- Items that do not overlap in time may share a row. `update_overlay` can move an item only to a row that is free during its time and not higher than the highest row in use plus one.
- To change a row, read the rows with `get_project` (the summary) and `get_items` on one small item. Do not read a project with big SVGs.

## 3. Changing an expression or a time

- One effect's expression: `update_svg` with the face SVG of that effect.
- One effect's length: `trim_clip` on its face and headwear, then `set_keyframes` again; if a neighbouring item is on the same row, move the later one first.
- The whole timeline: change `facts.timeline`, run `plan` again and apply the differences item by item with `update_svg`, `trim_clip` and `set_keyframes`. Do not open a new project.

## 4. Before export

- Preview 14 to 20 moments: each expression and tilt matches its effect and no headwear leaves the picture.
- After `export_project`, check with `ffprobe` that the size is 1920x1080, the frame rate 30 and the length the timeline's.

## 5. With live footage

- Make the live footage with `prompts.md` B1 (with music, the default) and keep the same timeline (the 120 BPM grid). There is no headwear on the person: afterwards put the headwear effects over the footage in VN, using this pack's head position as the guide.
- B1 makes the music together with the picture. If it is not good, use B2 plus C (the separate music). Check with VN's beat detection that the accents fall on the switch points and nudge the time of each effect if they do not.
