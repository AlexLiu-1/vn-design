# How to use this pack (step by step)

The engine is standard-library Python 3.11, and **nothing needs installing to write the SVGs, `script.md`, `plan.json` and `post_export.md`**; the video side always goes through the VN MCP: build in VN from `plan.json` → export the whole film with `export_project` → cut the segments, the shots and the first / last frames with `trim_media` / `extract_frame` as `post_export.md` says, and check and look at frames with `inspect_media` (see section 3.2). **Do not ask the user to install ffmpeg / ffprobe.** Only two optional local features need macOS tools: `engine.sheet` (the PNG overview) uses the system's own `qlmanage` and `sips`, which need no install; `--video` (rendering `reference.mp4` locally) also needs ffmpeg (`brew install ffmpeg`) and is used only when the timeline has perspective / overhead shots (which VN cannot draw) or when there is no VN. **Run it in the pack directory with `python3 -m engine.<module>`** (do not add `-I`, or `engine` cannot be found). Write the output to your own project directory, not into the pack.

## Confirm the style first
**Before you start, ask the user which style they want (flat / skeleton / outline / tube / greybox / pillar), and carry on after they answer**; if they already named one, use it. The differences and purposes of the six are in style-card section 5. **When you recommend pillar, or the user picks it, you must first state its limit: it can express only position, route, the speed and rhythm of movement, facing, the rise and fall of height, the camera and spatial relations; it cannot express the actions of the arms and legs: for running, jumping, climbing and rolling there is no posture information at all, only a single pillar moving along. If the posture of an action is what should be learned, do not use it.** After that, every `engine.build` / `engine.sheet` command carries `--style <the chosen style>`. To get several (for example a colour version for people and a skeleton version as the reference), ask about each and write them to `out/`, `out-skeleton/`, `out-outline/`, `out-tube/`, `out-greybox/` and `out-pillar/` separately.

## Then confirm the character (when there is a person in the picture, ask together with the style)
There are 8 characters: `man_1` (the original, the default), `man_2`, `man_3`, `woman_1`, `woman_2`, `woman_3`, `boy` and `girl` (described in `scenarios/cast/README.md`). If the user names none, use `man_1`. Write `"character": "woman_2"` at the top level of the timeline; to change person within the film, write it in the shots concerned (one person per shot: two people cannot be on screen in the same shot); or use `--character woman_2` on the command line. `script.md` has a "Character: ..." line for every shot, which goes straight into the video prompt as the character description. A child's stride and reach are small: actions calibrated for an adult, such as parkour or reaching the car body, raise warnings, so read the log first.

## 0. Write the timeline
Copy `example/timeline-demo.json` and change `segments` (action name, `dur`, facing `facing`, start and end positions `x0/x1`). For action names see style-card section 3.
- To make the figure large: `"camera": "follow"`, `scale` 1.0-1.2.
- To use a fixed camera: `"camera": "static"`, `scale` about 0.7, and write the positions `x0/x1` as fractions of the frame width.
- Auto show / runway: add `{"type": "car", "x": rear-of-car position, "facing": "right"}` to `props` and set `"ground": "runway"`; walk the catwalk in a segment (`catwalk`) and then continue with `runway_pose`. Example: `scenarios/autoshow/5s/`.
- Multi-shot: write `world` at the top level (runway and car, in units of body height) and `"shots": [...]`, where each shot writes only its own camera (`camera`/`scale`/`ground_y`/`view_x`/`cam_x`/`perspective`) and `segments` (see `scenarios/autoshow/20s/timeline.json`); the person's position only needs `wx0` in the first segment (or `start_x` at the top level) and is handed on automatically after that. Use this form when you want "the relative position of the person and the car to be reasonable in every shot". With the car on the runway and the person walking right beside the car body: `world.half_width` 1.5, `car.lateral` 0.85, `model_lat` 0.1; use `catwalk_front_touch` / `catwalk_back_touch` for the hand trailing along the car body and `lean_car_front` for leaning (for a close-up put `cam_x` 1.5-2 body heights in front of her).
- To sit on a chair: write `props` as `{"type": "chair", "x": position of the chair back, "facing": "left" or "right"}` and write `"@chair"` for the `x1` of the walk there; the chair's facing = the person's facing after sitting down. The person walks over, turns round and then sits down, so the facing of the walk and the facing of sitting down are opposite; put a 0.5-second `stand` in between (when the facing changes, the script says "turns around first").

## 1. Generate
```bash
python3 -m engine.build my-timeline.json out/ --style flat            # nothing to install; the video goes through VN (sections 3 and 3.2)
python3 -m engine.build my-timeline.json out/ --style flat --video    # optional: render reference.mp4 locally (needs macOS qlmanage + ffmpeg)
```
The terminal first prints warnings: **sliding** (the distance and the number of cycles do not match), **tempo** (a cycle outside the natural range), **facing flip** (no turn action). If there is a sliding or tempo warning, change `dur` or `x1` until there is none.

You get:

| File | Use |
|---|---|
| `out/reference.mp4` | (only with `--video`) The reference video (1280×720, 30 fps, rendered locally, about 7 seconds to produce 12 seconds). Feed it straight to the video model; without `--video`, use the whole-film mp4 exported by VN (section 3.2) |
| `out/post_export.md` | After the whole-film mp4 is exported, the list of `trim_media` / `extract_frame` calls of VN that cut the segments, the shots and the first / last frames (also in `post_export` of `plan.json`) |
| `out/script.md` | Segment-by-segment action script, to paste into the prompt (see prompts.md) |
| `out/plan.json` | The operation list for VN (`add_svg` + position keyframes), with absolute paths already |
| `out/svg/` | The flip-book SVG of each segment, plus the ground / chair SVGs |
| `out/poses/` | One static SVG for each key pose of the actions used |

`--joints` adds white dots at the joints (a clearer skeleton, 7 more elements); `--size` changes the video width; `--flip-fps` changes the flip-book frame rate (default 12).

## 1.06 Several people / a moving car (blocking preview)
A timeline of the timeline engine has only one person. For several people walking together, getting into a car and the car driving off (for example a family of three getting into a taxi), use `python3 -m engine.blocking <timeline> <output directory> --video` (it draws only the pillar style); it gives only the blocking, the order, the opening and closing of the doors and the timing of the car, with no actions of the arms and legs: before you use it, tell the user the limit of the pillar, and if the posture of an action is wanted, make that separately (put it together from single-person scenarios in the other styles).

## 1.05 Arms and legs when the camera is behind or in front of the person
In rear / head-on cameras `walk` / `run` are swapped automatically for `walk_back` / `walk_front` / `run_back` / `run_front` (the arms foreshortened, the fists between the waist and the chest, the legs shortened to show the swing back and forth). Before you write a new front / rear action, read `engine/README.md` section 5.2, and run `python3 tools/audit_frontal.py` when you are done; do not draw an arm swing as joints turning in the plane (the arms fly outwards), and do not fold the fists up to the shoulders (video models read that as a guard over the face).

## 1.1 Skeleton version / splitting into chunks (for video models)
```bash
python3 -m engine.build my.json out-skeleton/ --style skeleton --video   # white skeleton on black, posture reference
python3 -m engine.build my.json out-outline/ --style outline --video     # black outlines on white (a cross-section illustration look); actions and positions are the same as in the colour version
python3 -m engine.build my.json out/ --video --max-seg 15                # split every 15 seconds: out/chunks/chunk_NN.{md,mp4}
```
**Per shot**: `out/shots/` holds for each shot a `shot_NN.mp4`, a `shot_NN.md` and first-frame and last-frame pngs, which suits timelines with longer shots (>= 2 seconds) that are generated shot by shot and cut together afterwards; for the quick cuts of 0.3-1 second in the samples, use `chunks/`.

Many models generate at most about 15 seconds at a time: for each chunk use `chunk_NN.mp4` as the reference and `chunk_NN.md` as the script, and repeat the "Venue and route" sentences in the prompt. The colour version suits people to look at and building in VN, and the skeleton version suits a reference video (the model cannot learn the look of colour blocks); you can generate one small sample from each and compare.

## 2. Route one: use reference.mp4 directly as the reference video
1. Pull frames to check: the VN MCP `inspect_media` with `path` set to `out/reference.mp4` (it must be in Movies / Pictures or the VN workspace), `layout: "sheet"` and `count: 16`; look at the facing, the feet on the ground, and the hip landing on the chair seat when sitting down; use `extract_frame` to see a particular frame.
2. Write the prompt following group A of prompts.md, and put the content of `out/script.md` into `{{action script}}`.
3. The first time, make a small sample following "How to verify" at the end of prompts.md.

## 3. Route two: build it in VN (when you need to overlay other footage, or to export a finished video)
The principle is the same as the bust-face-expressions pack: **edit inside one VN project only**; do not use `get_items` to read SVG details (the output is very long); look at each batch with the `preview_frames` sheet.
1. Create a 16:9 project and put one colour block of the same colour as the background (`background` in `tokens/tokens.json`) on the main track, with **duration = `total_sec` of `plan.json`** (an overlay cannot be longer than the main track). The colour-block picture takes one command (put it in a folder VN can read; no ffmpeg needed): `python3 tools/solid_png.py "#1B2644" 1920 1080 ~/Movies/VN/MCP/inbox/bg.png`, and use `clips: [{path, durationSec}]` in `create_project`.
2. `begin_task`, then follow the `operations` of `plan.json` in order, one `add_svg` at a time: first `world` (follow camera) or `ground`/`chair`, then each action segment.
3. After each addition look at `layer`: the ground / chair at the bottom and the figure on top (`add_svg` lands on the lowest free layer).
4. With a static camera, a walk/run segment has one `set_keyframes` (x and y are **centre points** and must be within 0-1); with a follow camera the figure does not move, the ground scrolls inside the SVG, and there are no keyframes.
5. Preview 12-16 points before exporting; after `export_project`, check the size, frame rate and duration with `inspect_media`. When you need a reference video, small per-shot videos or first / last frames, go on to section 3.2.

## 3.0 Pre-landing check (automatic)
At the end `build` runs `tools/plan_lint.py` automatically: keyframe x/y outside 0-1, an overlay longer than the main track, a bad SVG path or viewBox and so on are reported as errors straight away, so **do not call VN while there is an ERROR**. You can also run `python3 tools/plan_lint.py out/plan.json` on its own.

## 3.1 Syncing VN after changing the timeline (do not rebuild the project)
1. Run `build` again; work out what to do with the id table: `python3 tools/vn_sync.py steps out/plan.json vn-items.json` -> `remove` (the VN ids to delete), `add` (the operations to add again, in plan order), `keep` (the ones left alone).
2. `remove_items` deletes `remove`; then follow the order of `add` with `add_svg` + `set_keyframes` (`set_keyframes` uses the id returned by the `add_svg` with the same key).
3. **Register immediately after every `add_svg`**: `python3 tools/vn_sync.py record vn-items.json out/plan.json KEY returned-id --project project-id`. The sample's id table is in `scenarios/autoshow/20s/vn-items.json` (project 62).
4. To see only the difference between old and new: `python3 tools/plan_diff.py old-plan.json new-plan.json`.

## 3.2 After the export: cutting with the VN MCP (no ffmpeg)
Every time, `build` writes `out/post_export.md` and the `post_export` of `plan.json`: which `trim_media` / `extract_frame` calls to make on the whole-film mp4 (the segments `chunk_NN`, the shots `shot_NN`, and the first and last frame of every shot), with the arguments already worked out. **Copy them and do not round the times to whole frames**: the start is a quarter of a frame before the first frame and the end half a frame after the last frame, deliberately between frames; measured in VN this is what gives whole frames (on whole-frame times one frame too many or too few appears).
1. The whole-film mp4 = the output of VN `export_project` (or the local `reference.mp4`). VN writes only to Movies / Pictures / its workspace; if the pack is not in one of those, copy the mp4 into one first and then cut.
2. Call the tools of the table one by one; `mv` the `<name>_trim.mp4` that `trim_media` writes to "Put the result in" in the table right away; `extract_frame` takes all the times at once, and the files are renamed in the order of the `frame_001...` numbers.
3. Check every `trim_media` result with `inspect_media`: the frame count must equal "Expected frames" in the table.
4. **Limits**: (1) VN cannot draw perspective / overhead shots, so the shots listed in `post_export.needs_local_render` can only come from the local render (`--video`, which needs ffmpeg); (2) in a video exported from VN the flip-book SVGs change frames at `--flip-fps` (12 by default), which is choppier than the local render (30 fps, frame by frame); take a look before using it as a reference video.

## 4. Changes
- To change the rhythm or position of an action: change the timeline and rerun, then for each SVG swap in the new file with `update_svg` / `trim_clip`.
- To change colours / line widths: change `engine/tokens.json` (the engine's full palette and line widths; `tokens/tokens.json` lists the main colours) and rerun; to change proportions: change `reusable/rig.json`.
- New action: style-card section 5.

## 5. Self-check
```bash
python3 -m pytest -q engine/tests          # all pass
python3 -m engine.slide walk run           # stride and sliding
python3 -m engine.sheet walk sit_down --out /tmp/sheets   # a strip of key-pose PNGs
```

## Parkour (`scenarios/parkour/`)
1. Read `scenarios/parkour/README.md`; the structures and route are in `venue.json` (units of body height, 1 = 1.75 m). To change the structures: edit `venue.json`, and the structures on the route automatically become obstacles.
2. Copy `scenarios/parkour/10s/timeline.json`: `"venue"` at the top level, and each shot writes its own camera (`camera`: follow / static, `scale` controls the shot size, `view_x` / `view_x1` control fixed shots and trucking, `follow_y` makes the tracking shot follow the height up and down), and the segments write the action and the `obstacle`. **No coordinates are needed**: an action with an `obstacle` works out its own start and end points (the speed vault takes off 0.675 before the box and lands 0.55 after it, the climb takes off 0.575 before the wall and lands 0.1 onto the platform, the drop walks off 0.1 inside the platform edge, the leap takes off 0.075 inside the edge of the platform underfoot and lands 0.875 past the front edge of the opposite platform, and the forward roll advances 1.5); write the run-up as `{"action": "run", "to": "next"}`, which runs to the take-off point of the next action (the next action may be in the next shot), with the number of steps decided by the distance and the duration automatic; when the distance cannot be made up of a whole number of strides it warns and tells you which way to move the start and by how much. Only `start_x` has to be written; `wx0` / `wx1` can still override it when needed.
3. `python3 -m engine.build my.json out/ --video` (and run it once more with `--style skeleton` for the skeleton version). Look at the warnings: sliding, tempo, `grab` (hand N px from the obstacle), "inside the obstacle / walked off the edge".
4. The position reference is in `out/layout/` (plan view + elevation + camera coverage) and `script.md` (position a->b m | obstacle height h m), both produced by that build command (they are generated, not shipped in the pack); for a prompt template see `scenarios/parkour/10s/prompt.md`.
5. For close-ups, extreme close-ups and different angles: add `focus` to a shot (framing the hands / feet / chest), `view: rear/front/top` (rear chase, head-on, top-down, with `cam_h` setting the height); to continue the same action from another camera use `part`. Example: `scenarios/parkour/multi-camera/timeline.json`, explained in the "Camera positions" table of `scenarios/parkour/README.md`. In `plan.json` the perspective and overhead shots are `add_overlay` clips (`out/clips/`).
6. After changing an action or pose run `python3 -m pytest -q engine/tests` (which covers feet/knees through the obstacle, hand on the obstacle, the roll, and landing).
