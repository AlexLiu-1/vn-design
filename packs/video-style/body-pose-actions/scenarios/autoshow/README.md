# Scenario pack: autoshow (car show + runway catwalk)

> A scenario built on top of the general action library (`reusable/`): one runway, one car parked on the runway, a model doing a catwalk, running a hand along the car body, and leaning on the car nose. The actions and poses are in this directory's `actions.json` / `poses.json`, which the engine merges automatically at start-up.

## World and blocking
- The runway is 8 person heights long and 3 person heights wide. The car is parked on the right half of the deck (0.85 from the centre line), nose toward the end of the runway, and stays still throughout. The model walks in a lane 0.1 to the right of the centre line, right beside the car body.
- Shot order: side tracking → front, hand along the car body → close-up lean (4 seconds) → rear, walking away → side, back against the car nose → front close-up.

## Actions in this scenario

| Action | View | Type | Default duration | Key poses | Notes |
|---|---|---|---|---|---|
| `catwalk` | side | loop (mirrored) | cycle 1.15 s (0.95–1.4) | catwalk_contact → down → pass → up | Runway catwalk: stride 383 px/cycle, straighter legs, torso leaning back 2°, head up 4°, small arm swing ±16° [measured]. Feet landing on one line and hip sway cannot be seen from the side, so they rely on the prompt alone [?] |
| `runway_pose` | side | hold | — | runway_pose | Freeze at the end of the runway: feet apart front and back, near-side hand on the hip, far-side arm hanging down, chin slightly raised |
| `catwalk_front` | front | loop (mirrored) | cycle 1.15 s | fcat_contact → down → pass → up, left and right reflected in the second half of the cycle | Walking toward the camera from the front: feet land on the centre line, hips sway left and right (hx ±14), the swing leg is shortened to 0.70–0.82 (foot lifted) [measured] |
| `catwalk_back` | back | loop (mirrored) | cycle 1.15 s | same as above, with the head replaced by the back of the head | Walking away seen from behind; shares the pose table with the front view |
| `runway_pose_front` | front | hold | — | runway_pose_front | Front freeze: left hand on the hip, weight on the right leg, torso tilted -4° |
| `catwalk_front_touch` | front | loop (mirrored, arms do not swap sides) | cycle 1.15 s | fcat_touch_* | Front catwalk with the **right hand (right of the frame) reaching toward the car body and trailing along it** (arm 28°, the car is on the right); legs and hips are the same as `catwalk_front` [measured] |
| `catwalk_back_touch` | back | same as above | cycle 1.15 s | same as above | Walking away seen from behind, the right hand slides along the car body |
| `lean_car_side` | side | sequence | 1.2 s | stand → lean_back_mid → lean_back | **Leaning back against the car nose from the side**: stands directly in front of the nose (the origin is 0.09 person heights in front of the nose), torso leaning back 12°, hips against the front edge of the nose (hip lowered to ≈ the height of the top edge of the nose, both legs stretched forward, knees slightly bent), both hands braced on the edge of the nose behind her [measured] |
| `lean_back_front` | front | hold | — | lean_back_front | **Leaning back against the car nose from the front** (the car is directly behind her): both hands lightly braced on the edge of the nose at her sides (arms ±24°), ankles crossed, head slightly tilted. The same instant as `lean_car_side`, seen from two angles |
| `lean_car_front` | front | hold | — | lean_car_front | **Leaning on the car**: weight on the left leg, ankles crossed, left hand on the hip, right hand resting on the edge of the nose (arm 35°), torso tilted 4°, hip shifted 8 px to the right |

## Adding a new scenario
Copy this directory and rename it (for example `restaurant/`), and put in your own `poses.json` (`base` can inherit the general poses) and `actions.json`. Props (car, chair, ground) currently live in `engine/scene.py`; add new props there.

