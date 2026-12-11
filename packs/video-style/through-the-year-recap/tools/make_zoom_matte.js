#!/usr/bin/env node
// Renders the year matte as seen after zooming S times about the fixed screen point (PX, PY), at full 1920x1080 resolution.
// Used as the second stage of the zoom so the total zoom can exceed what a single 1920px matte allows in export.
//   node make_zoom_matte.js --out <png> --font <the same font file as make_matte.js> [--px 0.58] [--py 0.70] [--s 4.66203] [--text 2026]
'use strict';
const fs = require('fs');
const path = require('path');
const { parse, fail } = require('./lib/args');
const ttf = require('./lib/ttf');
const R = require('./lib/raster');
const png = require('./lib/png');
const { W, H, yearMatrix } = require('./lib/layout');

const a = parse(process.argv.slice(2), { text: '2026', px: 0.58, py: 0.70, s: 4.66 });
const out = a.get('out'), fontFile = a.get('font', a.get('fontfile')), text = String(a.get('text'));
const PX = a.num('px'), PY = a.num('py'), S = a.num('s');
if (!out || out === true) fail('pass --out <png path>');
if (!fontFile || fontFile === true || !fs.existsSync(fontFile)) fail('pass --font <path to a .ttf font file>');

let font;
try { font = ttf.load(fontFile); } catch (e) { fail(e.message); }
const L = yearMatrix(font, text);
const px = PX * W, py = PY * H;
const m = R.mul(R.mul(L.m(), R.translate(-px, -py)), R.mul(R.scale(S, S), R.translate(px, py)));
const polys = R.flatten(R.transform(ttf.textPaths(font, text, 400), m), 0.02);
const cov = new Float32Array(W * H);
R.fill(cov, W, H, polys);
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, png.encode(W, H, 4, R.toRGBA(cov, W, H)));
console.log(`zoom matte rendered: S=${S} about (${PX},${PY})`);
