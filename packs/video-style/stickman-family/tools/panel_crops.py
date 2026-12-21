"""Find the real gutters of a storyboard grid and print safe 16:9 crops per panel.
usage: python3 -I panel_crops.py IMAGE ROWS COLS [INSET_PX]
A gutter is a run of columns/rows that is near-pure white along the whole image."""
import json, sys
from PIL import Image

def gutters(vals, thr):
    runs, s = [], None
    for i, v in enumerate(vals):
        if v >= thr and s is None: s = i
        if v < thr and s is not None: runs.append((s, i - 1)); s = None
    if s is not None: runs.append((s, len(vals) - 1))
    return runs

def panel_edges(runs, total, n):
    # keep the n-1 widest runs that are not at the very border; rebuild n segments
    inner = [r for r in runs if r[0] > 4 and r[1] < total - 5]
    inner = sorted(sorted(inner, key=lambda r: r[1] - r[0], reverse=True)[:n - 1])
    edges, start = [], 0
    for a, b in inner: edges.append((start, a - 1)); start = b + 1
    edges.append((start, total - 1))
    return edges

def main(path, rows, cols, inset=14):
    im = Image.open(path).convert('L'); W, H = im.size; px = im.load()
    colv = [sum(1 for y in range(0, H, 3) if px[x, y] >= 251) / len(range(0, H, 3)) for x in range(W)]
    rowv = [sum(1 for x in range(0, W, 3) if px[x, y] >= 251) / len(range(0, W, 3)) for y in range(H)]
    cx = panel_edges(gutters(colv, 0.9), W, cols); ry = panel_edges(gutters(rowv, 0.9), H, rows)
    out = []
    for r, (y0, y1) in enumerate(ry):
        for c, (x0, x1) in enumerate(cx):
            a, b, w, h = x0 + inset, y0 + inset, (x1 - x0 + 1) - 2 * inset, (y1 - y0 + 1) - 2 * inset
            if w / h > 16 / 9: nw = h * 16 / 9; a += (w - nw) / 2; w = nw
            else: nh = w * 9 / 16; b += (h - nh) / 2; h = nh
            out.append({"panel": r * cols + c + 1, "crop": {"x": round(a / W, 4), "y": round(b / H, 4), "width": round(w / W, 4), "height": round(h / H, 4)}})
    print(json.dumps({"size": [W, H], "col_edges": cx, "row_edges": ry, "panels": out}))

if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 14)
