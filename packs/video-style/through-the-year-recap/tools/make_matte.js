#!/usr/bin/env node
// Renders the static year matte (white digits on black, 1920x1080 PNG) used for the 2.5-4.7 s stage of the intro.
//   node make_matte.js --out <matte.png> --font <path to a bold geometric .ttf, e.g. Poppins ExtraBold> [--text 2026]
// Works the same on Windows, macOS and Linux (Node 14 or later, no other software). The old PowerShell spelling -Out / -FontFile / -Text is accepted too.
'use strict';
const fs = require('fs');
const path = require('path');
const { parse, fail } = require('./lib/args');
const ttf = require('./lib/ttf');
const R = require('./lib/raster');
const png = require('./lib/png');
const { W, H, yearMatrix } = require('./lib/layout');

const a = parse(process.argv.slice(2), { text: '2026' });
const out = a.get('out'), fontFile = a.get('font', a.get('fontfile')), text = String(a.get('text'));
if (!out || out === true) fail('pass --out <png path>');
if (!fontFile || fontFile === true || !fs.existsSync(fontFile)) fail('pass --font <path to a .ttf font file>');

let font;
try { font = ttf.load(fontFile); } catch (e) { fail(e.message); }
const L = yearMatrix(font, text);
const polys = R.flatten(R.transform(ttf.textPaths(font, text, 400), L.m()), 0.02);
const cov = new Float32Array(W * H);
R.fill(cov, W, H, polys);
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, png.encode(W, H, 4, R.toRGBA(cov, W, H)));
const b = R.bounds(polys), r1 = v => Math.round(v * 10) / 10;
console.log(`font=${ttf.familyName(font)} bounds x=${Math.round(b.x)} y=${Math.round(b.y)} w=${Math.round(b.width)} h=${Math.round(b.height)} => w%=${r1(b.width / W * 100)} h%=${r1(b.height / H * 100)} cy%=${r1((b.y + b.height / 2) / H * 100)}`);
