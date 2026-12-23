#!/usr/bin/env python3
"""Line-chart generator for scene 6 (and any chart in this style).

Prints JSON for VN add_overlay calls: thin rotated colour rectangles that follow a
smooth (Catmull-Rom) curve through your points, plus the polygon for the area-fill
custom mask. Pure Python, no input files, no network. Output goes to stdout.

  python3 gen_line_chart.py            # uses the sample points from tokens.json
  python3 gen_line_chart.py --points "95,1455 180,1433 ..." --t0 8.5 --span 0.5
"""
import argparse, json, math
W, H = 1080, 1920
SAMPLE = [(95,1455),(180,1433),(248,1443),(308,1377),(342,1368),(420,1395),(503,1338),
          (578,1377),(660,1308),(743,1355),(825,1290),(900,1332),(982,1305)]

def fr(x, y, w, h):
    return {"x": round(x/W, 5), "y": round(y/H, 5), "width": round(w/W, 5), "height": round(h/H, 5)}

def catmull(p0, p1, p2, p3, t):
    return tuple(0.5*((2*p1[i]) + (-p0[i]+p2[i])*t + (2*p0[i]-5*p1[i]+4*p2[i]-p3[i])*t*t
                      + (-p0[i]+3*p1[i]-3*p2[i]+p3[i])*t**3) for i in (0, 1))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--points", help='"x,y x,y ..." in 1080x1920 pixels (default: sample)')
    ap.add_argument("--y-top", type=float, default=1420, help="mapped y of the highest ref value")
    ap.add_argument("--y-scale", type=float, default=1.39)
    ap.add_argument("--y-ref0", type=float, default=1290)
    ap.add_argument("--baseline", type=float, default=1690)
    ap.add_argument("--thickness", type=float, default=6)
    ap.add_argument("--t0", type=float, default=8.5, help="time the first segment appears")
    ap.add_argument("--span", type=float, default=0.5, help="seconds over which the line draws")
    ap.add_argument("--end", type=float, default=9.5, help="time all segments end")
    ap.add_argument("--color", default="#F44F21")
    a = ap.parse_args()
    pts = SAMPLE if not a.points else [tuple(map(float, p.split(","))) for p in a.points.split()]
    pts = [(x, a.y_top + (y - a.y_ref0)*a.y_scale) for x, y in pts]
    P = [pts[0]] + pts + [pts[-1]]
    sm = []
    for i in range(1, len(P)-2):
        for s in range(3):
            sm.append(catmull(P[i-1], P[i], P[i+1], P[i+2], s/3))
    sm.append(pts[-1])
    n = len(sm) - 1
    segs = []
    for i in range(n):
        (ax, ay), (bx, by) = sm[i], sm[i+1]
        L = math.hypot(bx-ax, by-ay) + 3
        ang = math.degrees(math.atan2(by-ay, bx-ax))
        cx, cy = (ax+bx)/2, (ay+by)/2
        t = round(a.t0 + i*a.span/n, 3)
        segs.append({"color": a.color, "atSec": t, "durationSec": round(a.end - t, 3),
                     "frame": fr(cx - L/2, cy - a.thickness/2, L, a.thickness), "rotation": round(ang, 2)})
    x0, x1 = pts[0][0], pts[-1][0]
    ytop = min(p[1] for p in pts) - 20
    poly = [{"x": round((x-x0)/(x1-x0), 4), "y": round((y-ytop)/(a.baseline-ytop), 4)} for x, y in pts] + [{"x": 1, "y": 1}, {"x": 0, "y": 1}]
    area = {"color": a.color, "opacity": 0.18, "atSec": a.t0 + 0.2, "durationSec": round(a.end - a.t0 - 0.2, 3),
            "frame": fr(x0, ytop, x1-x0, a.baseline-ytop)}
    print(json.dumps({"segments": segs, "end_dot_center_px": [x1, pts[-1][1]],
                      "area_overlay": area, "area_mask_points": poly,
                      "notes": "add segments in chunks of at most 30 per add_overlay call; then set_mask shape custom with area_mask_points on the area overlay (VN Pro)"}, indent=1))

if __name__ == "__main__":
    main()
