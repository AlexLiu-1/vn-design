import { round1 } from "../util/round.js";
import type { Frames } from "./frames.js";

export type Rgb = [number, number, number];

/** `#RRGGBB` (or `RRGGBB`) as numbers, or null when it is not one. */
export function parseHexColor(text: string): Rgb | null {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(text.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1] as string, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The pixels of a frame within `tolerance` (rgb distance) of a colour, as 1s. */
export function colourMask(rgb: Uint8Array, colour: Rgb, tolerance: number): Uint8Array {
  const n = rgb.length / 3;
  const mask = new Uint8Array(n);
  const t2 = tolerance * tolerance;
  for (let i = 0; i < n; i++) {
    const dr = (rgb[i * 3] as number) - colour[0];
    const dg = (rgb[i * 3 + 1] as number) - colour[1];
    const db = (rgb[i * 3 + 2] as number) - colour[2];
    if (dr * dr + dg * dg + db * db <= t2) mask[i] = 1;
  }
  return mask;
}

/** Where a colour is in one frame, in the video's own pixels (the origin is the top left of the picture asked for). */
export interface Spot {
  t: number;
  /** Share of the picture, 0 to 1. */
  area: number;
  cx: number;
  cy: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Direction of the longest axis in degrees, 0 = horizontal, 90 = vertical, y pointing down; null when the shape is round. */
  angle: number | null;
}

/** Follow a colour through the frames: its area, centre, box and angle in each. `scale` turns frame pixels into video pixels. */
export function followColour(frames: Frames, colour: Rgb, tolerance: number, scale: number): (Spot | null)[] {
  const { width: w, height: h } = frames;
  return frames.data.map((rgb, f) => {
    const mask = colourMask(rgb, colour, tolerance);
    let n = 0;
    let sx = 0;
    let sy = 0;
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!mask[y * w + x]) continue;
        n++;
        sx += x;
        sy += y;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (n < 4) return null;
    const cx = sx / n;
    const cy = sy / n;
    let mxx = 0;
    let myy = 0;
    let mxy = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!mask[y * w + x]) continue;
        mxx += (x - cx) ** 2;
        myy += (y - cy) ** 2;
        mxy += (x - cx) * (y - cy);
      }
    }
    // a shape that is as long one way as the other has no axis worth reporting
    const round = Math.abs(mxx - myy) < 0.05 * (mxx + myy) && Math.abs(mxy) < 0.05 * (mxx + myy);
    let angle = (0.5 * Math.atan2(2 * mxy, mxx - myy) * 180) / Math.PI;
    if (angle < 0) angle += 180;
    angle = round1(angle) % 180;
    return {
      t: round1(frames.timeOf(f) * 1000) / 1000,
      area: Math.round((n / (w * h)) * 10000) / 10000,
      cx: round1((cx + 0.5) * scale),
      cy: round1((cy + 0.5) * scale),
      x: round1(x0 * scale),
      y: round1(y0 * scale),
      width: round1((x1 - x0 + 1) * scale),
      height: round1((y1 - y0 + 1) * scale),
      angle: round ? null : round1(angle),
    };
  });
}

/** How fast the centre moves, in video pixels per second, from the first to the last frame it was seen in, and the biggest step between frames. */
export function speedOf(spots: (Spot | null)[]): { avgPxPerSec: number; maxStepPx: number } | null {
  const seen = spots.filter((s): s is Spot => s !== null);
  if (seen.length < 2) return null;
  const first = seen[0] as Spot;
  const last = seen[seen.length - 1] as Spot;
  let maxStep = 0;
  for (let i = 1; i < seen.length; i++)
    maxStep = Math.max(
      maxStep,
      Math.hypot((seen[i] as Spot).cx - (seen[i - 1] as Spot).cx, (seen[i] as Spot).cy - (seen[i - 1] as Spot).cy),
    );
  const dt = last.t - first.t;
  return {
    avgPxPerSec: dt > 0 ? round1(Math.hypot(last.cx - first.cx, last.cy - first.cy) / dt) : 0,
    maxStepPx: round1(maxStep),
  };
}

type Pt = [number, number];

/** Outer boundaries of the marked blobs, as closed polygons (Moore neighbour tracing), biggest first, tiny ones left out. */
export function traceOutlines(mask: Uint8Array, w: number, h: number, minArea = 12): Pt[][] {
  const seen = new Uint8Array(w * h);
  const out: { pts: Pt[]; area: number }[] = [];
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : (mask[y * w + x] as number));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x] || seen[y * w + x] || at(x - 1, y)) continue;
      // flood fill the blob so that its other left edges (holes inside) are not traced again
      const stack: number[] = [y * w + x];
      let area = 0;
      seen[y * w + x] = 1;
      while (stack.length) {
        const k = stack.pop() as number;
        area++;
        const kx = k % w;
        const ky = Math.floor(k / w);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as Pt[]) {
          const nx = kx + dx;
          const ny = ky + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx] && !seen[ny * w + nx]) {
            seen[ny * w + nx] = 1;
            stack.push(ny * w + nx);
          }
        }
      }
      if (area < minArea) continue;
      // Moore neighbour tracing: walk the ring of neighbours clockwise, starting from where we came from
      const ring: Pt[] = [
        [-1, 0],
        [-1, -1],
        [0, -1],
        [1, -1],
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
      ];
      const indexOf = (dx: number, dy: number): number => ring.findIndex(([rx, ry]) => rx === dx && ry === dy);
      const pts: Pt[] = [[x, y]];
      let px = x;
      let py = y;
      let back = 0;
      let guard = 0;
      do {
        let moved = false;
        for (let k = 1; k <= 8; k++) {
          const idx = (back + k) % 8;
          const nx = px + (ring[idx] as Pt)[0];
          const ny = py + (ring[idx] as Pt)[1];
          if (!at(nx, ny)) continue;
          const prev = ring[(idx + 7) % 8] as Pt;
          back = indexOf(px + prev[0] - nx, py + prev[1] - ny);
          px = nx;
          py = ny;
          moved = true;
          break;
        }
        if (!moved) break;
        pts.push([px, py]);
      } while ((px !== x || py !== y) && ++guard < w * h * 4);
      out.push({ pts, area });
    }
  }
  return out.sort((a, b) => b.area - a.area).map((o) => o.pts);
}

/** Douglas-Peucker: the polygon with fewer points that stays within `eps` pixels of the original. */
function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const [ax, ay] = pts[a] as Pt;
    const [bx, by] = pts[b] as Pt;
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let worst = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i] as Pt;
      const d = Math.abs((by - ay) * px - (bx - ax) * py + bx * ay - by * ax) / len;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at >= 0 && worst > eps) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Douglas-Peucker for a closed outline: the first point is also the last, so cut the ring at the point farthest from it first. */
export function simplifyClosed(pts: Pt[], eps: number): Pt[] {
  const ring =
    pts.length > 1 && pts[0]?.[0] === pts[pts.length - 1]?.[0] && pts[0]?.[1] === pts[pts.length - 1]?.[1]
      ? pts.slice(0, -1)
      : pts;
  if (ring.length < 4) return ring;
  let far = 1;
  let best = -1;
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot((ring[i] as Pt)[0] - (ring[0] as Pt)[0], (ring[i] as Pt)[1] - (ring[0] as Pt)[1]);
    if (d > best) {
      best = d;
      far = i;
    }
  }
  const a = simplify(ring.slice(0, far + 1), eps);
  const b = simplify([...ring.slice(far), ring[0] as Pt], eps);
  return [...a, ...b.slice(1, -1)];
}

/** An SVG path string for polygons, in video pixels. */
export function outlinePath(polys: Pt[][], scale: number): string {
  return polys
    .map(
      (p) =>
        `M${p.map(([x, y]) => `${Math.round((x + 0.5) * scale * 10) / 10} ${Math.round((y + 0.5) * scale * 10) / 10}`).join("L")}Z`,
    )
    .join("");
}
