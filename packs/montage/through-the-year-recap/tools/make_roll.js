#!/usr/bin/env node
// Renders the rolling-year matte as a PNG frame sequence f000.png ... (30 fps, 0.1-2.5 s -> 72 frames, 1920x1080, white digits on black).
// Encode it afterwards, e.g.:  ffmpeg -framerate 30 -i f%03d.png -c:v libx264 -pix_fmt yuv420p -b:v 16M roll.mp4   (or -c:v h264_mf on Windows)
//   node make_roll.js --out-dir <frames folder> --font <path to a bold geometric .ttf, e.g. Poppins ExtraBold>
'use strict';
const fs = require('fs');
const { parse, fail } = require('./lib/args');
const ttf = require('./lib/ttf');
const R = require('./lib/raster');
const png = require('./lib/png');
const { W, H, inkBounds, yearMatrix } = require('./lib/layout');

const a = parse(process.argv.slice(2));
const outDir = a.get('outdir'), fontFile = a.get('font', a.get('fontfile'));
if (!outDir || outDir === true) fail('pass --out-dir <folder for the frames>');
if (!fontFile || fontFile === true || !fs.existsSync(fontFile)) fail('pass --font <path to a .ttf font file>');
let font;
try { font = ttf.load(fontFile); } catch (e) { fail(e.message); }
fs.mkdirSync(outDir, { recursive: true });

const fps = 30;
// one coordinate system for every string, derived from the final "2026"
const L = yearMatrix(font, '2026');
const top = L.ty, digitH = L.rb.height * L.s, gap = 0.09 * H, step = digitH + gap;
const lb = inkBounds(font, '20');
const splitX = (lb.x + lb.width - L.rb.x) * L.s + L.tx + 0.5 * (((L.rb.width * L.s) / 4) * 0.15);
const vals = ['2021', '2022', '2023', '2024', '2025', '2026'];
const starts = [0.3, 0.55, 0.85, 1.15, 1.65], durs = [0.25, 0.25, 0.28, 0.40, 0.60];
const t0 = 0.1, t1 = 2.5;
const n = Math.floor((t1 - t0) * fps + 1e-9);

const base = vals.map(v => R.flatten(R.transform(ttf.textPaths(font, v, 400), L.m(0)), 0.02));
const shifted = (polys, dy) => polys.map(p => { const q = p.slice(); for (let i = 1; i < q.length; i += 2) q[i] += dy; return q; });

for (let i = 0; i < n; i++) {
  const t = t0 + i / fps;
  let p = 0;
  for (let k = 0; k < 5; k++) {
    if (t >= starts[k] + durs[k]) p = k + 1;
    else if (t > starts[k]) { const u = (t - starts[k]) / durs[k]; p = k + (1 - Math.pow(1 - u, 3)); }
  }
  const ai = Math.floor(p + 1e-9), f = p - ai;
  const cov = new Float32Array(W * H);
  R.fill(cov, W, H, base[ai], [0, 0, splitX, H]); // the static "20", left of the split
  const band = [splitX, top - gap, W, top - gap + digitH + 2 * gap]; // the rolling pair, right of the split
  R.fill(cov, W, H, shifted(base[ai], -f * step), band);
  if (ai < 5 && f > 0) R.fill(cov, W, H, shifted(base[ai + 1], (1 - f) * step), band);
  fs.writeFileSync(`${outDir}/f${String(i).padStart(3, '0')}.png`, png.encode(W, H, 4, R.toRGBA(cov, W, H)));
}
console.log(`frames=${n} splitX=${Math.round(splitX)} step=${Math.round(step)}`);
