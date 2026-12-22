#!/usr/bin/env node
// Numbered contact sheets from the thumbnails of thumbs.sh (000.jpg, 001.jpg ...): sheet0.png, sheet1.png ...
//   node make_sheets.js --th-dir <thumbs folder> --out-dir <sheets folder> [--cols 12] [--per-sheet 96]
// Needs Node and ffmpeg (on PATH, or FF=<path to ffmpeg>). The same on Windows, macOS and Linux.
'use strict';
const fs = require('fs');
const path = require('path');
const { parse, fail } = require('./lib/args');
const F = require('./lib/ffmpeg');
const jpeg = require('./lib/jpeg');
const png = require('./lib/png');
const bit = require('./lib/bitfont');

const a = parse(process.argv.slice(2), { cols: 12, 'per-sheet': 96 });
const thDir = a.get('thdir'), outDir = a.get('outdir'), cols = a.num('cols'), per = a.num('persheet');
if (!thDir || thDir === true || !fs.existsSync(thDir)) fail('usage: node make_sheets.js --th-dir <thumbs folder> --out-dir <sheets folder>');
if (!outDir || outDir === true) fail('pass --out-dir <folder>');
const ff = F.ffmpeg();
fs.mkdirSync(outDir, { recursive: true });
const files = fs.readdirSync(thDir).filter(n => /\.jpg$/i.test(n)).sort();
const tw = 120, th = 200;
let sheet = 0;
for (let start = 0; start < files.length; start += per) {
  const n = Math.min(per, files.length - start), rows = Math.ceil(n / cols);
  const W = cols * tw, H = rows * th, buf = Buffer.alloc(W * H * 3); // black
  for (let i = 0; i < n; i++) {
    const f = path.join(thDir, files[start + i]);
    const inf = jpeg.info(f), r = Math.min(tw / inf.width, th / inf.height);
    const w = Math.max(1, Math.floor(inf.width * r)), h = Math.max(1, Math.floor(inf.height * r));
    const rgb = F.decodeRGB(ff, f, `scale=${w}:${h}:flags=bicubic`);
    const x0 = (i % cols) * tw + Math.floor((tw - w) / 2), y0 = Math.floor(i / cols) * th + Math.floor((th - h) / 2);
    for (let y = 0; y < h; y++) rgb.copy(buf, ((y0 + y) * W + x0) * 3, y * w * 3, (y + 1) * w * 3);
    const label = String(parseInt(path.basename(files[start + i], path.extname(files[start + i])), 10));
    const lx = (i % cols) * tw + 2, ly = Math.floor(i / cols) * th + 1;
    bit.draw(buf, W, H, label, lx + 1, ly + 1, 2, [0, 0, 0]);
    bit.draw(buf, W, H, label, lx, ly, 2, [255, 255, 0]);
  }
  fs.writeFileSync(path.join(outDir, `sheet${sheet}.png`), png.encode(W, H, 3, buf));
  sheet++;
}
console.log(`sheets: ${sheet} for ${files.length} thumbnails`);
