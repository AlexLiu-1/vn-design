#!/usr/bin/env node
// Measures a matte image (white digits on black): the vertical extent of the digits and the base bar of the third digit,
// i.e. where the zoom point goes. Re-measure it after changing the font or the year text.
//   node scan_matte.js <matte.png> [--row-offset 20]
'use strict';
const fs = require('fs');
const { parse, fail } = require('./lib/args');
const png = require('./lib/png');

const a = parse(process.argv.slice(2), { 'row-offset': 20 });
const file = a.pos[0] || a.get('png');
if (!file || file === true || !fs.existsSync(file)) fail('usage: node scan_matte.js <matte.png> [--row-offset 20]');
const rowOffset = a.num('row-offset');
const img = png.decode(fs.readFileSync(file));
const W = img.width, H = img.height;
const isWhite = (x, y) => png.pixelRed(img, x, y) > 128;
const r1 = v => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');

let top = -1, bot = -1;
for (let y = 0; y < H; y++) {
  let any = false;
  for (let x = 0; x < W; x += 4) if (isWhite(x, y)) { any = true; break; }
  if (any) { if (top < 0) top = y; bot = y; }
}
console.log(`vertical extent: top=${top} bottom=${bot}  (top%=${r1(top / H * 100)} bottom%=${r1(bot / H * 100)})`);

const row = bot - rowOffset;
const runs = [];
let inRun = false, start = 0;
for (let x = 0; x < W; x++) {
  const w = isWhite(x, row);
  if (w && !inRun) { start = x; inRun = true; }
  if (!w && inRun) { runs.push([start, x - 1]); inRun = false; }
}
console.log(`row y=${row} runs: ` + runs.map(r => `[${r[0]}-${r[1]}]`).join(' '));
if (runs.length >= 3) {
  const x0 = runs[2][0];
  console.log(`third run (3rd digit base) x: ${runs[2][0]}..${runs[2][1]}  => x% ${r1(runs[2][0] / W * 100)}..${r1(runs[2][1] / W * 100)}`);
  const cx = x0 + 25;
  let y = bot - 3; // start 3 px up: the very last row is anti-aliased
  while (isWhite(cx, y) && y > 0) y--;
  console.log(`base bar at column x=${cx}; y from ${y + 1} to ${bot}  => y% ${r1((y + 1) / H * 100)}..${r1(bot / H * 100)}  thickness%=${r1((bot - y) / H * 100)}`);
}
