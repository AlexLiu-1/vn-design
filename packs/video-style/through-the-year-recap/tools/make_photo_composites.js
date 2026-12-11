#!/usr/bin/env node
// Step 5 of the photo workflow: 1920x1080 composites (sharp photo fitted to the frame over a darkened blurred copy of itself; EXIF rotation applied)
// picks.json = {"rows":[{"order":0,"name":"IMG_x.jpg","orient":1}, ...]} in the final timeline order; writes p00.jpg, p01.jpg ...
//   node make_photo_composites.js --dir <photo folder> --picks picks.json --out-dir <output folder>
// Needs Node and ffmpeg (on PATH, or FF=<path to ffmpeg>). The same on Windows, macOS and Linux.
'use strict';
const fs = require('fs');
const path = require('path');
const { parse, fail } = require('./lib/args');
const F = require('./lib/ffmpeg');

const a = parse(process.argv.slice(2));
const dir = a.get('dir'), picks = a.get('picks'), outDir = a.get('outdir');
if (!dir || dir === true || !fs.existsSync(dir)) fail('usage: node make_photo_composites.js --dir <photo folder> --picks picks.json --out-dir <folder>');
if (!picks || picks === true || !fs.existsSync(picks)) fail('pass --picks <picks.json>');
if (!outDir || outDir === true) fail('pass --out-dir <folder>');
const ff = F.ffmpeg();
fs.mkdirSync(outDir, { recursive: true });
const rows = JSON.parse(fs.readFileSync(picks, 'utf8').replace(/^\uFEFF/, '')).rows;

const W = 1920, H = 1080;
// blurred background: shrink to 96x54 (cover) then stretch back up, darkened by 70/255; the sharp photo fitted and centred on top
const graph = rot => `[0:v]${rot ? rot + ',' : ''}split[a][b];` +
  '[a]scale=96:54:force_original_aspect_ratio=increase:flags=bicubic,crop=96:54,' + `scale=${W}:${H}:flags=bicubic,` +
  'colorchannelmixer=rr=0.7255:gg=0.7255:bb=0.7255[bg];' +
  `[b]scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=bicubic[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2`;

let n = 0;
for (const r of rows) {
  const src = path.join(dir, r.name);
  if (!fs.existsSync(src)) fail('missing photo: ' + src);
  const out = path.join(outDir, `p${String(r.order).padStart(2, '0')}.jpg`);
  F.run(ff, ['-noautorotate', '-i', src, '-filter_complex', graph(F.orientFilter(r.orient)), '-frames:v', '1', '-q:v', '2', '-pix_fmt', 'yuvj420p', out]);
  n++;
}
console.log(`${n} composites`);
