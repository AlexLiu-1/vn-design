#!/usr/bin/env node
// measure_card_flips.js - Beat Photo Stack style pack
//
// Finds the moments where a new photo card lands, by comparing the CENTER region of
// consecutive frames. Used on the sample to get the ~0.2 s card interval (evidence PP-C5).
//
// Step 1: save frames with VN extract_frame, 100 frames at timesSec = i/30 + 0.002 (i = 0..99), format png.
//         IMPORTANT: request i/30 + 0.002, NOT a rounded i/30. A request a hair after a frame start is
//         served by the NEXT frame, which skips frames and looks like a lower frame rate (this fooled v1.0 of the pack).
// Step 2: node measure_card_flips.js --frames-dir <folder with frame_001.png ...> [--step 1] [--fps 30]
//
// Notes
// - Default --step 1 = every frame. The label of each line is the index of the later frame of the pair divided by the fps.
// - A big "diff" (about 2x the neighbours) = a new card landed. The first 0.5 s is noisy because the
//   background moves fast, so read the peaks, not absolute values.
// - Output is text: "<seconds>s diff=<mean abs brightness difference 0-255>".
// Needs only Node (14 or later): the same on Windows, macOS and Linux. The old -FramesDir / -Step / -Fps spelling is accepted too.
'use strict';
const fs = require('fs');
const path = require('path');
const { parse, fail } = require('./lib/args');
const png = require('./lib/png');

const a = parse(process.argv.slice(2), { step: 1, fps: 30 });
const dir = a.get('framesdir') || a.pos[0];
if (!dir || dir === true || !fs.existsSync(dir)) fail('usage: node measure_card_flips.js --frames-dir <folder with the png frames> [--step 1] [--fps 30]');
const step = Math.max(1, Math.floor(a.num('step'))), fps = a.num('fps');
const files = fs.readdirSync(dir).filter(n => /\.png$/i.test(n)).sort();
if (!files.length) fail('no .png files in ' + dir);

let prev = null;
const out = [];
for (let i = 0; i < files.length; i += step) {
  const img = png.decode(fs.readFileSync(path.join(dir, files[i])));
  const w = img.width, h = img.height;
  // center region: x 30-70 %, y 20-80 % (where the card pile sits); text corners are excluded
  const x0 = Math.trunc(w * 0.30), x1 = Math.trunc(w * 0.70), y0 = Math.trunc(h * 0.20), y1 = Math.trunc(h * 0.80);
  const vals = [];
  for (let y = y0; y < y1; y += 4) for (let x = x0; x < x1; x += 4) vals.push(png.pixelMean(img, x, y));
  if (prev) {
    let s = 0;
    for (let k = 0; k < vals.length; k++) s += Math.abs(vals[k] - prev[k]);
    out.push(`${(i / fps).toFixed(1)}s diff=${(s / vals.length).toFixed(1)}`);
  }
  prev = vals;
}
console.log(out.join('\n'));
