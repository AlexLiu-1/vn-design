# Office desk scenario (office-desk)

Front camera: a woman sits behind an office desk facing the camera, with a cup on the desk (left of the frame) and a phone (right of the frame, just a block). **Only the desk, the cup and the phone**: no window, no door and no office (the scenario rule: keep only what is used).

## Actions (8, all front view)
`desk_sit`, `desk_reach_cup`, `desk_lift_cup`, `desk_sip`, `desk_hold_cup`, `desk_release_cup`, `desk_take_phone`, `desk_phone_up`; the vocabulary is in style-card section 3.

## Sample `8.5s/timeline.json` (4 shots, 2 + 2.5 + 1 + 3 seconds)
1. Medium shot, the camera pulling out slowly (inside a segment `scale0/scale1` 3.0 → 2.2, with `focus` given as a numeric height so that the desk top stays where it is): the right hand reaches for the cup in 0.6 s, grips it and raises it to the chest in 1.4 s
2. Medium close-up (2.5 s): about 0.6 s to lift it to the lips, about 0.7 s at the lips (tilt, swallow), about 1.1 s to put it back on the desk, the hand still on the cup (`desk_sip`)
3. Close-up: the hand rests on the cup, then lets go and leaves the cup wall (`desk_hold_cup` → `desk_release_cup`; `focus` uses the numeric height 0.43 to frame the desk top in the lower middle of the picture)
4. Medium close-up: the left hand picks up the phone and raises it to the chest (`desk_take_phone` → `desk_phone_up`, the phone is in the hand from second 6)

The hand speed is capped by a test (< 1.2 m/s, a pause at the lips of at least 0.25 s). The last pose of each shot = the first pose of the next shot (cutting on the action). To generate it:

```bash
python3 -m engine.build scenarios/office-desk/8.5s/timeline.json OUT/ --style skeleton --video
```

## Limits
- There is only one front view: the "front left", "front right" and "slightly high" camera positions of a script are not drawn, and between shots only the shot size and the position of the person in the frame change; write oblique angles into the video prompt.
- Looking down at the phone cannot be drawn in the front view (the head can only tilt left and right); it is written in the text of the action script.
- The desk and the phone are not in the VN plan (`plan.json`); this sample is rendered locally with `--video`.
- How well a video model follows this reference video has not been tested.
