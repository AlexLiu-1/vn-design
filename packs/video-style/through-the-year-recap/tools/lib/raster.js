'use strict';
// Path transforms and an anti-aliased scanline fill (non-zero winding, like GDI+ FillMode.Winding). No dependencies.
// A path is { x, y, segs: [ { type: 'L', x, y } | { type: 'Q', cx, cy, x, y } ] } (a closed contour), y down.

// affine matrix as [a, b, c, d, e, f]: x' = a*x + c*y + e, y' = b*x + d*y + f
const IDENT = [1, 0, 0, 1, 0, 0];
function mul(m1, m2) { // apply m1 first, then m2
  return [m2[0] * m1[0] + m2[2] * m1[1], m2[1] * m1[0] + m2[3] * m1[1], m2[0] * m1[2] + m2[2] * m1[3], m2[1] * m1[2] + m2[3] * m1[3],
    m2[0] * m1[4] + m2[2] * m1[5] + m2[4], m2[1] * m1[4] + m2[3] * m1[5] + m2[5]];
}
const translate = (tx, ty) => [1, 0, 0, 1, tx, ty];
const scale = (sx, sy) => [sx, 0, 0, sy, 0, 0];

function transform(paths, m) {
  const P = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  return paths.map(p => {
    const [x, y] = P(p.x, p.y);
    return { x, y, segs: p.segs.map(s => {
      const [ex, ey] = P(s.x, s.y);
      if (s.type === 'L') return { type: 'L', x: ex, y: ey };
      const [cx, cy] = P(s.cx, s.cy);
      return { type: 'Q', cx, cy, x: ex, y: ey };
    }) };
  });
}

// closed polygons (flat arrays [x0, y0, x1, y1, ...]) of the paths; curves are cut so that the error stays below tol pixels
function flatten(paths, tol = 0.02) {
  return paths.map(p => {
    const pts = [p.x, p.y];
    let px = p.x, py = p.y;
    for (const s of p.segs) {
      if (s.type === 'L') { pts.push(s.x, s.y); }
      else {
        const dd = Math.hypot(px - 2 * s.cx + s.x, py - 2 * s.cy + s.y);
        const n = Math.max(2, Math.ceil(Math.sqrt(dd / (4 * tol))));
        for (let i = 1; i <= n; i++) {
          const t = i / n, u = 1 - t;
          pts.push(u * u * px + 2 * u * t * s.cx + t * t * s.x, u * u * py + 2 * u * t * s.cy + t * t * s.y);
        }
      }
      px = s.x; py = s.y;
    }
    return pts;
  });
}

function bounds(polys) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of polys) for (let i = 0; i < p.length; i += 2) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1]; }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

// Fill the polygons into `cov` (Float32Array W*H, values 0..1), white-on-black style: coverage is combined as a union
// (1 - (1-old)(1-new)), like drawing the same colour twice. clip = [x0, y0, x1, y1] in pixels (fractions allowed).
const SUB = 8;
function fill(cov, W, H, polys, clip) {
  const cx0 = Math.max(0, clip ? clip[0] : 0), cy0 = Math.max(0, clip ? clip[1] : 0);
  const cx1 = Math.min(W, clip ? clip[2] : W), cy1 = Math.min(H, clip ? clip[3] : H);
  if (cx1 <= cx0 || cy1 <= cy0) return;
  const edges = [];
  for (const p of polys) {
    const n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x0 = p[i * 2], y0 = p[i * 2 + 1], x1 = p[j * 2], y1 = p[j * 2 + 1];
      if (y0 === y1) continue;
      edges.push(y0 < y1 ? [x0, y0, x1, y1, 1] : [x1, y1, x0, y0, -1]);
    }
  }
  if (!edges.length) return;
  let ymin = Infinity, ymax = -Infinity;
  for (const e of edges) { if (e[1] < ymin) ymin = e[1]; if (e[3] > ymax) ymax = e[3]; }
  const rowA = Math.max(Math.floor(cy0), Math.floor(ymin)), rowB = Math.min(Math.ceil(cy1), Math.ceil(ymax));
  const acc = new Float32Array(W);
  const xs = [], ds = [];
  for (let y = rowA; y < rowB; y++) {
    acc.fill(0);
    let touched = false, lo = W, hi = -1;
    for (let s = 0; s < SUB; s++) {
      const sy = y + (s + 0.5) / SUB;
      if (sy < cy0 || sy >= cy1) continue;
      xs.length = 0; ds.length = 0;
      for (const e of edges) {
        if (sy >= e[1] && sy < e[3]) { xs.push(e[0] + (sy - e[1]) * (e[2] - e[0]) / (e[3] - e[1])); ds.push(e[4]); }
      }
      if (!xs.length) continue;
      const idx = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
      let wind = 0;
      for (let k = 0; k < idx.length - 1; k++) {
        wind += ds[idx[k]];
        if (wind === 0) continue;
        let a = Math.max(xs[idx[k]], cx0), b = Math.min(xs[idx[k + 1]], cx1);
        if (b <= a) continue;
        const ia = Math.floor(a), ib = Math.min(W - 1, Math.floor(b));
        if (ia === ib) acc[ia] += (b - a) / SUB;
        else {
          acc[ia] += (ia + 1 - a) / SUB;
          for (let x = ia + 1; x < ib; x++) acc[x] += 1 / SUB;
          acc[ib] += (b - ib) / SUB;
        }
        touched = true; if (ia < lo) lo = ia; if (ib > hi) hi = ib;
      }
    }
    if (!touched) continue;
    const o = y * W;
    for (let x = lo; x <= hi; x++) {
      const c = acc[x] > 1 ? 1 : acc[x];
      if (c > 0) cov[o + x] = 1 - (1 - cov[o + x]) * (1 - c);
    }
  }
}

// coverage -> RGBA bytes, white on black
function toRGBA(cov, W, H) {
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { const v = Math.round(cov[i] * 255); out[i * 4] = v; out[i * 4 + 1] = v; out[i * 4 + 2] = v; out[i * 4 + 3] = 255; }
  return out;
}

module.exports = { IDENT, mul, translate, scale, transform, flatten, bounds, fill, toRGBA };
