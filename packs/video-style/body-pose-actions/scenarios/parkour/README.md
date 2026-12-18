# Scenario pack: parkour

> Since v1.2: every action can be shot from a **different camera position** (close-up, extreme close-up, rear chase, head-on, overhead drone, low / high angle), and the shot can be cut in the middle of an action. See "Camera positions" below and [multi-camera/](multi-camera/).

> A scenario built on top of the general action library (`reusable/`): a parkour venue (facility data in `venue.json`), 5 parkour actions (speed vault, climb up, leap, drop, forward roll), obstacles and heights, IK for hands braced on obstacles, a camera that can follow up and down, and the **position reference** output automatically on every build (plan view + elevation along the route + the range each shot covers). Purpose: to give AI video models a reference for parkour **movement, camera work and positions**.

## Why this scenario exists (a "parkour test")

To make a parkour reference with body-pose-actions, a 7-second baseline was first rendered by stitching together the existing actions (`run`, `jump`, `crouch`). It turned out the pack could not meet the need:

| What was missing | What the baseline showed | How it was filled in this time |
|---|---|---|
| Obstacles and heights | No facilities at all; the person could only stand on a single ground line | The facilities in `venue.json` (box, high platform, raised platform) are drawn into every shot. The person stands on top of a platform (`elev`), and dropping / climbing is expressed by `air_r` in the pose table (flight relative to the obstacle height) |
| Obstacle-crossing actions | `jump` is a jump on the spot, with no run-up and no forward travel in the air | `leap` (leap), `speed_vault` (speed vault), `climb_up` (climb onto the platform), `drop` (jump down), `roll` (forward roll) |
| Hand-to-obstacle contact | Arm angles were tuned by hand and clipped through or fell short when the position changed | The arms are pinned by two-bone IK to world-fixed points on the top surface of the obstacle (`grab`); when it cannot reach, `build` warns "hand is N px from the obstacle" |
| Position reference | Only the pixel coordinates in `plan.json`, which people cannot read and the model cannot use | `engine/venue.py`: the plan view, the elevation view, the facility table (in metres) and the range each shot covers. Every segment of `script.md` states "position a→b m, obstacle height h m" |
| Camera work | Only the runway-specific perspective shots | Parkour uses the family of side shots: tracking (which can follow up and down with the height, `follow_y`), static, and truck; close / medium / wide shots via `scale`. No front / back perspective (this scenario has no matching poses) |

## World and units
- The venue is 20 × 7 person heights (35 × 12.3 m), **1 person height = 1.75 m = 480 px**. x runs along the route, and y is the lateral position in the plan view. The facilities are sampled from several kinds seen in photos: low concrete boxes, vertical slab walls, raised platforms (with columns), round bollards, sloped walls, pipe frames, L-shaped low walls, long low walls. **People, trees, buildings and the surroundings are not drawn.**
- The route (`route`): lane y = 3.5, the runner goes from left to right. **The facilities on the route** (the ones that block the runner ahead and behind in a side shot) automatically become obstacles in the engine: B1 box (0.96 m), P1 high platform (2.19 m), P2 raised platform (2.19 m). The other facilities exist only in the plan view and the facility table; they are "venue vocabulary" that can be used once the route changes.
- `python3 -m engine.venue scenarios/parkour/venue.json OUT/` produces the figures on its own; `engine.build` automatically produces a version with the shot ranges in `OUT/layout/`.

## Camera positions (v1.2)

| What you want | How to write it | In the samples |
|---|---|---|
| Far / medium / close shot | `scale` of a side shot (0.3 extreme wide, 0.55 wide, 0.9 medium, 1.15–1.6 close) | 10s, multi-camera |
| Extreme close-up (hands, feet, chest) | `focus` + `scale` 2–3.2 | multi-camera shots 3, 6, 8, 12 |
| Rear chase | `view: rear`, `cam_h` 0.5 = low angle | multi-camera shot 4 |
| Rear position at the runner's height | `view: rear` + `on_floor: true` | multi-camera shot 7 |
| Head-on | `view: front` | multi-camera shot 13 |
| Overhead drone | `view: top` | multi-camera shots 1, 11 |
| The same action continued from another camera position | `part: [a, b]` | multi-camera 2→3, 5→6, 8→9, 10→11→12 |

Rear / head-on only have walk, run and stand (the other actions have no poses for this view; the rules for the arms and legs in these views are in `engine/frontal.py`). A low-angle shot looking up is made with `cam_h` below the deck height, and a high-angle shot looking down with `cam_h` above the deck.

## Actions (5 here in `actions.json`; the head-on and rear runs `run_front` / `run_back` now live in the general library)

| Action | Duration | Key poses | Key points |
|---|---|---|---|
| `leap` leap | 0.85 s | take → rise → apex (flight 150 px) → reach → land → out | One-foot take-off, "running" in the air, deep knee bend on landing (torso 38°). `wx1` decides how far the leap goes |
| `speed_vault` speed vault | 1.1 s | run → plant → over → clear → drop → land → exit | Torso leaning forward 50–68°, hands braced on the box top (IK, in the time window 0.36–0.58), hips above the box top, legs together swinging past on one side. `obstacle` names the box. The distance before take-off is controlled by `x_prof` |
| `climb_up` climb onto the platform | 1.8 s | run → jump → hang → pull → press → fold → knee → mantle → rise → top | Grab the wall edge and hang → pull up → press up → fold the legs → knee onto the platform → kneeling support → stand up. The hands are on the wall edge for 0.38–0.8. Lands on top of the platform (`elev_after: top`) |
| `drop` jump down | 1.3 s | edge → step → fall1–3 → land → crouch | The fall follows free fall (2.2 m ≈ 0.65 s), with `air_r` going from 1 down to 0; `floor: ground` |
| `roll` forward roll | 1.0 s | in → r1–r5 (the whole tucked body rotating 55°…305°) → rise → out | The poses are generated by `tools/gen_roll.py` according to the rotation; `ground: body` keeps the back on the ground; `unwrap` makes the angles take the short way around |

## New in the engine (see `engine/README.md` §6 for details)
`air_r` / `hip_h` / `hip_r` / `ground: body`, `Seg.elev` / `rise`, `grab` IK, `x_prof` travel curve, `unwrap`, `follow_y` vertical camera follow, `course` script text and position figure.

## Samples
- **`multi-camera/` (multi-camera, 13 shots, 10.45 seconds)**: see above. `prompt.md` has the shot table (camera position, shot size, angle) and the prompts in English; the clips of the perspective and overhead shots are generated by the engine.
- `10s/`: the one below, 6 shots, almost all side views.

## Sample `10s/`
10.55 seconds, 6 shots: extreme wide shot → tracking speed vault → static medium-wide climb → tracking close-up leap (camera follows the height) → truck wide shot of the drop + forward roll → tracking finish. `prompt.md` has the venue and blocking, the shot table, the prompts in English and the comparison checks. The colour version, the skeleton version and the position reference are generated by the engine.

## Take-off positions computed automatically (v1.3)

**No coordinates are needed any more** in the timeline; only `start_x` is written:

```json
{"action": "run", "to": "next"},                  // run to the take-off point of the next action
{"action": "speed_vault", "obstacle": "B1"},       // take-off point and landing point computed from the box
{"action": "run", "to": "next"},
{"action": "climb_up", "obstacle": "P1"},
{"action": "run", "to": "next"},
{"action": "leap", "obstacle": "P2"},              // takes off from the edge of the platform underfoot and lands on P2
{"action": "run", "to": "next"},
{"action": "drop", "obstacle": "P2"},
{"action": "roll"}
```

Each action's offsets are written in its own `auto` (`actions.json`); the number of run-up steps is decided by the distance. When the distance cannot be made up of a whole number of strides, `build` warns and tells you which way to move the start and by how much. When the runner is not at the take-off point and no `to` run-up is written, it warns "will jump N person heights". To override by hand, write `wx0` / `wx1` as before. Both samples now have no coordinates (only `start_x`), and the positions differ from the earlier hand-written ones by less than 0.2 px.

## How high an obstacle can be used (`tools/sweep_heights.py`, v1.2.1)

When the same action is used with a different obstacle height, whether the hands reach, whether the feet go through the obstacle and whether the pose is pushed up by the ground all change. `python3 tools/sweep_heights.py` sweeps the heights for every action and checks frame by frame (hands on the top surface of the obstacle, feet and knees not through the obstacle, pose not pushed up by the ground, hip / fall consistent with common sense). The continuous range that passes is written into the action's `rise_range`; when `build` meets an obstacle outside the range, it warns "X is N m high, outside the range checked for this action".

| Action | Height used in the sample | Range that passes the check | Why the range stops at each end |
|---|---|---|---|
| `speed_vault` speed vault | 0.96 m (0.55 person heights) | **0.79–1.14 m** (0.45–0.65 person heights) | Lower: the pose would have to sink below the ground (that is stepping over, not a vault). Higher: the hips would have to rise above 1.75 m, beyond what a person can jump |
| `climb_up` climb onto the platform | 2.19 m (1.25 person heights) | **2.0–2.9 m** (1.15–1.65 person heights) | Lower: the feet would touch the ground while hanging (no longer a hang). Higher: a standing jump plus reach cannot get to the wall edge |
| `drop` jump down | 2.19 m (1.25 person heights) | **0.9–3.15 m** (0.5–1.8 person heights) | Lower: it is only stepping down a stair. Higher: the landing needs a cushion beyond a roll. **The default duration scales with the square root of the height** (free fall, g ≈ 9.8), so you do not tune `dur` by hand |

At the two ends of a range, "how high a person can jump and how high they can reach" is a judgement, not a measurement. It is written in the constants of `tools/sweep_heights.py` and can be changed. After changing an action or pose, rerun `python3 tools/sweep_heights.py --write`; `test_parkour.py` checks that the range in `actions.json` agrees with the sweep result (passes at the edge, fails one step further). Visually only a few boundary heights were spot-checked, not every height.

## Problems found by testing and already fixed (`engine/tests/test_parkour.py`)
- During the climb the feet and knees went as deep as 179 px into the wall (the knee turned inside the wall) → first pull up and press until the hips are higher than the wall edge, then fold the legs and lift the knee, and finally put the foot on the platform.
- In the speed vault the front foot of the run-up poked 90 px into the box → the travel before take-off is slowed with `x_prof`, and the legs fold earlier.
- The hands could not reach the box top (60 px off) → adjusted the hip height and the travel curve; the deviation inside the grab window is now 0.
- In the middle frames of the roll a limb rotated an extra turn → the action got `unwrap`, and blending takes the short way around.
- After the drop the landing still carried the flight of the platform height → the test guarantees `lift ≤ 1 px` on the landing frame.

## Not done yet / limits
- **How well a video model follows this reference video has not been tested** (same as the other scenarios of the pack). For the first use, verify with a 4–6 second small sample first (only shot 2 or only shot 4).
- Obstacle crossing, climbing, leaping, dropping and rolling only have the side view; rear / head-on only have run and stand. There is no wall run, flip, hanging swing or balance beam; no 3/4 view, orbit or pan; in the overhead view the runner is only a little person marker (no roll pose); the round bollards, L walls, pipe frames and sloped walls exist only in the venue figure, and the side-view engine has no actions for them yet.
- The legs of the speed vault "swing past on one side"; from the side they overlap the outline of the box (depth cannot be seen). The test relaxes this to 48 px.
- VN: the multi-camera sample has been built in project 65 "body-pose parkour multi-camera 10s" (the side and close-up / extreme close-up shots use SVG page flipping + keyframes; the rear / head-on / overhead shots are rendered clips via `add_overlay`; the id table is `multi-camera/vn-items.json`). The previews at 17 time points agree with the local render; **not exported**.
- VN: the venue figure project ("body-pose parkour venue figure", project 63) and the 10-second sample project ("body-pose parkour 10s six shots", project 64, id table `10s/vn-items.json`) have both been built from plan.json; the previews at 18 time points agree with the local render; **neither has been exported**. How `follow_y` is done in the VN plan: the world SVG fills the whole frame and moves up and down inside the SVG, and the person follows it with keyframes.

## Rear / head-on run sample (`run-views/`, 4.5 seconds)
A small sample of the new rear and head-on runs (`engine/frontal.py`) on an empty stretch of the course: a rear chase of 2.2 seconds cut to a head-on shot of 2.3 seconds. There is one timeline (`timeline.json`) and the four drawing styles are rendered from it with `--style flat|skeleton|outline|tube`. It has only two shots and nothing but `start_x` for a position, so it works as the smallest template for checking a reference video.
