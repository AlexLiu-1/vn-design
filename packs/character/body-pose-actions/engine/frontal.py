"""Walking and running seen from in front of or behind the figure: the rules, the numbers, and the generator for the key poses.

Why this exists. The rig is a flat joint-angle figure. From the side the arm and leg swing happens in the picture plane, so rotating a joint is
exactly right. From the front or the back the swing happens in DEPTH, toward and away from the camera, and the picture plane shows only a
foreshortening. Drawing that swing by rotating the joint in the plane (the obvious thing) gives a forearm that flies out sideways like a wave
(measured: the hand 142 px off the hip line), and folding the forearm up instead puts the fist at the neck, which a video model reads as
"hands at the face". What real footage shows (two stills from a real runner, seen from the front and from behind):

  * the elbows are bent and flare a little outward (22-36 deg from the vertical), the upper arm is only slightly shortened,
  * the forearm points toward / away from the camera, so it is strongly foreshortened (0.4-0.5 of its length when running),
  * the fists stay between the waist and just below the chest, one a little higher than the other, never at the shoulders, neck or head,
  * the legs swing in depth too: the leg that reaches forward or back is shortened (`len_l` / `len_r`), the feet stay on two lines either
    side of the hip line, the thigh opens outward by a few degrees only.

`python3 tools/gen_frontal.py` prints (or, with --write, writes) the key poses and the actions of every gait here into reusable/poses.json
and reusable/actions.json; the tests fail if the stored poses drift from these tables, and `check.frontal_issues` fails any walking / running
action seen from the front or back (in any scenario) whose limbs break the limits below. To add a gait (jog, march, limp, sneak, ...):
add a row to GAITS, run the tool, look at the contact sheet, then let the tests judge it.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class Limits:
    """What a walking / running action seen from the front or back may do (rig px at scale 1, one body height = 480)."""
    reach_px: float            # the hand's distance from the hip line
    below_shoulder_px: float   # the hand stays at least this far below the shoulder line
    foot_px: float             # the foot's distance from the hip line
    abduct_deg: float          # the thigh's outward angle


WALK_LIMITS = Limits(reach_px=100.0, below_shoulder_px=60.0, foot_px=70.0, abduct_deg=12.0)
RUN_LIMITS = Limits(reach_px=70.0, below_shoulder_px=35.0, foot_px=70.0, abduct_deg=12.0)

Arm = tuple[float, float, float, float]      # [elbow-out angle, elbow bend, upper-arm scale, forearm scale] (arm_l / arm_r in a pose spec)


@dataclass(frozen=True)
class Gait:
    name: str                                # the side action it is the front / back version of
    keys: tuple[str, ...]                    # key suffixes of a half cycle (the cycle mirrors itself)
    body: tuple[dict[str, Any], ...]         # per key: torso, head, hx, leg_l, leg_r, len_l, len_r (+ air)
    arm_r_front: tuple[Arm, ...]
    arm_l_front: tuple[Arm, ...]
    arm_r_back: tuple[Arm, ...]
    arm_l_back: tuple[Arm, ...]
    limits: Limits
    cycle: tuple[float, float, float]        # seconds: default, lowest, highest
    label: tuple[str, str]                   # (front, back)
    prompt_en: tuple[str, str]


RUN = Gait(
    name="run",
    keys=("contact", "down", "pass", "flight"),
    body=(
        {"torso": 3, "head": -2, "hx": -10, "leg_l": [-3, -3, 0], "leg_r": [6, 6, 0], "len_l": 0.86, "len_r": 0.78},
        {"torso": 4, "head": -2, "hx": -6, "leg_l": [-3, -3, 0], "leg_r": [5, 5, 0], "len_l": 0.8, "len_r": 0.92},
        {"torso": 3, "head": -1, "hx": 0, "leg_l": [-2, -2, 0], "leg_r": [5, 5, 0], "len_l": 1.0, "len_r": 0.66},
        {"torso": 2, "head": -1, "hx": 6, "leg_l": [-5, -5, 0], "leg_r": [4, 4, 0], "len_l": 0.78, "len_r": 0.84, "air": 48},
    ),
    # elbows out ~22-36 deg, forearm 0.4-0.5 (foreshortened), the driving fist at the chest and the other at the waist, in turn
    arm_r_front=((22, -150, 0.85, 0.40), (25, -120, 0.85, 0.40), (28, -85, 0.85, 0.40), (30, -45, 0.85, 0.42)),
    arm_l_front=((-30, 45, 0.85, 0.42), (-28, 85, 0.85, 0.40), (-25, 120, 0.85, 0.40), (-22, 150, 0.85, 0.40)),
    arm_r_back=((28, -150, 0.85, 0.50), (31, -120, 0.85, 0.50), (34, -85, 0.85, 0.50), (36, -45, 0.85, 0.52)),
    arm_l_back=((-36, 45, 0.85, 0.52), (-34, 85, 0.85, 0.50), (-31, 120, 0.85, 0.50), (-28, 150, 0.85, 0.50)),
    limits=RUN_LIMITS,
    cycle=(0.7, 0.5, 0.9),
    label=("Run, head-on (towards the camera)", "Run, seen from behind (away from the camera)"),
    prompt_en=(
        "Runs straight at the camera: elbows bent at right angles and flaring slightly out, the forearms foreshortened, the fists alternating between the belly and "
        "just below the chest (one near the waist while the other is a little higher), never raised to the shoulders or beside the face, and never flung out to the "
        "sides, knees high, two flight phases per stride, hips swaying a little, getting closer and larger.",
        "Runs away from the camera, seen from behind, the way a real runner does: elbows bent at right angles and flaring slightly out, the forearms foreshortened, the "
        "fists alternating between the waist and just below the chest (one near the waist while the other is a little higher), never raised to the shoulders, the neck "
        "or behind the head, and never flung out to the sides, knees high, two flight phases per stride, the shoulders rocking a little, getting farther and smaller."),
)

WALK = Gait(
    name="walk",
    keys=("contact", "down", "pass", "up"),
    body=(
        {"torso": 2, "head": -1, "hx": -8, "leg_l": [-3, -3, 0], "leg_r": [4, 4, 0], "len_l": 1.0, "len_r": 0.86},
        {"torso": 2, "head": -1, "hx": -8, "leg_l": [-3, -3, 0], "leg_r": [3, 3, 0], "len_l": 1.0, "len_r": 0.76},
        {"torso": 1, "head": 0, "hx": -5, "leg_l": [-2, -2, 0], "leg_r": [3, 3, 0], "len_l": 1.0, "len_r": 0.80},
        {"torso": 0, "head": 0, "hx": -2, "leg_l": [-3, -3, 0], "leg_r": [4, 4, 0], "len_l": 0.98, "len_r": 0.94},
    ),
    # arms hang beside the thighs with the elbows a little bent; the swing in depth only shortens the forearm of the arm that is ahead
    arm_r_front=((9, 6, 0.96, 0.80), (9, 6, 0.98, 0.86), (9, 6, 1.0, 0.94), (9, 6, 1.0, 1.0)),
    arm_l_front=((-9, -6, 1.0, 1.0), (-9, -6, 1.0, 0.94), (-9, -6, 0.98, 0.86), (-9, -6, 0.96, 0.80)),
    arm_r_back=((13, 6, 0.96, 0.82), (13, 6, 0.98, 0.88), (13, 6, 1.0, 0.95), (13, 6, 1.0, 1.0)),
    arm_l_back=((-13, -6, 1.0, 1.0), (-13, -6, 1.0, 0.95), (-13, -6, 0.98, 0.88), (-13, -6, 0.96, 0.82)),
    limits=WALK_LIMITS,
    cycle=(1.0, 0.8, 1.4),
    label=("Walk, head-on (towards the camera)", "Walk, seen from behind (away from the camera)"),
    prompt_en=(
        "Walks naturally straight at the camera: arms hanging loosely with the elbows slightly bent, swinging a little forward and back beside the body (foreshortened "
        "from the front, the hands always by the hips, never flung out to the sides), the feet landing on two lines a hip-width apart, hips swaying a little, getting "
        "closer and larger.",
        "Walks naturally away from the camera, seen from behind: arms hanging loosely with the elbows slightly bent and flaring a little out, swinging a little forward "
        "and back beside the body (foreshortened from behind, the hands always by the hips, never flung out to the sides), the feet landing on two lines a hip-width "
        "apart, the shoulders rocking a little, getting farther and smaller."),
)

GAITS: dict[str, Gait] = {"run": RUN, "walk": WALK}
PREFIX = {"run": ("rf", "rb"), "walk": ("wf", "wb")}


def pose_names(gait: Gait, back: bool) -> list[str]:
    pre = PREFIX[gait.name][1 if back else 0]
    return [f"{pre}_{k}" for k in gait.keys]


def poses(gait: Gait, back: bool) -> dict[str, dict[str, Any]]:
    """The key poses of one gait seen from the front (or the back), as pose specs for reusable/poses.json (front table)."""
    arm_r = gait.arm_r_back if back else gait.arm_r_front
    arm_l = gait.arm_l_back if back else gait.arm_l_front
    out: dict[str, dict[str, Any]] = {}
    for i, name in enumerate(pose_names(gait, back)):
        spec: dict[str, Any] = {"base": "stand_front", **gait.body[i]}
        spec["arm_l"], spec["arm_r"] = list(arm_l[i]), list(arm_r[i])
        out[name] = {k: spec[k] for k in ("base", "torso", "head", "hx", "arm_l", "arm_r", "leg_l", "leg_r", "len_l", "len_r", "air") if k in spec}
    return out


def action(gait: Gait, back: bool) -> dict[str, Any]:
    """The action (a looping, mirroring, travelling cycle) that plays those key poses."""
    i = 1 if back else 0
    a: dict[str, Any] = {
        "view": "back" if back else "front", "kind": "loop-mirror", "cycle_sec": gait.cycle[0], "cycle_range": [gait.cycle[1], gait.cycle[2]],
        "keys": pose_names(gait, back), "travel": True, "stride_of": gait.name, "alt_of": gait.name,
        "label": gait.label[i], "prompt_en": gait.prompt_en[i],
    }
    if back:
        a["pose_view"] = "front"
    return a


def all_poses() -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for g in GAITS.values():
        for back in (False, True):
            out.update(poses(g, back))
    return out


def all_actions() -> dict[str, dict[str, Any]]:
    return {f"{g.name}_{'back' if back else 'front'}": action(g, back) for g in GAITS.values() for back in (False, True)}


def limits_for(action_name: str, cycle_sec: float, alt_of: str | None) -> Limits:
    """The limits that apply to a walking / running action: its gait, or by tempo (a cycle shorter than 0.9 s is a run)."""
    if alt_of in GAITS:
        return GAITS[alt_of].limits
    return RUN_LIMITS if cycle_sec < 0.9 else WALK_LIMITS
