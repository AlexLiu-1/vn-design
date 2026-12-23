#!/usr/bin/env node
/*
 * make_slot_table.js - Beat Photo Stack style pack
 *
 * Builds the "card slot table": when each photo card lands, how long it stays,
 * how much it is rotated, and where its fit-box sits on the canvas.
 * The output is ready to paste into VN's add_overlay (one entry per card) and,
 * via "beats", into set_beats (so the VN beat panel shows the same grid).
 *
 * No dependencies. Node 14+.
 *
 * Usage
 *   node make_slot_table.js --duration 9.4 --interval 0.2 --t0 0.033   (sample grid: 0.033 + 0.2k, measured at 30 fps)
 *   node make_slot_table.js --duration 12 --bpm 150 --subdiv 2 --t0 0.12
 *   node make_slot_table.js --duration 9.4 --beats "0.12,0.52,0.92"   (explicit beat list, seconds)
 *
 * Options
 *   --duration  <sec>   length of the video (required)
 *   --interval  <sec>   seconds between cards. Sample = 0.2 exactly (measured frame by frame at 30 fps, first 3.3 s)
 *   --bpm <n> --subdiv <k> --t0 <sec>
 *                       beat-locked mode: interval = 60 / bpm / subdiv, first card at t0.
 *                       Sample is consistent with bpm 150, subdiv 2 (inferred, see main doc BP-A2).
 *   --beats "a,b,c"     use these exact times (e.g. from VN analyze_music) instead of a grid
 *   --lifetime <n>      cards stay for n intervals; 0 = until the end of the video (default 0, see BP-L4)
 *   --rot-min <deg> --rot-max <deg>   rotation magnitude range. Default 4 and 22 (eyeballed)
 *   --seed <n>          deterministic random seed. Default 2026
 *   --photos <n>        number of photo files you will use (cards cycle through them). Default 0 = just number cards
 *   --box "x,y,w,h"     card fit-box as canvas fractions. Default 0.3125,0.18,0.375,0.62 (eyeballed from sample)
 *   --out <file>        write JSON here instead of stdout
 */
'use strict';

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return def;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const duration = parseFloat(arg('duration'));
if (!(duration > 0)) {
  console.error('error: --duration <sec> is required');
  process.exit(1);
}
const bpm = arg('bpm', null);
const subdiv = parseFloat(arg('subdiv', 2));
const t0 = parseFloat(arg('t0', 0));
let interval = parseFloat(arg('interval', 0.2));
if (bpm) interval = 60 / parseFloat(bpm) / subdiv;
const lifetime = parseInt(arg('lifetime', 0), 10);
const rotMin = parseFloat(arg('rot-min', 4));
const rotMax = parseFloat(arg('rot-max', 22));
const seed = parseInt(arg('seed', 2026), 10);
const nPhotos = parseInt(arg('photos', 0), 10);
const boxArg = String(arg('box', '0.3125,0.18,0.375,0.62')).split(',').map(Number);
const beatsArg = arg('beats', null);
const outFile = arg('out', null);

if (!(interval >= 0.1)) {
  console.error('error: interval below 0.1 s is not supported (cards would be unreadable and VN needs > 0.05 s between keyframes)');
  process.exit(1);
}

// 1. card times
let times = [];
if (beatsArg) {
  // beats from VN (analyze_music -> beatsSec). With --subdiv 2 every gap gets one extra card in the middle (half-beat).
  const base = String(beatsArg).split(',').map(Number).filter(n => n >= 0).sort((a, b) => a - b);
  const sub = Math.max(1, Math.round(subdiv)) === 2 && !bpm ? 2 : 1;
  // VN's auto beats can skip a beat (seen in the test build: 8.38 -> 9.24, a gap of two beats).
  // Any gap close to a whole multiple of the median gap is split into that many equal beats first.
  const gaps = base.slice(1).map((b, i) => b - base[i]).sort((a, b) => a - b);
  const med = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
  const beats = [];
  for (let i = 0; i < base.length; i++) {
    beats.push(base[i]);
    if (i + 1 < base.length && med > 0) {
      const g = base[i + 1] - base[i];
      const n = Math.round(g / med);
      if (n >= 2 && Math.abs(g / med - n) < 0.25) {
        for (let j = 1; j < n; j++) beats.push(base[i] + (g * j) / n);
      }
    }
  }
  const out = [];
  for (let i = 0; i < beats.length; i++) {
    out.push(beats[i]);
    if (sub === 2 && i + 1 < beats.length) out.push((beats[i] + beats[i + 1]) / 2);
  }
  times = out.map(n => +n.toFixed(3)).filter(n => n < duration - 0.1);
} else {
  let t = t0;
  let k = 0;
  while (t < duration - 0.1) {
    times.push(+t.toFixed(3));
    k++;
    t = t0 + k * interval;
  }
}

// 2. rotations: alternate sign, random magnitude, never two near-equal angles in a row
const rnd = mulberry32(seed);
let sign = rnd() < 0.5 ? -1 : 1;
let prev = 0;
const [bx, by, bw, bh] = boxArg;
const cards = times.map((t, i) => {
  let mag;
  let guard = 0;
  do { mag = rotMin + rnd() * (rotMax - rotMin); guard++; } while (Math.abs(mag - Math.abs(prev)) < 3 && guard < 20);
  sign = rnd() < 0.8 ? -sign : sign; // mostly alternate
  const rotation = +(sign * mag).toFixed(1);
  prev = rotation;
  const end = lifetime > 0 ? Math.min(duration, t + lifetime * interval) : duration;
  return {
    index: i + 1,
    atSec: t,
    durationSec: +(end - t).toFixed(3),
    rotation,
    frame: { x: bx, y: by, width: bw, height: bh },
    fit: 'fit',
    photoSlot: nPhotos > 0 ? (i % nPhotos) + 1 : null
  };
});

const result = {
  _meta: {
    tool: 'make_slot_table.js',
    pack: 'beat-photo-stack',
    note: 'overlays[] go to add_overlay (add the photo path yourself); beats[] go to set_beats. Order of add_overlay calls = stacking order: add oldest card first so the newest sits on top.'
  },
  inputs: { duration, interval: +interval.toFixed(4), bpm: bpm ? +bpm : null, subdiv: bpm ? subdiv : null, t0, lifetime, rotMin, rotMax, seed, nPhotos, box: boxArg },
  cardCount: cards.length,
  maxSimultaneousCards: lifetime > 0 ? lifetime : cards.length,
  beats: times,
  overlays: cards
};
if (nPhotos > 0 && cards.length > nPhotos) {
  result._warning = 'cards (' + cards.length + ') > photos (' + nPhotos + '): photos will repeat. The style assumes every card is a different photo (BP-C1).';
}

const text = JSON.stringify(result, null, 2);
if (outFile) {
  require('fs').writeFileSync(outFile, text);
  console.error('wrote ' + outFile + ' (' + cards.length + ' cards)');
} else {
  console.log(text);
}
