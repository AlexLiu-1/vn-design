"""Sweep an obstacle height for each height-dependent parkour action and report which heights still work.

  python3 tools/sweep_heights.py [--write]        run from the pack folder

For every height the action is placed with the standard approach (the same offsets the samples use), resolved by the real engine, and
checked frame by frame: hands on the obstacle top (`grab_error`), feet and knees outside the obstacle (`penetration`), the floor under the
feet where the action starts and ends (the engine's own warnings). `--write` stores the passing range in each action's `rise_range` (scenarios/parkour/actions.json),
which `build` reads (action key `rise_range`) to warn when an obstacle is outside it. Heights are in body heights (1 = 1.75 m).
"""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from engine.check import allowed_depth, fall_g, floor_clamp, grab_error, peak_hip, penetration  # noqa: E402
from engine.library import Library  # noqa: E402
from engine.timeline import auto_span, resolve_shots  # noqa: E402
from engine.venue import obstacles  # noqa: E402

VENUE = ROOT / "scenarios/parkour/venue.json"
# action -> (facility id, nominal height, heights to try, segment builder from the facility)
CASES: dict[str, tuple[str, float, list[float], Any]] = {
    "speed_vault": ("B1", 0.55, [round(0.25 + 0.05 * k, 2) for k in range(0, 16)], {"action": "speed_vault", "obstacle": "B1"}),
    "climb_up": ("P1", 1.25, [round(0.8 + 0.05 * k, 2) for k in range(0, 21)], {"action": "climb_up", "obstacle": "P1"}),
    "drop": ("P2", 1.25, [round(0.4 + 0.05 * k, 2) for k in range(0, 29)], {"action": "drop", "obstacle": "P2", "on": "P2"}),
}


# What "still works" means beyond geometry (judgement calls, written down so they can be argued with):
#  - the pose is not pushed through the floor (a hang with the feet on the ground is another move), checked for the actions whose poses are
#    placed by hip height (vault, climb); the drop's few px are spline ringing at the landing;
#  - a vault does not need a hip higher than a person jumps (1.75 m);
#  - a standing jump plus reach tops out near 2.9 m, so a wall higher than that is not climbed by hanging from it;
#  - a drop looks like gravity (7-13 m/s^2, not floaty or snapping) and a fall under 0.9 m is a step down, not this move.
CLAMP_PX, VAULT_HIP, G_RANGE = 8.0, 1.0, (7.0, 13.0)
CLIMB_MAX, DROP_MIN, DROP_MAX = 1.65, 0.5, 1.8


def run_case(lib: Library, venue: dict[str, Any], action: str, h: float) -> dict[str, Any]:
    fid, _, _, seg = CASES[action]
    v = json.loads(json.dumps(venue))
    f = next(x for x in v["facilities"] if x["id"] == fid)
    f["h"] = h
    obs = {o["id"]: o for o in obstacles(v)}
    # the move places itself from its obstacle (`auto`); the runner is put at its take-off point so nothing else is in the way
    x0 = auto_span(lib.action(action), seg, obs[fid], 0.0, 0.0, list(obs.values()))[0]  # type: ignore[index]
    with tempfile.TemporaryDirectory() as tmp:
        vp = Path(tmp) / "venue.json"
        vp.write_text(json.dumps(v), encoding="utf-8")
        tl = {"venue": str(vp), "start_x": x0, "shots": [{"camera": "follow", "scale": 0.9, "segments": [{**seg, "facing": "right"}]}]}
        shots = resolve_shots(tl, lib)
    rs = shots[0].rs
    seg = rs.segs[0]
    miss = grab_error(lib, rs, seg)
    depth, when, which = penetration(lib, rs, seg)
    warns = list(seg.warnings)
    clamp = floor_clamp(lib, rs, seg)
    hip = peak_hip(lib, rs, seg)
    g = fall_g(lib, seg, h, 1.75) if action == "drop" else 0.0
    why = []
    if miss > 2.0:
        why.append(f"hands {miss:.0f} px off")
    if depth > allowed_depth(action):
        why.append(f"feet {depth:.0f} px in")
    if action != "drop" and clamp > CLAMP_PX:
        why.append(f"pose pushed {clamp:.0f} px below the floor")
    if action == "speed_vault" and hip > VAULT_HIP:
        why.append(f"hip {hip * 1.75:.2f} m high")
    if action == "drop" and not G_RANGE[0] <= g <= G_RANGE[1]:
        why.append(f"fall looks like g = {g:.1f}")
    if action == "climb_up" and h > CLIMB_MAX:
        why.append(f"{h * 1.75:.2f} m is more than a standing jump and reach gets a hand to")
    if action == "drop" and not DROP_MIN <= h <= DROP_MAX:
        why.append("a fall this short is a step, this long needs more than a squat to land")
    why += [w[:70] for w in warns]
    return {"h": h, "m": round(h * 1.75, 2), "grab_miss_px": round(miss, 1), "depth_px": round(depth, 1), "clamp_px": round(clamp, 1),
            "hip_m": round(hip * 1.75, 2), "g": round(g, 1), "ok": not why, "why": why}


def passing_range(rows: list[dict[str, Any]], nominal: float) -> tuple[float, float] | None:
    """The unbroken run of passing heights that contains the nominal height."""
    i = next((k for k, r in enumerate(rows) if abs(r["h"] - nominal) < 1e-6), None)
    if i is None or not rows[i]["ok"]:
        return None
    lo = hi = i
    while lo > 0 and rows[lo - 1]["ok"]:
        lo -= 1
    while hi < len(rows) - 1 and rows[hi + 1]["ok"]:
        hi += 1
    return rows[lo]["h"], rows[hi]["h"]


def sweep(lib: Library | None = None) -> dict[str, Any]:
    lib = lib or Library()
    venue = json.loads(VENUE.read_text(encoding="utf-8"))
    out: dict[str, Any] = {}
    for action, (fid, nominal, heights, _) in CASES.items():
        rows = [run_case(lib, venue, action, h) for h in heights]
        rng = passing_range(rows, nominal)
        out[action] = {"obstacle": fid, "nominal": nominal, "range": list(rng) if rng else None,
                       "range_m": [round(rng[0] * 1.75, 2), round(rng[1] * 1.75, 2)] if rng else None, "rows": rows}
    return out


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true", help="write scenarios/parkour/height-ranges.json")
    a = ap.parse_args(argv)
    res = sweep()
    for action, r in res.items():
        print(f"\n{action}  (obstacle {r['obstacle']}, nominal {r['nominal']} = {r['nominal'] * 1.75:.2f} m)  passing range: "
              f"{r['range']} body heights = {r['range_m']} m")
        for row in r["rows"]:
            print(f"  h {row['h']:.2f} ({row['m']:.2f} m)  hands off {row['grab_miss_px']:5.1f} px  feet in {row['depth_px']:5.1f} px  "
                  f"clamp {row['clamp_px']:5.1f}  hip {row['hip_m']:.2f} m  g {row['g']:4.1f}  {'ok' if row['ok'] else 'FAIL: ' + '; '.join(row['why'])}")
    if a.write:                                    # the passing range goes into the action itself, where `build` reads it
        path = ROOT / "scenarios/parkour/actions.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        for k, v in res.items():
            if v["range"]:
                data["actions"][k]["rise_range"] = v["range"]
            else:
                data["actions"][k].pop("rise_range", None)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print("\nwrote rise_range into scenarios/parkour/actions.json")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
