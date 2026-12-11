#!/usr/bin/env node
// Step 3 of the photo workflow: contact sheets (30 per sheet, numbered with idx + date) from sorted.json -> sheet_01.jpg, sheet_02.jpg ...
//   node photo_sheets.js --dir <photo folder> --json sorted.json --out-dir <sheets folder>
// Needs Node and ffmpeg (on PATH, or FF=<path to ffmpeg>). The same on Windows, macOS and Linux.
'use strict';
const fs = require('fs');
const path = require('path');
const { parse, fail } = require('./lib/args');
const F = require('./lib/ffmpeg');
const jpeg = require('./lib/jpeg');
const bit = require('./lib/bitfont');

const a = parse(process.argv.slice(2));
const dir = a.get('dir'), json = a.get('json'), outDir = a.get('outdir');
if (!dir || dir === true || !fs.existsSync(dir)) fail('usage: node photo_sheets.js --dir <photo folder> --json sorted.json --out-dir <sheets folder>');
if (!json || json === true || !fs.existsSync(json)) fail('pass --json <sorted.json>');
if (!outDir || outDir === true) fail('pass --out-dir <folder>');
const ff = F.ffmpeg();
fs.mkdirSync(outDir, { recursive: true });
const rows = JSON.parse(fs.readFileSync(json, 'utf8').replace(/^\uFEFF/, ''));
const cols = 6, per = 30, cell = 280, lab = 26;
let sheetNo = 0;
for (let start = 0; start < rows.length; start += per) {
  sheetNo++;
  const n = Math.min(per, rows.length - start), rc = Math.ceil(n / cols);
  const W = cols * cell, H = rc * (cell + lab), buf = Buffer.alloc(W * H * 3);
  for (let p = 0; p < buf.length; p += 3) { buf[p] = 24; buf[p + 1] = 24; buf[p + 2] = 24; }
  for (let i = 0; i < n; i++) {
    const r = rows[start + i];
    const x = (i % cols) * cell, y = Math.floor(i / cols) * (cell + lab);
    try {
      const f = path.join(dir, r.name), inf = jpeg.info(f), rot = F.orientFilter(r.orient);
      const swap = Number(r.orient) === 6 || Number(r.orient) === 8;
      const iw = swap ? inf.height : inf.width, ih = swap ? inf.width : inf.height;
      const s = Math.min((cell - 6) / iw, (cell - 6) / ih);
      const w = Math.max(1, Math.floor(iw * s)), h = Math.max(1, Math.floor(ih * s));
      const rgb = F.decodeRGB(ff, f, `${rot ? rot + ',' : ''}scale=${w}:${h}:flags=bicubic`);
      const x0 = x + Math.floor((cell - w) / 2), y0 = y + Math.floor((cell - h) / 2);
      for (let yy = 0; yy < h; yy++) rgb.copy(buf, ((y0 + yy) * W + x0) * 3, yy * w * 3, (yy + 1) * w * 3);
    } catch (e) { /* a picture that cannot be read leaves its cell empty, as before */ }
    bit.draw(buf, W, H, `${r.idx}  ${String(r.date).slice(0, 10)}`, x + 4, y + cell + 4, 2, [255, 255, 0]);
  }
  F.encodeJPEG(ff, buf, W, H, path.join(outDir, `sheet_${String(sheetNo).padStart(2, '0')}.jpg`));
}
console.log(`${sheetNo} sheets`);
