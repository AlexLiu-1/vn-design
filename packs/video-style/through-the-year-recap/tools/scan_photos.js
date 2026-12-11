#!/usr/bin/env node
// Step 1 of the photo workflow: width/height/EXIF orientation/EXIF date of every jpg/png in a folder -> scan.json
//   node scan_photos.js --dir <photo folder> --out scan.json        (-Dir / -Out also work)
// Needs only Node (no ffmpeg). The same on Windows, macOS and Linux.
'use strict';
const fs = require('fs');
const path = require('path');
const { parse, fail } = require('./lib/args');
const jpeg = require('./lib/jpeg');

const a = parse(process.argv.slice(2));
const dir = a.get('dir') || a.pos[0], out = a.get('out') || a.pos[1];
if (!dir || dir === true || !fs.existsSync(dir)) fail('usage: node scan_photos.js --dir <photo folder> --out scan.json');
if (!out || out === true) fail('pass --out <scan.json>');

const pad = n => String(n).padStart(2, '0');
const stamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const names = fs.readdirSync(dir).filter(n => /\.(jpg|jpeg|png)$/i.test(n) && fs.statSync(path.join(dir, n)).isFile())
  .sort((x, y) => x.toLowerCase().localeCompare(y.toLowerCase()));
const rows = names.map(name => {
  const f = path.join(dir, name), st = fs.statSync(f);
  let w = 0, h = 0, exif = '', orient = 1;
  try { const i = jpeg.info(f); w = i.width; h = i.height; exif = i.exif; orient = i.orient; } catch (e) { /* unreadable picture: size 0, as before */ }
  return { name, bytes: st.size, w, h, orient, exif, mtime: stamp(st.mtime), ctime: stamp(st.birthtime) };
});
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, JSON.stringify(rows, null, 2) + '\n');
console.log(`${rows.length} images scanned`);
