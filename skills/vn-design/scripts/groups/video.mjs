import {
  svgRoot
} from "../chunks/svg-root.mjs";
import {
  parseSrt
} from "../chunks/analyze-srt.mjs";
import "../chunks/text-chars.mjs";
import {
  ToolMissingError,
  parseHexColor,
  toHex
} from "../chunks/media-ffmpeg.mjs";
import {
  findTool,
  probe,
  probeColorSpace
} from "../chunks/media-ffprobe.mjs";
import {
  round1,
  round2,
  round3
} from "../chunks/util-round.mjs";
import {
  writeFileEnsured
} from "../chunks/pack-files.mjs";
import {
  platformInfo
} from "../chunks/platform.mjs";
import {
  numberFlag,
  parseCommandArgs
} from "../chunks/cli-args.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/cli-main.mjs";

// src/video/commands.ts
import { readdir, readFile as readFile2, rm } from "node:fs/promises";
import path from "node:path";

// src/video/num.ts
var luma601 = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
function mean(v) {
  let m = 0;
  for (let i = 0; i < v.length; i++) m += v[i];
  return m / v.length;
}
function std(v) {
  const m = mean(v);
  let s = 0;
  for (let i = 0; i < v.length; i++) s += (v[i] - m) ** 2;
  return Math.sqrt(s / v.length);
}
function meanAbsDiff(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}
var median = (v) => Array.from(v).sort((a, b) => a - b)[Math.floor(v.length / 2)];
var evenSample = (items, max) => items.length <= max ? items : Array.from({ length: max }, (_, k) => items[Math.floor(k * (items.length - 1) / Math.max(1, max - 1))]);
var colourGap = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
var INK_GAP = 60;
function correlation(a, b) {
  const ma = mean(a);
  const mb = mean(b);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

// src/video/wipe-shape.ts
var DIFF = 12;
var BINS = 64;
var MIN_ACCURACY = 0.85;
var MAX_JAG = 0.2;
function samples(a, b, m) {
  const out = [];
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const i = y * a.width + x;
      if (Math.abs(a.gray[i] - b.gray[i]) < DIFF) continue;
      const da = Math.abs(m.gray[i] - a.gray[i]);
      const db = Math.abs(m.gray[i] - b.gray[i]);
      out.push({ x, y, isNew: db < da });
    }
  }
  return out;
}
var axisOf = (w, h, deg) => {
  const r = deg * Math.PI / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return { half: (Math.abs(w * cos) + Math.abs(h * sin)) / 2, cos, sin, cx: w / 2, cy: h / 2 };
};
var along = (s, ax) => ((s.x - ax.cx) * ax.cos + (s.y - ax.cy) * ax.sin) / ax.half;
function bestCut(list, ax, band2) {
  const nNew = new Float32Array(BINS);
  const nOld = new Float32Array(BINS);
  for (const s of list) {
    const bin = Math.min(BINS - 1, Math.max(0, Math.floor((along(s, ax) + 1) / 2 * BINS)));
    if (s.isNew) nNew[bin] = nNew[bin] + 1;
    else nOld[bin] = nOld[bin] + 1;
  }
  const oldTotal = nOld.reduce((p, q) => p + q, 0);
  const toPos = (bin) => bin / BINS * 2 - 1;
  let run = 0;
  let from = 0;
  let best = 0;
  let lo = 0;
  let hi = 0;
  for (let k = 0; k < BINS; k++) {
    if (band2 && run <= 0) {
      run = 0;
      from = k;
    }
    run += nNew[k] - nOld[k];
    if (run > best) {
      best = run;
      lo = from;
      hi = k + 1;
    }
  }
  return { accuracy: (oldTotal + best) / Math.max(1, list.length), lo: toPos(lo), hi: toPos(hi) };
}
function lineCut(list, ax) {
  let gain = 0;
  let best = 0;
  let at2 = -1;
  const sorted = [...list].sort((p, q) => along(p, ax) - along(q, ax));
  const base = sorted.filter((s) => !s.isNew).length;
  for (const s of sorted) {
    gain += s.isNew ? 1 : -1;
    if (gain + base > best) {
      best = gain + base;
      at2 = along(s, ax);
    }
  }
  return at2;
}
function roughness(list, ax, w, h) {
  const rows = /* @__PURE__ */ new Map();
  const step = Math.max(2, Math.round(Math.min(w, h) / 24));
  for (const s of list) {
    const c = Math.floor((-(s.x - ax.cx) * ax.sin + (s.y - ax.cy) * ax.cos) / step);
    const arr = rows.get(c);
    if (arr) arr.push(s);
    else rows.set(c, [s]);
  }
  const pts = [];
  for (const [c, arr] of rows) {
    if (arr.length < 6 || !arr.some((s) => s.isNew) || !arr.some((s) => !s.isNew)) continue;
    pts.push([c, lineCut(arr, ax)]);
  }
  if (pts.length < 4) return 0;
  const n = pts.length;
  const mc = pts.reduce((s, p) => s + p[0], 0) / n;
  const mp = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const [c, p] of pts) {
    sxy += (c - mc) * (p - mp);
    sxx += (c - mc) ** 2;
  }
  const slope = sxx > 0 ? sxy / sxx : 0;
  const miss = pts.map(([c, p]) => Math.abs(p - mp - slope * (c - mc))).sort((p, q) => p - q);
  return 1.4826 * miss[Math.floor(n / 2)] * ax.half / Math.min(w, h);
}
var GRIDS = [
  [4, 8],
  [6, 12],
  [8, 16],
  [10, 20],
  [12, 24],
  [16, 32]
];
function stairBlocks(list, w, h) {
  for (const [cols, rows] of GRIDS) {
    const tally = /* @__PURE__ */ new Map();
    for (const s of list) {
      const k = Math.min(rows - 1, Math.floor(s.y * rows / h)) * cols + Math.min(cols - 1, Math.floor(s.x * cols / w));
      const t = tally.get(k) ?? [0, 0];
      t[s.isNew ? 0 : 1]++;
      tally.set(k, t);
    }
    let pure = 0;
    let total = 0;
    for (const [n, o] of tally.values()) {
      if (n + o < 4) continue;
      total++;
      if (Math.min(n, o) <= 0.05 * (n + o)) pure++;
    }
    if (total >= 12 && pure / total >= 0.97) return { cols, rows };
  }
  return null;
}
function dominantColour(rgb) {
  const count = new Uint32Array(4096);
  const sums = [new Float64Array(4096), new Float64Array(4096), new Float64Array(4096)];
  for (let i = 0; i + 2 < rgb.length; i += 3) {
    const r = rgb[i];
    const g = rgb[i + 1];
    const b = rgb[i + 2];
    const k = r >> 4 << 8 | g >> 4 << 4 | b >> 4;
    count[k] = count[k] + 1;
    sums[0][k] = sums[0][k] + r;
    sums[1][k] = sums[1][k] + g;
    sums[2][k] = sums[2][k] + b;
  }
  let top = 0;
  for (let k = 1; k < 4096; k++) if (count[k] > count[top]) top = k;
  const n = Math.max(1, count[top]);
  const hex2 = (v) => Math.round(v / n).toString(16).padStart(2, "0");
  return `#${hex2(sums[0][top])}${hex2(sums[1][top])}${hex2(sums[2][top])}`;
}
var hexToRgb = (hex2) => parseHexColor(hex2) ?? [0, 0, 0];
function wipeShape(a, b, mids, color) {
  if (mids.length < 2) return null;
  const { width: w, height: h } = a;
  const frames = mids.map((m) => samples(a, b, m));
  const usable = frames.map((s) => s.length);
  if (Math.min(...usable) < 0.3 * w * h) return null;
  const central = frames.map((s, i) => ({ s, i, share: s.filter((p) => p.isNew).length / s.length })).filter((f) => f.share > 0.05 && f.share < 0.9);
  if (central.length < 1) return null;
  const score = (deg, band3) => central.reduce((t, f) => t + bestCut(f.s, axisOf(w, h, deg), band3).accuracy, 0) / central.length;
  let sweep = { deg: 0, acc: -1 };
  let band2 = { deg: 0, acc: -1 };
  for (let deg = 0; deg < 360; deg += 15) {
    const s = score(deg, false);
    if (s > sweep.acc) sweep = { deg, acc: s };
    if (deg < 180) {
      const t = score(deg, true);
      if (t > band2.acc) band2 = { deg, acc: t };
    }
  }
  const inside = (deg) => central.every((f) => {
    const fit = bestCut(f.s, axisOf(w, h, deg), true);
    return fit.lo > -0.9 && fit.hi < 0.9;
  });
  const asBand = band2.acc > sweep.acc + 0.05 && inside(band2.deg);
  const form = asBand ? "band" : "sweep";
  const best = asBand ? band2 : sweep;
  if (best.acc < MIN_ACCURACY) return null;
  const ax = axisOf(w, h, best.deg);
  const steps = frames.map((s) => {
    const fit = bestCut(s, ax, asBand);
    return { lo: round3(fit.lo), hi: round3(fit.hi) };
  });
  for (let i = 1; i < steps.length; i++) {
    const p = steps[i - 1];
    const q = steps[i];
    if (q.hi < p.hi - 0.15 || q.lo > p.lo + 0.15) return null;
  }
  const mid = central.reduce((p, f) => Math.abs(f.share - 0.5) < Math.abs(p.share - 0.5) ? f : p);
  const edgeSamples = asBand ? (() => {
    const fit = bestCut(mid.s, ax, true);
    return mid.s.filter((p) => along(p, ax) >= (fit.lo + fit.hi) / 2);
  })() : mid.s;
  const jag = roughness(edgeSamples, ax, w, h);
  if (jag > MAX_JAG) return null;
  const blocks = jag > 0.012 ? stairBlocks(edgeSamples, w, h) : null;
  const edge = jag <= 0.012 ? "straight" : blocks ? "stairs" : "jagged";
  return {
    form,
    angle: best.deg,
    edge,
    jag: round3(jag),
    ...blocks ? { block: blocks } : {},
    steps,
    color,
    fit: round2(best.acc)
  };
}
var UNCERTAIN_FIT = 0.92;
function usableShape(shape, wasUncertain) {
  return shape.fit >= (wasUncertain ? UNCERTAIN_FIT : MIN_ACCURACY);
}
function presetDirection(shape) {
  if (shape.form !== "sweep" || shape.edge !== "straight") return null;
  return { 0: "right", 90: "down", 180: "left", 270: "up" }[shape.angle] ?? null;
}

// src/video/advice.ts
var MIN_COVER = 4e-3;
function readInk(rgb, w, h) {
  const background = hexToRgb(dominantColour(rgb));
  let n = 0;
  let sx = 0;
  let sy = 0;
  const sum = [0, 0, 0];
  const points = [];
  for (let i = 0; i < w * h; i++) {
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    if (colourGap([r, g, b], background) < INK_GAP) continue;
    n++;
    sx += i % w;
    sy += Math.floor(i / w);
    sum[0] += r;
    sum[1] += g;
    sum[2] += b;
    points.push(i);
  }
  if (n === 0) return { background, cx: 0.5, cy: 0.5, spread: 0, cover: 0, colour: background };
  const cx = sx / n;
  const cy = sy / n;
  let d2 = 0;
  for (const i of points) d2 += (i % w - cx) ** 2 + (Math.floor(i / w) - cy) ** 2;
  return {
    background,
    cx: cx / w,
    cy: cy / h,
    spread: Math.sqrt(d2 / n) / Math.hypot(w, h),
    cover: n / (w * h),
    colour: [sum[0] / n, sum[1] / n, sum[2] / n]
  };
}
var pct = (v) => `${Math.round(Math.abs(v) * 100)}%`;
var sub = (a, b) => [
  Math.round(a[0] - b[0]),
  Math.round(a[1] - b[1]),
  Math.round(a[2] - b[2])
];
var lightness = (c) => c[0] + c[1] + c[2];
function colourLine(what, d) {
  const size = Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]));
  if (size < 12) return null;
  const tone = lightness(d) > 0 ? "too light" : "too dark";
  const hueShift = Math.max(...d) - Math.min(...d) > 18;
  return `${what} is off by ${size}: ${hueShift ? `wrong hue (r ${d[0]}, g ${d[1]}, b ${d[2]})` : tone}`;
}
function frameAdvice(ref, out, w, h) {
  const a = readInk(ref, w, h);
  const b = readInk(out, w, h);
  if (a.cover < MIN_COVER || b.cover < MIN_COVER) {
    if (a.cover < MIN_COVER && b.cover < MIN_COVER) return null;
    const missing = b.cover < MIN_COVER ? "output" : "reference";
    return {
      shiftX: 0,
      shiftY: 0,
      spread: 0,
      cover: 0,
      inkColour: [0, 0, 0],
      background: sub(b.background, a.background),
      missing,
      lines: [
        missing === "output" ? "nothing is drawn in the output where the reference has something" : "the output draws something where the reference has nothing"
      ]
    };
  }
  const inkColour = sub(b.colour, a.colour);
  const background = sub(b.background, a.background);
  const lines = [];
  if (a.cover >= MIN_COVER || b.cover >= MIN_COVER) {
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    if (Math.abs(dx) >= 0.03)
      lines.push({ size: Math.abs(dx), text: `drawn too far ${dx > 0 ? "right" : "left"} by ${pct(dx)} of the width` });
    if (Math.abs(dy) >= 0.03)
      lines.push({ size: Math.abs(dy), text: `drawn too far ${dy > 0 ? "down" : "up"} by ${pct(dy)} of the height` });
    const spread = a.spread > 0 ? b.spread / a.spread : b.spread > 0 ? 9 : 1;
    if (spread < 0.8 || spread > 1.25)
      lines.push({ size: Math.abs(Math.log(spread)), text: `spread ${round1(spread)}x the reference` });
    const cover = a.cover > 0 ? b.cover / a.cover : 9;
    if (cover < 0.7 || cover > 1.4)
      lines.push({ size: Math.abs(Math.log(cover)) * 0.5, text: `${round1(cover)}x as much drawn as the reference` });
    if (a.cover >= MIN_COVER && b.cover >= MIN_COVER) {
      const text = colourLine("ink colour", inkColour);
      if (text) lines.push({ size: Math.max(...inkColour.map(Math.abs)) / 255, text });
    }
  }
  const bg = colourLine("background", background);
  if (bg) lines.push({ size: Math.max(...background.map(Math.abs)) / 255, text: bg });
  if (!lines.length && a.cover < MIN_COVER && b.cover < MIN_COVER) return null;
  return {
    shiftX: round3(b.cx - a.cx),
    shiftY: round3(b.cy - a.cy),
    spread: a.spread > 0 ? round3(b.spread / a.spread) : 0,
    cover: a.cover > 0 ? round3(b.cover / a.cover) : 0,
    inkColour,
    background,
    lines: lines.sort((p, q) => q.size - p.size).map((l) => l.text)
  };
}

// src/video/audio.ts
import { spawn } from "node:child_process";
var RATE = 8e3;
var STEP = 0.01;
async function readAudio(file, io, start = 0, duration) {
  const ffmpeg = await findTool("ffmpeg", io);
  if (!ffmpeg)
    throw new ToolMissingError(`ffmpeg not found on PATH. Install it with: ${platformInfo(io).ffmpegInstallHint}`);
  const args = [
    "-v",
    "error",
    ...start > 0 ? ["-ss", String(start)] : [],
    "-i",
    file,
    ...duration !== void 0 ? ["-t", String(duration)] : [],
    "-vn",
    "-ac",
    "1",
    "-ar",
    String(RATE),
    "-f",
    "s16le",
    "pipe:1"
  ];
  const chunks = [];
  await new Promise((resolve, reject) => {
    const p = spawn(ffmpeg, args, { stdio: ["ignore", "pipe", "ignore"] });
    p.stdout.on("data", (d) => chunks.push(d));
    p.on("error", reject);
    p.on("close", () => resolve());
  });
  const buf = Buffer.concat(chunks);
  if (buf.length < RATE) return null;
  const out = new Float32Array(Math.floor(buf.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(i * 2) / 32768;
  return out;
}
function envelope(samples2) {
  const n = Math.round(RATE * STEP);
  const out = [];
  for (let i = 0; i + n <= samples2.length; i += n) {
    let s = 0;
    for (let k = 0; k < n; k++) s += samples2[i + k] ** 2;
    out.push(10 * Math.log10(s / n + 1e-10));
  }
  return out;
}
var RISE = 12;
var MIN_GAP = 0.08;
var MAX_TRANSIENTS = 12;
var BEAT_WINDOW = 0.06;
function transients(env) {
  const found = [];
  for (let i = 4; i < env.length - 2; i++) {
    const before = median(env.slice(Math.max(0, i - 50), i - 3));
    const rise = env[i] - before;
    if (rise < RISE || env[i] < env[i - 1] || env[i] < env[i + 1])
      continue;
    let k = i;
    while (k < env.length - 1 && env[k] > before + rise / 2 && k - i < 80) k++;
    const length = (k - i) * STEP;
    const kind = length < 0.05 ? "click" : length < 0.15 ? "pop" : length < 0.4 ? "hit" : "swell";
    const last = found[found.length - 1];
    if (last && i * STEP - last.t < MIN_GAP) {
      if (rise > last.rise) found[found.length - 1] = { t: round3(i * STEP), rise: round1(rise), kind };
      continue;
    }
    found.push({ t: round3(i * STEP), rise: round1(rise), kind });
  }
  return found.sort((a, b) => b.rise - a.rise).slice(0, MAX_TRANSIENTS).sort((a, b) => a.t - b.t);
}
function tempo(env) {
  const onset = env.map((v, i) => Math.max(0, v - (env[i - 1] ?? v)));
  if (onset.length < 300) return null;
  const lags = [];
  for (let lag2 = Math.round(0.3 / STEP); lag2 <= Math.round(1 / STEP); lag2++) {
    let s = 0;
    for (let i = lag2; i < onset.length; i++) s += onset[i] * onset[i - lag2];
    lags.push([lag2, s / (onset.length - lag2)]);
  }
  const best = lags.reduce((a, b) => b[1] > a[1] ? b : a);
  const typical = lags.reduce((sum, l) => sum + l[1], 0) / lags.length;
  if (typical <= 0 || best[1] < 2 * typical) return null;
  const at2 = (lag2) => lags.find((l) => l[0] === lag2)?.[1] ?? best[1];
  const lo = at2(best[0] - 1);
  const hi = at2(best[0] + 1);
  const curve = lo - 2 * best[1] + hi;
  const lag = best[0] + (curve < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (lo - hi) / curve)) : 0);
  const period = lag * STEP;
  let phase = 0;
  let top = -1;
  for (let o = 0; o < Math.round(lag); o++) {
    let s = 0;
    for (let k = 0; Math.round(o + k * lag) < onset.length; k++) s += onset[Math.round(o + k * lag)];
    if (s > top) {
      top = s;
      phase = o;
    }
  }
  const beats = [];
  for (let t = phase * STEP; t < env.length * STEP; t += period) beats.push(round3(t));
  return { bpm: round1(60 / period), confidence: round1(best[1] / typical), beats };
}
function cutsOnBeat(cuts, beats) {
  if (cuts.length < 4 || beats.length < 4) return null;
  const period = (beats[beats.length - 1] - beats[0]) / (beats.length - 1);
  const near = cuts.map(
    (t) => beats.reduce((best, b) => Math.abs(t - b) < Math.abs(best) ? t - b : best, Number.POSITIVE_INFINITY)
  );
  const inside = near.filter((d) => Math.abs(d) <= BEAT_WINDOW).length;
  const share2 = inside / cuts.length;
  const chance = Math.min(1, 2 * BEAT_WINDOW / period);
  return {
    n: cuts.length,
    share: round3(share2),
    chance: round3(chance),
    synced: share2 >= Math.max(0.5, 1.8 * chance),
    medianOffsetMs: Math.round(median(near) * 1e3)
  };
}
function readAudioFeatures(samples2, cutTimes, startSec = 0) {
  const env = envelope(samples2);
  const tp = tempo(env);
  const found = transients(env).map((t) => ({ ...t, t: round3(t.t + startSec) }));
  const beats = tp?.beats.map((b) => b + startSec) ?? [];
  return {
    transients: found,
    bpm: tp?.bpm ?? null,
    bpmConfidence: tp?.confidence ?? null,
    cutsOnBeat: tp ? cutsOnBeat(cutTimes, beats) : null
  };
}

// src/video/mask-features.ts
var GX = 8;
var GY = 12;
var DIFF2 = 10;
var lum = (p) => mean(p.gray);
function fitPlane(cells) {
  let sx = 0;
  let sy = 0;
  let st = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let sxt = 0;
  let syt = 0;
  const n = cells.length;
  for (const c2 of cells) {
    sx += c2.x;
    sy += c2.y;
    st += c2.t;
    sxx += c2.x * c2.x;
    syy += c2.y * c2.y;
    sxy += c2.x * c2.y;
    sxt += c2.x * c2.t;
    syt += c2.y * c2.t;
  }
  const at2 = (m2, i, j) => m2[i][j];
  const det3 = (m2) => at2(m2, 0, 0) * (at2(m2, 1, 1) * at2(m2, 2, 2) - at2(m2, 1, 2) * at2(m2, 2, 1)) - at2(m2, 0, 1) * (at2(m2, 1, 0) * at2(m2, 2, 2) - at2(m2, 1, 2) * at2(m2, 2, 0)) + at2(m2, 0, 2) * (at2(m2, 1, 0) * at2(m2, 2, 1) - at2(m2, 1, 1) * at2(m2, 2, 0));
  const m = [
    [n, sx, sy],
    [sx, sxx, sxy],
    [sy, sxy, syy]
  ];
  const rhs = [st, sxt, syt];
  const d = det3(m);
  if (Math.abs(d) < 1e-9) return { c: [st / n, 0, 0], r2: 0, resid: cells.map((c2) => c2.t - st / n) };
  const col = (k) => m.map((row, i) => row.map((v, j) => j === k ? rhs[i] : v));
  const c = [det3(col(0)) / d, det3(col(1)) / d, det3(col(2)) / d];
  const meanT = st / n;
  let ssRes = 0;
  let ssTot = 0;
  const resid = cells.map((cell) => {
    const e = cell.t - (c[0] + c[1] * cell.x + c[2] * cell.y);
    ssRes += e * e;
    ssTot += (cell.t - meanT) ** 2;
    return e;
  });
  return { c, r2: ssTot > 1e-9 ? Math.max(0, 1 - ssRes / ssTot) : 0, resid };
}
function lineFit(x, t) {
  return correlation(x, t) ** 2;
}
function groupSpread(cells, key, resid) {
  const groups2 = /* @__PURE__ */ new Map();
  cells.forEach((c, i) => {
    const k = key(c);
    const g = groups2.get(k);
    if (g) g.push(resid[i]);
    else groups2.set(k, [resid[i]]);
  });
  const means = [...groups2.values()].filter((g) => g.length >= 3).map((g) => mean(g));
  if (means.length < 4) return 0;
  return std(means);
}
function maskFeatures(a, b, mids) {
  const { width: w, height: h } = a;
  if (mids.length < 3 || w < GX * 2 || h < GY * 2) return null;
  const n = mids.length;
  const cells = [];
  for (let gy = 0; gy < GY; gy++) {
    for (let gx = 0; gx < GX; gx++) {
      const x0 = Math.floor(gx * w / GX);
      const x1 = Math.floor((gx + 1) * w / GX);
      const y0 = Math.floor(gy * h / GY);
      const y1 = Math.floor((gy + 1) * h / GY);
      let ab = 0;
      let count = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          ab += Math.abs(a.gray[y * w + x] - b.gray[y * w + x]);
          count++;
        }
      if (ab / count < DIFF2) continue;
      let first = n;
      for (let i = 0; i < n && first === n; i++) {
        const m = mids[i];
        let da = 0;
        let db = 0;
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            da += Math.abs(m.gray[y * w + x] - a.gray[y * w + x]);
            db += Math.abs(m.gray[y * w + x] - b.gray[y * w + x]);
          }
        if (db < da) first = i;
      }
      cells.push({ x: (gx + 0.5) / GX, y: (gy + 0.5) / GY, t: first / n });
    }
  }
  if (cells.length < 0.4 * GX * GY) return null;
  const order = [...cells].sort((p, q) => p.t - q.t);
  const early = order.slice(0, Math.max(3, Math.floor(order.length * 0.15)));
  const origin = [mean(early.map((c) => c.x)), mean(early.map((c) => c.y))];
  const plane = fitPlane(cells);
  const slope = Math.hypot(plane.c[1], plane.c[2]);
  const angle = plane.r2 >= 0.25 && slope > 0.15 ? (Math.atan2(plane.c[2], plane.c[1]) * 180 / Math.PI + 360) % 360 : null;
  const radial2 = lineFit(
    cells.map((c) => Math.hypot(c.x - origin[0], c.y - origin[1])),
    cells.map((c) => c.t)
  );
  const ragged2 = Math.sqrt(mean(plane.resid.map((e) => e * e)));
  const top = fitPlane(cells.filter((c) => c.y < 0.5));
  const bottom = fitPlane(cells.filter((c) => c.y >= 0.5));
  const opposed = top.c[1] * bottom.c[1] < 0 && Math.min(Math.abs(top.c[1]), Math.abs(bottom.c[1])) > 0.4 && Math.min(top.r2, bottom.r2) > 0.3;
  let soft2 = 0;
  let dark = 1;
  let glow = -255;
  let blocky = false;
  const endsLum = Math.max(1, Math.min(lum(a), lum(b)));
  const endsMax = Math.max(lum(a), lum(b));
  for (const m of mids) {
    let mixed = 0;
    let changed = 0;
    for (let i = 0; i < m.gray.length; i++) {
      const gap = Math.abs(a.gray[i] - b.gray[i]);
      if (gap < 12) continue;
      changed++;
      if (Math.abs(m.gray[i] - a.gray[i]) > 0.25 * gap && Math.abs(m.gray[i] - b.gray[i]) > 0.25 * gap)
        mixed++;
    }
    if (changed > 0) soft2 = Math.max(soft2, mixed / changed);
    dark = Math.min(dark, lum(m) / endsLum);
    glow = Math.max(glow, lum(m) - endsMax);
  }
  const blockError = (p) => {
    let e = 0;
    let c = 0;
    for (let by = 0; by + 6 <= h; by += 6)
      for (let bx = 0; bx + 6 <= w; bx += 6) {
        let s = 0;
        for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) s += p.gray[(by + y) * w + bx + x];
        const avg = s / 36;
        for (let y = 0; y < 6; y++)
          for (let x = 0; x < 6; x++) {
            e += Math.abs(p.gray[(by + y) * w + bx + x] - avg);
            c++;
          }
      }
    return e / c;
  };
  const ref = Math.min(blockError(a), blockError(b));
  if (ref > 2) blocky = mids.some((m) => blockError(m) < 0.3 * ref && lum(m) > 0.4 * endsLum && std(m.gray) > 1.5);
  return {
    origin: [round2(origin[0]), round2(origin[1])],
    angle: angle === null ? null : Math.round(angle),
    linear: round2(plane.r2),
    radial: round2(radial2),
    ragged: round2(ragged2),
    barsX: round2(groupSpread(cells, (c) => Math.round(c.x * GX), plane.resid)),
    barsY: round2(groupSpread(cells, (c) => Math.round(c.y * GY), plane.resid)),
    opposed,
    soft: round2(soft2),
    dark: round2(dark),
    glow: Math.round(glow),
    blocky
  };
}

// src/video/moves.ts
function flashFit(a, b, mids) {
  const level = Math.max(mean(a.gray), mean(b.gray));
  let peak = 0;
  let at2 = -1;
  mids.forEach((m, i) => {
    const v = mean(m.gray);
    if (v > peak) {
      peak = v;
      at2 = i;
    }
  });
  if (at2 < 0 || peak < 200 || peak - level < 50) return 0;
  const after = at2 === mids.length - 1 ? mean(b.gray) : mean(mids[mids.length - 1].gray);
  return after < peak - 30 ? Math.min(1, (peak - level) / 120) : 0;
}
function zoomed(p, s) {
  const { width: w, height: h } = p;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(h - 1, Math.max(0, Math.round((y - h / 2) / s + h / 2)));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(w - 1, Math.max(0, Math.round((x - w / 2) / s + w / 2)));
      out[y * w + x] = p.gray[sy * w + sx];
    }
  }
  return out;
}
var SCALES = Array.from({ length: 17 }, (_, k) => 1 + k * 0.1);
function bestScale(zooms, m) {
  const base = meanAbsDiff(m.gray, zooms[0]);
  let scale = 1;
  let err = base;
  for (let k = 1; k < SCALES.length; k++) {
    const e = meanAbsDiff(m.gray, zooms[k]);
    if (e < err) {
      err = e;
      scale = SCALES[k];
    }
  }
  return { scale, gain: base > 1e-6 ? 1 - err / base : 0 };
}
function zoomFit(a, b, mids) {
  if (mids.length < 2) return null;
  const read = (source, growing2) => {
    const zooms = SCALES.map((sc) => sc === 1 ? source.gray : zoomed(source, sc));
    const found = mids.map((m) => bestScale(zooms, m));
    const useful = found.filter((f) => f.scale >= 1.2 && f.gain >= 0.35);
    if (useful.length < Math.max(2, Math.ceil(mids.length * 0.6))) return 0;
    let moves = 0;
    for (let i = 1; i < found.length; i++) {
      const d = found[i].scale - found[i - 1].scale;
      if (growing2 ? d >= -0.1 : d <= 0.1) moves++;
    }
    return moves >= found.length - 2 ? mean(useful.map((f) => f.gain)) : 0;
  };
  const growing = read(a, true);
  const settling = read(b, false);
  if (growing === 0 && settling === 0) return null;
  return growing >= settling ? { direction: "zoom_in", fit: round2(growing) } : { direction: "zoom_out", fit: round2(settling) };
}
function detail(p) {
  const { width: w, height: h, gray } = p;
  let s = 0;
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++)
      s += Math.abs(gray[y * w + x] - gray[y * w + x + 1]) + Math.abs(gray[y * w + x] - gray[(y + 1) * w + x]);
  return s / (w * h);
}
function blurFit(a, b, mids) {
  const keep = Math.min(detail(a), detail(b));
  if (keep < 2 || mids.length < 2) return 0;
  const ratios = mids.map((m) => detail(m) / keep);
  const low2 = ratios.filter((r) => r < 0.55).length;
  const lowest = Math.min(...ratios);
  const alive = mids.some((m) => std(m.gray) > 8);
  return low2 >= Math.max(1, Math.ceil(mids.length * 0.4)) && lowest < 0.45 && alive ? round2(1 - lowest) : 0;
}
function axisDetail(p) {
  const { width: w, height: h, gray } = p;
  let gx = 0;
  let gy = 0;
  let d1 = 0;
  let d2 = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const c = gray[y * w + x];
      gx += Math.abs(c - gray[y * w + x + 1]);
      gy += Math.abs(c - gray[(y + 1) * w + x]);
      d1 += Math.abs(c - gray[(y + 1) * w + x + 1]);
      d2 += Math.abs(c - gray[(y - 1) * w + x + 1]);
    }
  }
  const n = (w - 2) * (h - 2);
  return [gx / n, gy / n, d1 / n, d2 / n];
}
function travel(from, to) {
  const { width: w, height: h } = from;
  const reach = Math.floor(Math.min(w, h) / 3);
  let best = [0, 0];
  let err = Number.POSITIVE_INFINITY;
  for (let dy = -reach; dy <= reach; dy += 4) {
    for (let dx = -reach; dx <= reach; dx += 4) {
      let s = 0;
      let n = 0;
      for (let y = reach; y < h - reach; y += 2) {
        for (let x = reach; x < w - reach; x += 2) {
          s += Math.abs(to.gray[y * w + x] - from.gray[(y - dy) * w + (x - dx)]);
          n++;
        }
      }
      if (s / n < err) {
        err = s / n;
        best = [dx, dy];
      }
    }
  }
  return best;
}
function whipFit(a, b, mids) {
  if (mids.length < 2) return null;
  const ra = axisDetail(a);
  const rb = axisDetail(b);
  const keep = ra.map((v, k) => Math.min(v, rb[k]));
  if (Math.min(...keep) < 1.5) return null;
  const across = [1, 0, 3, 2];
  const votes = [0, 0, 0, 0];
  let strength = 0;
  for (const m of mids) {
    const g = axisDetail(m);
    const ratio = g.map((v, k) => v / keep[k]);
    for (let k = 0; k < 4; k++) {
      if (ratio[k] < 0.5 && ratio[across[k]] >= 0.75) {
        votes[k] = votes[k] + 1;
        strength = Math.max(strength, 1 - ratio[k]);
      }
    }
  }
  const axis = votes.indexOf(Math.max(...votes));
  if (votes[axis] < Math.max(2, Math.ceil(mids.length * 0.4))) return null;
  let dx = 0;
  let dy = 0;
  const every = Math.max(1, Math.floor(mids.length / 3));
  mids.forEach((m, i) => {
    if (i % every !== 0) return;
    const early = i < mids.length / 2;
    const [mx, my] = travel(early ? a : b, m);
    dx += early ? mx : -mx;
    dy += early ? my : -my;
  });
  const sx = Math.abs(dx) >= 3 ? Math.sign(dx) : 0;
  const sy = Math.abs(dy) >= 3 ? Math.sign(dy) : 0;
  const horizontal = axis === 0;
  const vertical = axis === 1;
  let from = null;
  if (horizontal && sx !== 0) from = sx > 0 ? "left" : "right";
  else if (vertical && sy !== 0) from = sy > 0 ? "top" : "bottom";
  else if (!horizontal && !vertical && sx !== 0 && sy !== 0)
    from = `${sy > 0 ? "top" : "bottom"}-${sx > 0 ? "left" : "right"}`;
  return from ? { from, fit: round2(strength) } : null;
}
var GLITCH_REACH = 12;
function glitchFit(a, b, mids) {
  const { width: w, height: h } = a;
  if (mids.length < 2) return 0;
  let glitched = 0;
  for (const m of mids) {
    const shifts = [];
    let helped = 0;
    let rows = 0;
    for (let y = 2; y < h - 2; y += 3) {
      rows++;
      let best = 0;
      let bestErr = Number.POSITIVE_INFINITY;
      let zeroErr = Number.POSITIVE_INFINITY;
      for (const ref of [a, b]) {
        for (let s = -GLITCH_REACH; s <= GLITCH_REACH; s++) {
          let e = 0;
          for (let x = GLITCH_REACH; x < w - GLITCH_REACH; x++)
            e += Math.abs(m.gray[y * w + x] - ref.gray[y * w + x - s]);
          if (s === 0) zeroErr = Math.min(zeroErr, e);
          if (e < bestErr) {
            bestErr = e;
            best = s;
          }
        }
      }
      shifts.push(best);
      if (Math.abs(best) >= 2 && bestErr < 0.6 * zeroErr) helped++;
    }
    const spread = std(shifts);
    if (helped / rows >= 0.25 && spread >= 2.5) glitched++;
  }
  return glitched >= Math.max(2, Math.ceil(mids.length * 0.4)) ? round2(glitched / mids.length) : 0;
}
var SPIN_ANGLES = Array.from({ length: 25 }, (_, k) => -180 + k * 15).filter((d) => d !== 0);
var SPIN_SCALES = [0.8, 1, 1.3, 1.7];
function turned(p, deg, s) {
  const { width: w, height: h } = p;
  const r = deg * Math.PI / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x - w / 2) / s;
      const v = (y - h / 2) / s;
      const sx = Math.round(w / 2 + u * cos + v * sin);
      const sy = Math.round(h / 2 - u * sin + v * cos);
      out[y * w + x] = sx >= 0 && sy >= 0 && sx < w && sy < h ? p.gray[sy * w + sx] : 0;
    }
  }
  return out;
}
function spinFit(a, b, mids) {
  if (mids.length < 2) return null;
  const read = (source) => {
    const tries = SPIN_ANGLES.flatMap((deg) => SPIN_SCALES.map((s) => ({ deg, s, gray: turned(source, deg, s) })));
    const gainCache = /* @__PURE__ */ new Map();
    const gainOf = (i) => {
      let g = gainCache.get(i);
      if (!g) {
        const m = mids[i];
        const base = meanAbsDiff(m.gray, source.gray);
        let best = { deg: 0, s: 1, err: base };
        for (const t of tries) {
          const e = meanAbsDiff(m.gray, t.gray);
          if (e < best.err) best = { deg: t.deg, s: t.s, err: e };
        }
        g = { deg: best.deg, s: best.s, gain: base > 1e-6 ? 1 - best.err / base : 0 };
        gainCache.set(i, g);
      }
      return g;
    };
    const turns = (g) => g.deg !== 0 && g.gain >= 0.3;
    if (![0, Math.floor(mids.length / 2), mids.length - 1].some((i) => turns(gainOf(i)))) return null;
    const found = mids.map((_, i) => gainOf(i));
    const useful = found.filter(turns);
    if (useful.length < Math.max(2, Math.ceil(mids.length * 0.6))) return null;
    const sign = Math.sign(useful.reduce((s, f) => s + f.deg, 0));
    if (useful.some((f) => Math.sign(f.deg) !== sign)) return null;
    const turn = useful.reduce((best, f) => Math.abs(f.deg) > Math.abs(best) ? f.deg : best, 0);
    return { turn, grows: mean(useful.map((f) => f.s)) > 1.05, fit: round2(mean(useful.map((f) => f.gain))) };
  };
  const old = read(a);
  const fresh = read(b);
  if (old && fresh) return old.fit >= fresh.fit ? old : fresh;
  return old ?? fresh;
}

// src/video/presets.ts
var ramp = (v, lo, hi) => Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
var low = (v, hi, lo) => 1 - ramp(v, lo, hi);
var heading = (deg, tol = 45) => (f) => {
  if (f.angle === null) return 0;
  const d = Math.abs((f.angle - deg + 540) % 360 - 180);
  return Math.max(0, 1 - d / tol);
};
var startsAt = (x, y, tol = 0.35) => (f) => Math.max(0, 1 - Math.hypot(f.origin[0] - x, f.origin[1] - y) / tol);
var radial = (f) => ramp(f.radial, 0.25, 0.6) * (f.radial >= f.linear - 0.05 ? 1 : 0.4);
var sweeps = (f) => ramp(f.linear, 0.3, 0.7);
var ragged = (f) => ramp(f.ragged, 0.04, 0.12);
var neat = (f) => low(f.ragged, 0.12, 0.04);
var soft = (f) => ramp(f.soft, 0.15, 0.45);
var hard = (f) => low(f.soft, 0.4, 0.1);
var straight = (f) => ramp(f.linear - f.radial, -0.02, 0.12);
var flag = (on) => on ? 1 : 0;
var unordered = (f) => Math.min(low(f.linear, 0.3, 0.1), low(f.radial, 0.3, 0.1));
var CLOSES_TO_A_LINE = [
  { score: (f) => low(f.dark, 0.6, 0.3), weight: 3 },
  { score: startsAt(0.5, 0.5, 0.4), weight: 1 }
];
var PRESETS = {
  // a round opening with scalloped edges growing from the top centre
  "circle-1": [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.1), weight: 2 },
    { score: ragged, weight: 1 },
    { score: hard, weight: 1 }
  ],
  // soft cloud-like shapes with grey shadows expanding from the centre
  "circle-2": [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.5), weight: 2 },
    { score: soft, weight: 2 }
  ],
  // a band of thin diagonal lines sweeping from left to right
  "line-1": [
    { score: straight, weight: 1 },
    { score: heading(0), weight: 2 },
    { score: sweeps, weight: 2 },
    { score: neat, weight: 1 },
    { score: hard, weight: 1 }
  ],
  // vertical bars of different widths that widen
  "line-2": [
    { score: (f) => ramp(f.barsX, 0.02, 0.1), weight: 3 },
    { score: hard, weight: 1 }
  ],
  // two sections, one expanding right at the top and one left at the bottom
  "line-3": [{ score: (f) => flag(f.opposed), weight: 4 }],
  // a honeycomb of hexagons growing from the top
  hexagon: [
    { score: heading(90, 60), weight: 1.5 },
    { score: startsAt(0.5, 0.1, 0.45), weight: 1.5 },
    { score: (f) => Math.min(ramp(f.barsX, 0.04, 0.12), ramp(f.barsY, 0.04, 0.12)), weight: 2 }
  ],
  // small square openings sweeping diagonally from the upper left
  "square-1": [
    { score: straight, weight: 1 },
    { score: heading(45), weight: 2.5 },
    { score: sweeps, weight: 1 },
    { score: hard, weight: 1 }
  ],
  // diamonds expanding at the centre, outlines first
  "square-2": [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.5), weight: 2 },
    { score: hard, weight: 1 }
  ],
  // rows of tilted tiles with soft grey edges sweeping diagonally from the left
  "square-3": [
    { score: straight, weight: 1 },
    { score: heading(20, 40), weight: 2 },
    { score: sweeps, weight: 1 },
    { score: soft, weight: 1 }
  ],
  // irregular ink blots spreading from the lower middle
  "ink-1": [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.8), weight: 2 },
    { score: ragged, weight: 1.5 }
  ],
  // irregular ink-like shapes spreading upward from the bottom
  "ink-2": [
    { score: straight, weight: 1 },
    { score: heading(270), weight: 2.5 },
    { score: ragged, weight: 1.5 }
  ],
  // brush strokes sweeping diagonally from the bottom right to the top left
  "paint-1": [
    { score: straight, weight: 1 },
    { score: heading(225), weight: 2.5 },
    { score: ragged, weight: 1.5 }
  ],
  // broad vertical brush strokes with ragged edges sweeping left to right
  "paint-2": [
    { score: straight, weight: 1 },
    { score: heading(0), weight: 2 },
    { score: sweeps, weight: 1 },
    { score: ragged, weight: 2 }
  ],
  // a wave-shaped edge moving down from the top
  sea: [
    { score: straight, weight: 1.5 },
    { score: heading(90), weight: 2.5 },
    { score: sweeps, weight: 1.5 },
    { score: (f) => ramp(f.ragged, 0.02, 0.08) * low(f.ragged, 0.2, 0.1), weight: 1 }
  ],
  // a spiral opening from the centre
  swirl: [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.5), weight: 2 },
    { score: ragged, weight: 1 }
  ],
  // a band of closely packed cells sweeping left to right
  zebra: [
    { score: straight, weight: 1 },
    { score: heading(0), weight: 2 },
    { score: sweeps, weight: 1 },
    { score: (f) => ramp(f.barsY, 0.03, 0.1), weight: 1 }
  ],
  // a smoky band with sparkles spreading from the centre, soft all through
  memory: [
    { score: radial, weight: 1.5 },
    { score: startsAt(0.5, 0.5), weight: 1.5 },
    { score: (f) => ramp(f.soft, 0.3, 0.6), weight: 3 }
  ],
  // soft light and blurred bokeh covering the shot
  lens: [
    { score: soft, weight: 2 },
    { score: (f) => ramp(f.glow, 10, 40), weight: 2 },
    { score: unordered, weight: 1 }
  ],
  // bright areas spreading into a glow that fills the frame
  floodlight: [
    { score: (f) => ramp(f.glow, 15, 50), weight: 4 },
    { score: soft, weight: 1 }
  ],
  // matching colours change first, the rest blends: no spatial order
  "color-difference-dissolve": [
    { score: unordered, weight: 2 },
    { score: (f) => ramp(f.soft, 0.1, 0.4), weight: 2 },
    { score: (f) => flag(f.dark > 0.6), weight: 1 }
  ],
  // coarse pixel blocks
  pixelate: [{ score: (f) => flag(f.blocky), weight: 4 }],
  // the frame closes from the top and bottom into black, then opens
  blink: [
    { score: (f) => low(f.dark, 0.5, 0.2), weight: 3 },
    { score: (f) => f.angle === null ? 1 : 0.3, weight: 1 }
  ],
  // the shot closes to a centre line (horizontal for the vertical reveal, vertical for the horizontal one), black on both sides.
  // The two cannot be told apart by the features, so they come out together.
  "reveal-vertical": CLOSES_TO_A_LINE,
  "reveal-horizontal": CLOSES_TO_A_LINE
};
var PRESET_TYPES = Object.keys(PRESETS);
var MIN_SCORE = 0.62;
var MAX_CANDIDATES = 3;
function presetScores(f) {
  return Object.entries(PRESETS).map(([type, conditions]) => {
    const total = conditions.reduce((s, c) => s + c.weight, 0);
    const got = conditions.reduce((s, c) => s + c.weight * c.score(f), 0);
    return { type, score: round2(got / total) };
  });
}
function topPresets(scores) {
  return scores.filter((m) => m.score >= MIN_SCORE).sort((a, b) => b.score - a.score).slice(0, MAX_CANDIDATES);
}

// src/video/track.ts
var BINS2 = 4;
function changeThreshold(a, b) {
  return Math.max(6, 0.35 * Math.min(std(a), std(b)));
}
function changedShare(a, b) {
  const thr = changeThreshold(a, b);
  let c = 0;
  for (let k = 0; k < a.length; k++) if (Math.abs(a[k] - b[k]) > thr) c++;
  return c / a.length;
}
function toGray(rgb) {
  const g = new Float32Array(rgb.length / 3);
  for (let i = 0; i < g.length; i++)
    g[i] = luma601(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  return g;
}
function histogram(rgb) {
  const h = new Float32Array(BINS2 * BINS2 * BINS2);
  const n = rgb.length / 3;
  for (let i = 0; i < n; i++) {
    const r = Math.min(BINS2 - 1, Math.floor(rgb[i * 3] * BINS2 / 256));
    const g = Math.min(BINS2 - 1, Math.floor(rgb[i * 3 + 1] * BINS2 / 256));
    const b = Math.min(BINS2 - 1, Math.floor(rgb[i * 3 + 2] * BINS2 / 256));
    h[(r * BINS2 + g) * BINS2 + b] = h[(r * BINS2 + g) * BINS2 + b] + 1 / n;
  }
  return h;
}
function bhattacharyya(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.sqrt(a[i] * b[i]);
  return Math.sqrt(Math.max(0, 1 - s));
}
function buildTrack(frames) {
  const n = frames.count;
  const gray = frames.data.map(toGray);
  const hists = frames.data.map(histogram);
  const pix = new Float32Array(n);
  const hist = new Float32Array(n);
  const changed = new Float32Array(n);
  const luma = new Float32Array(n);
  const score = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const g = gray[i];
    luma[i] = mean(g);
    if (i === 0) continue;
    const p = gray[i - 1];
    pix[i] = meanAbsDiff(g, p) / 255;
    changed[i] = changedShare(g, p);
    hist[i] = bhattacharyya(hists[i - 1], hists[i]);
    score[i] = 0.6 * hist[i] + 0.4 * Math.min(1, pix[i] * 4);
  }
  return { count: n, fps: frames.fps, gray, pix, hist, changed, luma, score };
}
function localMedian(x, i, radius) {
  const w = [];
  for (let k = Math.max(0, i - radius); k <= Math.min(x.length - 1, i + radius); k++)
    if (k !== i) w.push(x[k]);
  if (!w.length) return 0;
  w.sort((a, b) => a - b);
  return w[Math.floor(w.length / 2)];
}

// src/video/transitions.ts
function fadeThrough(mids) {
  for (const m of mids.slice(1)) {
    if (std(m) > 8) continue;
    const l = mean(m);
    if (l < 25) return "black";
    if (l > 232) return "white";
  }
  return null;
}
function dissolveFit(a, b, mids) {
  const dab = meanAbsDiff(a, b);
  if (dab < 1e-6) return 0;
  let prev = -1;
  let resid = 0;
  let rises = 0;
  for (const m of mids) {
    let num = 0;
    let den = 0;
    for (let i = 0; i < a.length; i++) {
      const d = b[i] - a[i];
      num += (m[i] - a[i]) * d;
      den += d * d;
    }
    const alpha = Math.min(1, Math.max(0, den > 0 ? num / den : 0));
    let r = 0;
    for (let i = 0; i < a.length; i++)
      r += Math.abs(m[i] - (a[i] + alpha * (b[i] - a[i])));
    resid += r / a.length / dab;
    if (alpha >= prev - 0.05) rises++;
    prev = alpha;
  }
  const avg = resid / mids.length;
  const monotonic = rises === mids.length;
  return monotonic ? Math.max(0, 1 - avg / 0.5) : 0;
}
var MIN_DIFFERENCE = 20;
var DIRECTIONS = ["left", "right", "up", "down"];
var MODES = ["wipe", "push", "cover", "reveal"];
function at(pic, dir, p, c) {
  const { width: w, height: h, gray } = pic;
  if (dir === "left") return gray[c * w + (w - 1 - p)];
  if (dir === "right") return gray[c * w + p];
  if (dir === "up") return gray[(h - 1 - p) * w + c];
  return gray[p * w + c];
}
function composeError(m, a, b, dir, mode, d) {
  const horiz = dir === "left" || dir === "right";
  const len = horiz ? m.width : m.height;
  const cross = horiz ? m.height : m.width;
  let err = 0;
  for (let p = 0; p < len; p++) {
    for (let c = 0; c < cross; c++) {
      let v;
      if (p < d) v = mode === "wipe" || mode === "reveal" ? at(b, dir, p, c) : at(b, dir, len - d + p, c);
      else v = mode === "wipe" || mode === "cover" ? at(a, dir, p, c) : at(a, dir, p - d, c);
      err += Math.abs(at(m, dir, p, c) - v);
    }
  }
  return err / (len * cross);
}
function edgeFit(a, b, mids) {
  let best = null;
  for (const dir of DIRECTIONS) {
    const len = dir === "left" || dir === "right" ? a.width : a.height;
    for (const mode of MODES) {
      let total = 0;
      let last = -1;
      let monotonic = true;
      for (const m of mids) {
        let e = Number.POSITIVE_INFINITY;
        let at_ = 0;
        for (let d = 0; d <= len; d++) {
          const x = composeError(m, a, b, dir, mode, d);
          if (x < e) {
            e = x;
            at_ = d;
          }
        }
        if (at_ < last - 2) monotonic = false;
        last = at_;
        total += e;
        if (!monotonic || best && total >= best.err * mids.length) break;
      }
      const err = monotonic ? total / mids.length : Number.POSITIVE_INFINITY;
      if (!best || err < best.err) best = { dir, mode, err };
    }
  }
  return best;
}
var GRID_X = 8;
var GRID_Y = 6;
function blockDiff(x, y) {
  const out = new Float32Array(GRID_X * GRID_Y);
  const cnt = new Float32Array(GRID_X * GRID_Y);
  for (let py = 0; py < x.height; py++) {
    const gy = Math.min(GRID_Y - 1, Math.floor(py * GRID_Y / x.height));
    for (let px = 0; px < x.width; px++) {
      const gx = Math.min(GRID_X - 1, Math.floor(px * GRID_X / x.width));
      const k = gy * GRID_X + gx;
      out[k] = out[k] + Math.abs(x.gray[py * x.width + px] - y.gray[py * x.width + px]);
      cnt[k] = cnt[k] + 1;
    }
  }
  for (let k = 0; k < out.length; k++) out[k] = out[k] / Math.max(1, cnt[k]);
  return out;
}
function regionFit(a, b, mids) {
  const dab = blockDiff(a, b);
  const sorted = [...dab].sort((p, q) => p - q);
  const med = sorted[Math.floor(sorted.length / 2)];
  const sig = [];
  for (let k = 0; k < dab.length; k++) if (dab[k] > Math.max(10, 0.5 * med)) sig.push(k);
  if (sig.length / dab.length < 0.4 || mids.length < 2) return null;
  const pure = [];
  const share2 = [];
  const isNew = [];
  for (const m of mids) {
    const da = blockDiff(m, a);
    const db = blockDiff(m, b);
    let p = 0;
    let n = 0;
    const flags = [];
    for (const k of sig) {
      if (Math.min(da[k], db[k]) < 0.4 * dab[k]) p++;
      const isN = db[k] < da[k];
      if (isN) n++;
      flags.push(isN);
    }
    pure.push(p / sig.length);
    share2.push(n / sig.length);
    isNew.push(flags);
  }
  const central = pure.filter((_, i) => share2[i] > 0.2 && share2[i] < 0.8);
  const useCentral = central.length ? central : pure;
  const sortedPure = [...pure].sort((p, q) => p - q);
  if (Math.min(...useCentral) < 0.6 || sortedPure[Math.floor(pure.length * 0.2)] < 0.7) return null;
  if (share2[share2.length - 1] - share2[0] < 0.3) return null;
  for (let j = 0; j < sig.length; j++) {
    let flips = 0;
    for (let i = 1; i < mids.length; i++) if (isNew[i - 1][j] && !isNew[i][j]) flips++;
    if (flips > 0 && flips / sig.length > 0.2) return null;
  }
  const when = [];
  const xs = [];
  const ys = [];
  const rad = [];
  for (let j = 0; j < sig.length; j++) {
    const k = sig[j];
    let w = mids.length;
    for (let i = 0; i < mids.length; i++) {
      if (isNew[i][j]) {
        w = i;
        break;
      }
    }
    const gx = k % GRID_X;
    const gy = Math.floor(k / GRID_X);
    when.push(w);
    xs.push(gx);
    ys.push(gy);
    rad.push(Math.hypot((gx - (GRID_X - 1) / 2) / GRID_X, (gy - (GRID_Y - 1) / 2) / GRID_Y));
  }
  const cx = correlation(when, xs);
  const cy = correlation(when, ys);
  const cr = correlation(when, rad);
  let direction;
  if (Math.max(Math.abs(cx), Math.abs(cy), Math.abs(cr)) >= 0.55) {
    if (Math.abs(cr) >= Math.max(Math.abs(cx), Math.abs(cy))) direction = cr > 0 ? "center_out" : "edges_in";
    else if (Math.min(Math.abs(cx), Math.abs(cy)) >= 0.45) direction = "diagonal";
    else if (Math.abs(cx) > Math.abs(cy)) direction = cx > 0 ? "right" : "left";
    else direction = cy > 0 ? "down" : "up";
  }
  const sp = [...pure].sort((p, q) => p - q);
  return { direction, pure: sp[Math.floor(sp.length / 2)] };
}
function discScore(mask, w, h) {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    area++;
    cx += i % w;
    cy += Math.floor(i / w);
  }
  if (area === 0) return 0;
  cx /= area;
  cy /= area;
  if (Math.hypot(cx - w / 2, cy - h / 2) > 0.2 * Math.max(w, h)) return 0;
  const r = Math.sqrt(area / Math.PI);
  let inside = 0;
  let disc = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (Math.hypot(x - cx, y - cy) <= r) {
        disc++;
        if (mask[y * w + x]) inside++;
      }
    }
  }
  return inside / (disc + area - inside);
}
function discFit(a, b, mids) {
  const { width: w, height: h } = a;
  let opening = 0;
  let closing = 0;
  let fits = 0;
  for (const m of mids) {
    const isNew = new Uint8Array(w * h);
    const isOld = new Uint8Array(w * h);
    let usable = 0;
    let nNew = 0;
    for (let i = 0; i < w * h; i++) {
      if (Math.abs(a.gray[i] - b.gray[i]) < 12) continue;
      usable++;
      const da = Math.abs(m.gray[i] - a.gray[i]);
      const db = Math.abs(m.gray[i] - b.gray[i]);
      if (db < da) {
        isNew[i] = 1;
        nNew++;
      } else isOld[i] = 1;
    }
    if (usable < 0.3 * w * h || nNew < 0.03 * usable || nNew > 0.97 * usable) continue;
    const o = discScore(isNew, w, h);
    const c = discScore(isOld, w, h);
    if (o >= 0.7 && o >= c) {
      opening++;
      fits += o;
    } else if (c >= 0.7) {
      closing++;
      fits += c;
    } else return null;
  }
  const n = opening + closing;
  if (n === 0 || opening > 0 && closing > 0) return null;
  return { direction: opening > 0 ? "center_out" : "edges_in", fit: round2(fits / n) };
}
function describeTransition(a, b, mids) {
  if (!mids.length) return { kind: "uncertain", fit: 0 };
  const via = fadeThrough(mids.map((m) => m.gray));
  if (via) return { kind: "fade", via, fit: 1 };
  const flash = flashFit(a, b, mids);
  if (flash >= 0.5) return { kind: "flash", via: "white", fit: round2(flash) };
  const dis = dissolveFit(
    a.gray,
    b.gray,
    mids.map((m) => m.gray)
  );
  const dab = meanAbsDiff(a.gray, b.gray);
  const edge = edgeFit(a, b, mids);
  const edgeScore = edge && dab > 0 ? Math.max(0, 1 - edge.err / (0.3 * dab)) : 0;
  const asEdge = () => {
    if (!edge || edgeScore <= 0.4) return null;
    if (edge.mode === "wipe") return { kind: "wipe", direction: edge.dir, fit: round2(edgeScore) };
    return { kind: "slide", direction: edge.dir, mode: edge.mode, fit: round2(edgeScore) };
  };
  if (edgeScore >= 0.75) return asEdge();
  const disc = discFit(a, b, mids);
  if (disc) return { kind: "wipe", direction: disc.direction, fit: disc.fit };
  const region = regionFit(a, b, mids);
  if (region)
    return { kind: "wipe", ...region.direction ? { direction: region.direction } : {}, fit: round2(region.pure) };
  if (dis >= 0.4) return { kind: "dissolve", fit: round2(dis) };
  const zoom = zoomFit(a, b, mids);
  if (zoom) return { kind: "zoom", direction: zoom.direction, fit: zoom.fit };
  if (dab >= MIN_DIFFERENCE) {
    const spin = spinFit(a, b, mids);
    if (spin) return { kind: "spin", turn: spin.turn, grows: spin.grows, fit: spin.fit };
    const whip = whipFit(a, b, mids);
    if (whip) return { kind: "whip", from: whip.from, fit: whip.fit };
    const glitch = glitchFit(a, b, mids);
    if (glitch > 0) return { kind: "glitch", fit: glitch };
    const blur = blurFit(a, b, mids);
    if (blur > 0) return { kind: "blur", fit: blur };
  }
  return asEdge() ?? { kind: "uncertain", fit: 0 };
}

// src/video/vn-transition-looks-data.ts
var VN_LOOK_TYPES = [
  "fade-black",
  "fade-white",
  "zoom-blur",
  "zoom-blur-reverse",
  "rotate-zoom",
  "rotate-zoom-reverse",
  "dissolve",
  "color-difference-dissolve",
  "shake-top-left",
  "shake-bottom-left",
  "shake-bottom-right",
  "shake-top-right",
  "shake-top",
  "shake-left",
  "shake-bottom",
  "shake-right",
  "floodlight",
  "blur",
  "pixelate",
  "circle-crop",
  "circle-crop-reverse",
  "push-top",
  "push-left",
  "push-bottom",
  "push-right",
  "rotate-blur",
  "rotate-blur-reverse",
  "spin",
  "spin-reverse",
  "slide-top",
  "slide-left",
  "slide-bottom",
  "slide-right",
  "wipe-top",
  "wipe-left",
  "wipe-bottom",
  "wipe-right",
  "blink",
  "reveal-vertical",
  "reveal-horizontal",
  "circle-1",
  "circle-2",
  "line-1",
  "line-2",
  "line-3",
  "hexagon",
  "square-1",
  "square-2",
  "square-3",
  "ink-1",
  "ink-2",
  "paint-1",
  "paint-2",
  "sea",
  "swirl",
  "zebra",
  "memory",
  "lens",
  "glitch",
  "fade-black",
  "fade-white",
  "zoom-blur",
  "zoom-blur-reverse",
  "rotate-zoom",
  "rotate-zoom-reverse",
  "dissolve",
  "color-difference-dissolve",
  "shake-top-left",
  "shake-bottom-left",
  "shake-bottom-right",
  "shake-top-right",
  "shake-top",
  "shake-left",
  "shake-bottom",
  "shake-right",
  "floodlight",
  "blur",
  "pixelate",
  "circle-crop",
  "circle-crop-reverse",
  "push-top",
  "push-left",
  "push-bottom",
  "push-right",
  "rotate-blur",
  "rotate-blur-reverse",
  "spin",
  "spin-reverse",
  "slide-top",
  "slide-left",
  "slide-bottom",
  "slide-right",
  "wipe-top",
  "wipe-left",
  "wipe-bottom",
  "wipe-right",
  "blink",
  "reveal-vertical",
  "reveal-horizontal",
  "circle-1",
  "circle-2",
  "line-1",
  "line-2",
  "line-3",
  "hexagon",
  "square-1",
  "square-2",
  "square-3",
  "ink-1",
  "ink-2",
  "paint-1",
  "paint-2",
  "sea",
  "swirl",
  "zebra",
  "memory",
  "lens",
  "glitch"
];
var VN_LOOK_LENGTH = 160;
var VN_LOOK_DATA = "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3v4KAAwDsAQSAuABzAGaAWgBwgHCAcwB1gHCAcwBmgGaAcIBmgGuAVb/4v9cA5gD4AHqAcIBwgESAlgCTgISAvQBWAJYAhwCzAG4AcwBzAHE/+L/6AOCAJQClAKUApQCngKeAqgCngKUArICsgKUApQCngKeApQC9v/O/ygAFAAUAAoAAAAKAAoAHgAeABQAFAAKAAoACgAUAB4AFAAKABQAEP++AB4AFAAKAAAAAAAAABQAFAAUABQAAAAKAAoAFAAUAAoAAAAUAMr+SgEUABQACgAAAAAAAAAUABQACgAKAAAACgAKAAoAFAAKAAoAHgDK/tYBFABuAG4AjACMAHgAeAB4AHgAbgB4AIwAggB4AIIAeABaAPb/1P4mAhQAngKoAqgCngKUArICngKeAp4CngKUApQCvAKoAp4CqAIAAC7/sgIUALICqAKyArICqAKoAqgCsgKyArICsgKoAqgCqAKyAqgCCgB+/z4DFAC8ArICvAK8ArwCvAK8ArwCsgK8ArwCvAK8ArwCvAKyAh4A9v/UAxQAvAKyArwCvAK8ArwCvAKyArICvAK8ArICvAK8ArICvAJi/Q4BqALuAiIB5gD6ANIA3AAEAQ4BGAEOAQQB+gAEAfoABAEYAQQB0P0iAagC7gIiAeYA+gDSANwABAEOARgBDgEEAfoABAH6AAQBGAEEAZT9uAH4AlwDfAFKAXwBSgFUAXIBXgFoAWgBaAFeAWgBaAFeAWgBXgEC/swB+AJcA3wBSgF8AUoBVAFyAV4BaAFoAWgBXgFoAWgBXgFoAV4BZv7MAfgCUgN8AVQBfAFKAVQBcgFeAXIBcgFoAWgBaAFoAV4BaAFeAdT+1gH4AlIDfAFUAXwBSgFUAXIBXgFyAXIBaAFoAWgBaAFeAWgBXgH8/n7/tgPmAHYCdgKAAooCdgJ2AooCgAJsAmwCdgJ2AooClAKUApQCav+I/7YD5gB2AnYCgAKKAnYCdgKKAoACbAJsAnYCdgKKApQClAKUAsT/4v8AAB4AFAAUAAoACgAKABQAFAAUAB4ACgAKABQAFAAUABQACgBW/+z/eABmA8gAvgDIAKoAtAC0ALQAoADIAMgAyACgAL4AvgDIAKoA6P5S/mQAWAKCAHgAggCgAIIAggCCALQAeAB4AHgAoACqAKAAoADIAHr+uvr6ABAEXgFeAVQByABUAV4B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AAAAAAoAAAAAAAAAAAAAAAAAAABW/7D/RgD+ATwAPABGADwAbgB4AG4AggBuAGQAbgBkAGQAZABuAG4A8v5I/nwB3AUiAQ4BIgEEAZABuAHCAbgBpAGaAYYBaAGkAbgBpAGkAYT+FvkOAegD8ADmAPAA5gBAAXIBaAFUAUABNgE2ASIBNgFAASIBLAGQAfL55AIqAzoCOgI6AiYCHAImAjoCRAIwAiYCJgImAnwBXgFoAV4BGAGE/hICSgaGAXwBmgGQAZoBmgF8AWgBcgF8AYYBhgHWAa4BhgG4AaoA9v+sA9YBYgJiAmwCbAJsAmwCbAJiAmICbAJiAmwCdgJ2AmICbAI8ABQA6AMKALwCvAK8ArwCvAK8ArwCvAK8ArwCvAK8ArwCvAK8ArwCPAAAAAAAKAAKAAoACgAAAAoACgAKAAoACgAKAAAACgAKAAoACgAKAKoAnP/IAMoDqgCgAIwAlgCgAKAAlgCWAKAAoACgAKAAlgCMAIwAlgAYASz8UgP+BswBEgLgARICuAH+ARICEgLgAf4BCAIcArgBCAIIAggCkAHe9JoBcANyAVQBSgFyAZoBVAFoAUoBhgFKAV4BaAGGAWgBVAFUAYT+OvP4AmYDhgGaAXwBwgGuAZABhgHCAZoBpAGaAdYBkAFyAXIBpAHy/tD9sgIeBVQBXgFeAZoBfAF8AWgBVAFyAXIBhgGaAWgBaAFeAVQBVv+w/4QD0AImAjACHAI6AhICHAIcAk4CMAImAiYCTgIcAiYCJgJOAsT/7P/oAwoAsgK8ArwCsgKyArICvAK8ArwCvAKyArICsgKyArwCvAJGAHgAFAC0ABQAFAAUAAoAFAAoACgAHgAeABQAFAAeAB4AHgAeAB4A/gFI/iIBPgO0AMgA5gCqANwA8ADwAOYA0gDwANwA3ADSAOYA+gDcABYDGPcmAjgEQAFAAWgBNgFKAXIBXgFUAVQBaAFoAVQBVAFeAXIBSgFyFYjr6AOeG/QB6gESAv4B/gEIAvQB/gHqAfQB/gEIAhIC9AEIAggC+hTY6+gDlBv0AeoBEgL+Af4BCAL0Af4B6gH0Af4BCAISAvQBCAIIApIJHALoAwgMCAL+ASYCJgIcAhwCCAISAv4BEgISAhwCMAISAhICJgIUBUoB6ANUBk4CRAJiAlgCTgJYAlgCbAJOAlgCWAJiAmICWAJsAnYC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9v8AAMYCdATCAa4BdgJ2ApoB6gFsAnYCkAGaAWwCbAK4AeoBdgJ2AgAACgCAAkIEjAD0AUQCTgJuAOABTgJOAngA4AFOAk4CeADqAVgCWAIUAAoA0AJgBF4BMAI6AiYCpAEmAjACMAJoASYCJgIcAqQBOgIwAiYCKAAKANoCpgT+Af4B/gH+AfQB9AH0AQgC9AHqAf4B/gH0AQgCCAISAhQAMgAEAXQEvgDcAMgAyAC+ALQAtACgALQAtACqAKAAtACgAJYAoAAAABQAbAIIB0oBVAFKAXIBXgFUAYYBkAGGAXwBcgF8AUoBcgGQAYYB9v8oABwCyAXgAeoB9AH0AUABLAFAASwBDgEiARgBDgEYAQQBBAEEAeL/CgC8ApwEngKeAp4CqAJiAkQCTgJYAiwBIgEOARgB+gAYASwBGAEUAB4ASgHOBPoAIgEiATYBLAHwAAQB8ACCAJYAjAB4AFAAPAA8AEYAAABQABYDggWuAcIBwgHWAbgBmgGkAZoB6gHqAfQB/gHMAeAB6gHqAez/ZAA+A9ACdgKAAnYCdgKAAmwCbAJsAnYCdgJ2AoACLAEsASIBLAHY/woAhAOeAkQCRAI6AjoCWAJiAlgCYgI6AjACMAIwAiYCHAIcAjAC4v8UAFQB+gVyAYYBcgFUASIBaAFyAXIBXgFeAVQBVAE2AXwBfAF8Afb/FACWAH4E3AC+AMgAyADSANIAyAC+AMgAtAC+AL4A0gDSAL4AvgAKACgAqgCgBaAABAEEAfAAtACqAAQBBAGgAOYA8ADwAL4AyAAYAQ4BHgAeALQAcgaqAOYAIgEiAaoAtAAYAQQBqgDSAA4BGAGqAMgAGAEOAez/AADGAogEdgJiArgBhgFsAnYC4AGuAWwCdgKkAZABdgJ2AuABrgEAAAoAgAI4BE4CTgLqAW4AYgJiAuABggBOAjoC4AFuAFgCTgLgAW4AFAAKANoCYAQmAhwCMAJoAToCMAImApoBHAImAjACcgE6AiYCJgKaASgAFADaAqYECAL+AQgC/gESAhIC9AH0Af4B/gEIAggCEgIIAuoB/gE8APb/AABaAAoAAAAeACgACgAAABQAFAAUAAoAAAAKABQAFAAKAAoAqgCm//QBpAb6AIIApAGkAZABeAAEAeAB4AEEAXgAhgGQAaQBlgD6AA4Bxv3qAVQGQAE2ASwBLAEiAQQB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WgCMAEYAHgAoAJYA5gDIADIAqgCI+qj90gAOBoAC8AD6ACwBigJQACIB5gAcAh4AHAI2AbwCyAAiAQQB5vaM+2gBFAqoAvAAdgIsAYoCUAByAeYAHAIeAIACNgG8AsgAlAIEAUTzbPj0ASQOqALwAHYCLAGKAlAAcgHmABwCHgCAAjYBvALIAJQCBAEw85T40AIGDqgC8AB2AiwBigJQAHIB5gAcAh4AgAI2AbwCyACUAgQB0vbm+yADCgqoAvAAdgIsAYoCUAByAeYAHAIeAIACNgG8AsgAlAIEAX76+P1wAwQGqALwAHYCLAGKAlAA/gHwABwCggCKAjYBvALIAJQCBAE0/mr/wAP+AagCzAGAAjYBlAJOAnYCwgFsAjoCsgKuAbwCgAKoAkoBhgGI/24AmgE8AB4ARgCgAEYARgDcAIIAPAAeANIAlgAKAEYAKACCAM4EFv5oAQoFqALwAHYCLAGKAlAAcgHmABwCHgCAAkABvAK+AJQC3AAMCA78WAJ6CKgC8AB2AiwBigJQAHIB5gAcAh4AgAJAAbwCvgCUAtwASgva+EgD4AuoAvAAdgIsAYoCUAByAeYAHAIeAIACQAG8Ar4AlALcAHwLlPjoA/4LqALwAHYCLAGKAlAAcgHmABwCHgCAAkABvAK+AJQC3AA0CKD76AOOCKgC8AB2AiwBigJQAHIB5gAcAh4AgAJAAbwCvgCUAtwA7AS8/egDKAWoAlQBdgIsAYoC1gFyAeYAHAK4AYACQAG8AjoClALcAKQBav/oA7gBsgKoAoACSgGeAoACRALCAWwCYgKoAvQBvAKeAp4CQAGE/qAADANgBEoBwgFiAiIBfAF2AswBIgF8AagCgAJKAXwBEgKeAr4Atv4oAAwDYARKAcIBYgIiAXwBdgLMASIBfAGoAoACSgF8ARICngK+AOj+uv8MA2AESgHCAWICIgF8AXYCzAEiAXwBqAKAAkoBfAESAp4CvgAk/xgBhAMmAv4BWAKUAjoCRAKyAjoC4AFEArICngIcAkQClAKoAswBVv+0AIQDJgL+AVgClAI6AkQCsgI6AuABRAKyAp4CHAJEApQCqALMAX7/DgHKA8gAdgKKArIClAKeArIClAJ2Ap4CsgKoAooCngKoAqgCdgK6/7QAygPIAHYCigKyApQCngKyApQCdgKeArICqAKKAp4CqAKoAnYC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";

// src/video/vn-transition-looks.ts
var LOOK_POINTS = 8;
var GRID = 4;
var WEIGHTS = { brightness: 2, sharpness: 1.5, blend: 1, error: 2, grid: 0.7 };
function sharpness(g, width, height) {
  let s = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      s += Math.abs(
        4 * g[i] - g[i - 1] - g[i + 1] - g[i - width] - g[i + width]
      );
      n++;
    }
  return n ? s / n : 0;
}
var meanOf = (g) => {
  let s = 0;
  for (let i = 0; i < g.length; i++) s += g[i];
  return s / g.length;
};
function transitionLook(a, b, mids, width, height) {
  if (mids.length < 2) return null;
  const la = meanOf(a);
  const lb = meanOf(b);
  const sa = sharpness(a, width, height);
  const sb = sharpness(b, width, height);
  let dd = 1e-6;
  let dab = 0;
  for (let i = 0; i < a.length; i++) {
    const d = b[i] - a[i];
    dd += d * d;
    dab += Math.abs(d);
  }
  dab = dab / a.length + 1;
  const out = [];
  for (let q = 0; q < LOOK_POINTS; q++) {
    const p = (q + 0.5) / LOOK_POINTS;
    const m = mids[Math.min(mids.length - 1, Math.floor(p * mids.length))];
    let dot = 0;
    for (let i = 0; i < a.length; i++)
      dot += (m[i] - a[i]) * (b[i] - a[i]);
    const alpha = Math.min(1, Math.max(0, dot / dd));
    let err = 0;
    const near = new Float32Array(GRID * GRID);
    const count = new Float32Array(GRID * GRID);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const av = a[i];
        const bv = b[i];
        const mv = m[i];
        err += Math.abs(mv - ((1 - alpha) * av + alpha * bv));
        const cell = Math.min(GRID - 1, Math.floor(y * GRID / height)) * GRID + Math.min(GRID - 1, Math.floor(x * GRID / width));
        count[cell] = count[cell] + 1;
        if (Math.abs(mv - bv) < Math.abs(mv - av)) near[cell] = near[cell] + 1;
      }
    out.push(
      WEIGHTS.brightness * (meanOf(m) - ((1 - p) * la + p * lb)) / 64,
      WEIGHTS.sharpness * Math.log((sharpness(m, width, height) + 1) / ((1 - p) * sa + p * sb + 1)),
      WEIGHTS.blend * alpha,
      WEIGHTS.error * err / a.length / dab
    );
    for (let c = 0; c < GRID * GRID; c++)
      out.push(WEIGHTS.grid * near[c] / Math.max(1, count[c]));
  }
  return out.map(round2);
}
var library = null;
function looks() {
  if (!library) {
    const bytes = Buffer.from(VN_LOOK_DATA, "base64");
    library = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  }
  return library;
}
var DESCRIPTION_PULL = 0.5;
var NO_DESCRIPTION = 0.3;
function matchVnLooks(fp, descriptions, count = 3) {
  if (fp.length !== VN_LOOK_LENGTH) return [];
  const lib = looks();
  const described = new Map(descriptions.map((d) => [d.type, d.score]));
  const best = /* @__PURE__ */ new Map();
  VN_LOOK_TYPES.forEach((type, row) => {
    let s = 0;
    for (let i = 0; i < fp.length; i++) s += (fp[i] - lib[row * fp.length + i] / 1e3) ** 2;
    const d = Math.sqrt(s) - DESCRIPTION_PULL * (described.get(type) ?? NO_DESCRIPTION);
    if (d < (best.get(type) ?? Number.POSITIVE_INFINITY)) best.set(type, d);
  });
  return [...best].sort((x, y) => x[1] - y[1]).slice(0, count).map(([type, distance]) => ({ type, distance: round2(distance) }));
}

// src/video/boundaries.ts
var MIN_STRENGTH = 0.04;
var MIN_MASK_STRENGTH = 0.08;
var MIN_SCENE_SHARE = 0.25;
var AFTER_STEP_SHARE = 0.5;
var BUILD_UP_GAP_SEC = 0.6;
function settlesAtOnce(track, s, e) {
  if (e <= s || track.changed[s] < MIN_SCENE_SHARE) return false;
  const step = track.pix[s] * 255;
  const first = track.gray[s];
  for (let k = s + 1; k <= e; k++)
    if (meanAbsDiff(first, track.gray[k]) > AFTER_STEP_SHARE * step) return false;
  return true;
}
function activeRuns(track) {
  const n = track.count;
  const radius = Math.max(4, Math.round(track.fps * 0.5));
  const gap = Math.max(1, Math.round(track.fps * 0.04));
  const active = [];
  for (let i2 = 0; i2 < n; i2++) {
    const s = track.score[i2];
    active.push(i2 > 0 && s > Math.max(0.04, 2.5 * localMedian(track.score, i2, radius) + 0.02));
  }
  const runs = [];
  let i = 1;
  while (i < n) {
    if (!active[i]) {
      i++;
      continue;
    }
    let j = i;
    let k = i + 1;
    while (k < n && k - j <= gap + 1) {
      if (active[k]) j = k;
      k++;
    }
    runs.push([i, j]);
    i = j + 1;
  }
  const flat = (k) => track.luma[k] < 20 || track.luma[k] > 235;
  const merged = [];
  for (const run of mergeRuns([...runs, ...gradualRuns(track)])) {
    const last = merged[merged.length - 1];
    let bridged = last !== void 0 && run[0] - last[1] > 1;
    for (let k = (last?.[1] ?? 0) + 1; bridged && k < run[0]; k++) if (!flat(k)) bridged = false;
    if (last && bridged) last[1] = run[1];
    else merged.push([run[0], run[1]]);
  }
  return merged;
}
var MIN_GRADUAL_SEC = 0.25;
var QUIET_SIDE_SEC = 0.2;
function gradualRuns(track) {
  const n = track.count;
  const sorted = Array.from(track.score).sort((x, y) => x - y);
  const floor = sorted[Math.floor(n / 4)] ?? 0;
  const quietLevel = Math.max(8e-3, 2 * floor);
  const quiet = (k2) => track.score[k2] <= quietLevel;
  const side = Math.max(2, Math.round(track.fps * QUIET_SIDE_SEC));
  const minLen = Math.max(3, Math.round(track.fps * MIN_GRADUAL_SEC));
  const runs = [];
  let k = 1;
  while (k < n) {
    if (quiet(k)) {
      k++;
      continue;
    }
    let j = k;
    while (j + 1 < n && !quiet(j + 1)) j++;
    const level = median(Array.from(track.score.subarray(k, j + 1)));
    const still = (f) => track.score[f] <= Math.max(quietLevel, 0.15 * level);
    const quietSide = (from, step) => Array.from({ length: side }, (_, d) => from + step * d).filter((f) => f >= 1 && f < n && still(f)).length >= side - 1;
    const before = k - side >= 1 && quietSide(k - 1, -1);
    const after = j + side < n && quietSide(j + 1, 1);
    if (before && after && j - k + 1 >= minLen) runs.push([k, j]);
    k = j + 1;
  }
  return runs;
}
function mergeRuns(runs) {
  const out = [];
  for (const [s, e] of [...runs].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && s <= last[1] + 2) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}
function detectChanges(frames, track = buildTrack(frames), maxSec = 2.5) {
  const out = [];
  const small = [];
  const pic = (i) => ({
    width: frames.width,
    height: frames.height,
    gray: track.gray[i]
  });
  for (const [s, e] of activeRuns(track)) {
    const a = s - 1;
    if (a < 0 || e - s + 1 > maxSec * frames.fps) continue;
    const strength = meanAbsDiff(track.gray[a], track.gray[e]) / 255;
    if (strength < MIN_STRENGTH) continue;
    const base = {
      startFrame: s,
      endFrame: e,
      startSec: round3(frames.timeOf(s)),
      endSec: round3(frames.timeOf(e)),
      durationSec: round3(frames.timeOf(e) - frames.timeOf(s)),
      strength: round3(strength)
    };
    const cut = { kind: "cut", ...base, durationSec: 0, endFrame: s, endSec: base.startSec };
    if (settlesAtOnce(track, s, e) && flashFit(pic(a), pic(e), [pic(s)]) < 0.5) {
      out.push({ ...cut, note: "the picture keeps changing after the cut" });
      continue;
    }
    if (changedShare(track.gray[a], track.gray[e]) < MIN_SCENE_SHARE) {
      small.push(cut);
      continue;
    }
    if (e - s + 1 <= 2) {
      const disc = e - s + 1 === 2 ? discFit(pic(a), pic(e), [pic(s)]) : null;
      out.push(disc ? { kind: "wipe", direction: disc.direction, fit: disc.fit, ...base } : cut);
      continue;
    }
    const mids = [];
    for (let i = s; i < e; i++) mids.push(pic(i));
    const fp = transitionLook(
      track.gray[a],
      track.gray[e],
      mids.map((m) => m.gray),
      frames.width,
      frames.height
    );
    const features = fp ? maskFeatures(pic(a), pic(e), mids) : null;
    const descriptions = features ? presetScores(features) : [];
    const vnMatches = fp ? matchVnLooks(fp, descriptions) : [];
    const matched = vnMatches.length ? { vnMatches } : {};
    const d = describeTransition(pic(a), pic(e), mids);
    const open = d.kind === "wipe" && (!d.direction || d.direction === "diagonal") || d.kind === "uncertain";
    const shape = open ? wipeShape(pic(a), pic(e), mids, dominantColour(frames.data[e])) : null;
    const usable = shape !== null && usableShape(shape, d.kind === "uncertain");
    const direction = usable ? presetDirection(shape) : null;
    if (usable && direction) {
      out.push({ kind: "wipe", direction, fit: shape.fit, ...base, ...matched });
      continue;
    }
    const matches = open && strength >= MIN_MASK_STRENGTH ? topPresets(descriptions) : [];
    const [best] = matches;
    const withPresets = { ...base, ...matched, ...best ? { presets: matches } : {} };
    if (usable) {
      out.push({ kind: "wipe", fit: shape.fit, shape, ...withPresets });
      continue;
    }
    if (d.kind === "uncertain" && best) {
      out.push({ kind: "mask", fit: best.score, ...withPresets });
      continue;
    }
    const { kind, fit, ...rest } = d;
    out.push({ kind, ...rest, fit, ...withPresets });
  }
  const alone = small.filter(
    (b) => !small.some((o) => o !== b && Math.abs(o.startSec - b.startSec) <= BUILD_UP_GAP_SEC)
  );
  return {
    boundaries: [...out, ...alone].sort((x, y) => x.startFrame - y.startFrame),
    inner: small.filter((b) => !alone.includes(b)).map((b) => ({
      startSec: b.startSec,
      share: round3(
        changedShare(track.gray[b.startFrame - 1], track.gray[b.endFrame])
      )
    }))
  };
}

// src/video/compare.ts
var GRID_X2 = 16;
var GRID_Y2 = 9;
function look(rgb, w, h) {
  const gray = new Float32Array(w * h);
  const hist = new Float32Array(64);
  const blocks = new Float32Array(GRID_X2 * GRID_Y2);
  const counts = new Float32Array(GRID_X2 * GRID_Y2);
  for (let i = 0; i < w * h; i++) {
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    gray[i] = luma601(r, g, b);
    const k = ((r >> 6) * 4 + (g >> 6)) * 4 + (b >> 6);
    hist[k] = hist[k] + 1 / (w * h);
    const gx = Math.min(GRID_X2 - 1, Math.floor(i % w * GRID_X2 / w));
    const gy = Math.min(GRID_Y2 - 1, Math.floor(Math.floor(i / w) * GRID_Y2 / h));
    blocks[gy * GRID_X2 + gx] = blocks[gy * GRID_X2 + gx] + gray[i];
    counts[gy * GRID_X2 + gx] = counts[gy * GRID_X2 + gx] + 1;
  }
  for (let k = 0; k < blocks.length; k++) blocks[k] = blocks[k] / Math.max(1, counts[k]);
  const edges = new Uint8Array(w * h);
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const g = gray[y * w + x];
      if (Math.abs(g - gray[y * w + x + 1]) + Math.abs(g - gray[(y + 1) * w + x]) > 24)
        edges[y * w + x] = 1;
    }
  }
  return { blocks, edges, hist };
}
function layoutOf(a, b) {
  return Math.max(0, 1 - meanAbsDiff(a.blocks, b.blocks) / 128);
}
function likeness(a, b) {
  const layout = layoutOf(a, b);
  let both = 0;
  let either = 0;
  for (let k = 0; k < a.edges.length; k++) {
    const x = a.edges[k];
    const y = b.edges[k];
    if (x && y) both++;
    if (x || y) either++;
  }
  const detail2 = either === 0 ? 1 : both / either;
  let bc = 0;
  for (let k = 0; k < a.hist.length; k++) bc += Math.sqrt(a.hist[k] * b.hist[k]);
  const colour = Math.max(0, Math.min(1, bc));
  return {
    layout: round3(layout),
    detail: round3(detail2),
    colour: round3(colour),
    score: round3(0.4 * layout + 0.4 * detail2 + 0.2 * colour)
  };
}
function resize(rgb, w, h, nw, nh) {
  if (w === nw && h === nh) return rgb;
  const out = new Uint8Array(nw * nh * 3);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(h - 1, Math.floor(y * h / nh));
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(w - 1, Math.floor(x * w / nw));
      const from = (sy * w + sx) * 3;
      const to = (y * nw + x) * 3;
      out[to] = rgb[from];
      out[to + 1] = rgb[from + 1];
      out[to + 2] = rgb[from + 2];
    }
  }
  return out;
}
function pairsOf(pairs) {
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
  return { refIdx: sorted.map((p) => p[0]), outIdx: sorted.map((p) => p[1]) };
}
function compareVideos(reference, output, maxLagSec = 3, worstCount = 8) {
  const w = reference.width;
  const h = reference.height;
  const refLooks = reference.data.map((f) => look(f, w, h));
  const outLooks = output.data.map((f) => look(resize(f, output.width, output.height, w, h), w, h));
  const meanAt = (lag2) => {
    let s = 0;
    let n3 = 0;
    for (let i = 0; i < refLooks.length; i++) {
      const j = i + lag2;
      if (j < 0 || j >= outLooks.length) continue;
      s += layoutOf(refLooks[i], outLooks[j]);
      n3++;
    }
    return n3 >= 3 ? s / n3 : -1;
  };
  const maxLag = Math.round(maxLagSec * reference.fps);
  let bestLag = 0;
  const atZero = meanAt(0);
  let best = atZero;
  for (let lag2 = -maxLag; lag2 <= maxLag; lag2++) {
    const m = meanAt(lag2);
    if (m > best) {
      best = m;
      bestLag = lag2;
    }
  }
  const lag = best - atZero >= 0.03 ? bestLag : 0;
  const frames = [];
  const refIdx = [];
  const outIdx = [];
  let layout = 0;
  let detail2 = 0;
  let colour = 0;
  for (let i = 0; i < refLooks.length; i++) {
    const j = i + lag;
    if (j < 0 || j >= outLooks.length) continue;
    const l = likeness(refLooks[i], outLooks[j]);
    frames.push({ t: round3(reference.timeOf(i)), score: l.score });
    refIdx.push(i);
    outIdx.push(j);
    layout += l.layout;
    detail2 += l.detail;
    colour += l.colour;
  }
  const n = Math.max(1, frames.length);
  const r = (x) => Math.round(x * 1e3) / 1e3;
  const order = frames.map((f, k) => ({ f, k })).sort((a, b) => a.f.score - b.f.score).slice(0, worstCount);
  return {
    result: {
      everySec: Math.round(1 / reference.fps * 1e3) / 1e3,
      score: r(frames.reduce((s, f) => s + f.score, 0) / n),
      layout: r(layout / n),
      detail: r(detail2 / n),
      colour: r(colour / n),
      offsetSec: r(lag / reference.fps),
      frames,
      worst: order.map((o) => o.f.t).sort((a, b) => a - b)
    },
    ...pairsOf(order.map((o) => [refIdx[o.k], outIdx[o.k]]))
  };
}
function droppedFrames(reference, output, lagFrames = 0) {
  const err = (i) => {
    const r = reference.data[i];
    const o = output.data[i + lagFrames];
    return r && o && r.length === o.length ? meanAbsDiff(r, o) : Number.NaN;
  };
  const out = [];
  for (let i = 1; i < reference.count - 1; i++) {
    const here = err(i);
    const near = Math.max(err(i - 1), err(i + 1));
    if (here > 1.8 * near + 3) out.push(round3(reference.timeOf(i)));
  }
  return out;
}

// src/video/corrections.ts
import { readFile } from "node:fs/promises";
var NEAR_SEC = 0.2;
async function readCorrections(file) {
  let text;
  try {
    text = await readFile(file, "utf8");
  } catch {
    return [];
  }
  const list = JSON.parse(text);
  if (!Array.isArray(list)) throw new Error(`${file} must hold a list of corrections: [{ "at": 1.3, "kind": "cut" }]`);
  for (const c of list)
    if (typeof c?.at !== "number" || typeof c.kind !== "string")
      throw new Error(`${file}: every correction needs "at" (seconds) and "kind"`);
  return list;
}
function applyCorrections(boundaries, corrections) {
  const out = [...boundaries];
  for (const c of corrections) {
    const at2 = out.findIndex((b) => Math.abs(b.startSec - c.at) <= NEAR_SEC);
    const old = out[at2];
    if (c.kind === "none") {
      if (old) out.splice(at2, 1);
      continue;
    }
    const where = old ?? {
      startFrame: 0,
      endFrame: 0,
      startSec: round3(c.at),
      endSec: round3(c.at),
      durationSec: 0,
      strength: 0
    };
    const fixed = {
      kind: c.kind,
      startFrame: where.startFrame,
      endFrame: where.endFrame,
      startSec: where.startSec,
      endSec: where.endSec,
      durationSec: c.kind === "cut" ? 0 : where.durationSec,
      strength: where.strength,
      ...c.direction ? { direction: c.direction } : {},
      ...c.via ? { via: c.via } : {},
      ...c.mode ? { mode: c.mode } : {},
      corrected: true,
      note: c.note ?? "set by the user"
    };
    if (old) out[at2] = fixed;
    else out.push(fixed);
  }
  return out.sort((a, b) => a.startSec - b.startSec);
}

// src/video/cover-svg.ts
var coverPath = (index) => `transitions/${index + 1}.svg`;
var n2 = (v) => String(Math.round(v * 100) / 100);
var n4 = (v) => String(Math.round(v * 1e4) / 1e4);
function coverSvg(shape, o) {
  const left = Math.round((o.inset?.left ?? 0) * o.width);
  const top = Math.round((o.inset?.top ?? 0) * o.height);
  const w = o.width - left - Math.round((o.inset?.right ?? 0) * o.width);
  const h = o.height - top - Math.round((o.inset?.bottom ?? 0) * o.height);
  const r = shape.angle * Math.PI / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const half = (Math.abs(w * cos) + Math.abs(h * sin)) / 2;
  const across = (Math.abs(w * sin) + Math.abs(h * cos)) / 2 + 40;
  const steps = [...shape.steps, { lo: -1.2, hi: 1.2 }];
  const total = steps.length;
  const dur = total / o.fps;
  const at2 = (i) => n4(i / o.fps);
  const point = (u, v) => [w / 2 + u * cos - v * sin, h / 2 + u * sin + v * cos];
  const body = shape.edge === "stairs" && shape.block ? stairs(shape, steps, { w, h, cos, sin, half, at: at2, fill: shape.color }) : band(shape, steps, { w, h, half, across, point, dur, fill: shape.color });
  const inner = left || top ? `<g transform="translate(${left} ${top})">${body}</g>` : body;
  return svgRoot(o.width, o.height, "undrawable", inner);
}
function stairs(shape, steps, c) {
  const { cols, rows } = shape.block;
  const bw = c.w / cols;
  const bh = c.h / rows;
  let out = "";
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const p = ((i + 0.5) * bw - c.w / 2) * c.cos + ((j + 0.5) * bh - c.h / 2) * c.sin;
      const pos = p / c.half;
      const k = steps.findIndex((s) => pos >= s.lo && pos <= s.hi);
      out += `<rect x="${n2(i * bw)}" y="${n2(j * bh)}" width="${n2(bw + 1)}" height="${n2(bh + 1)}" fill="${c.fill}" visibility="hidden"><set attributeName="visibility" to="visible" begin="${c.at(Math.max(0, k))}s"/></rect>`;
    }
  }
  return out;
}
function band(shape, steps, c) {
  const teeth = 12;
  const amp = shape.edge === "jagged" ? Math.min(shape.jag, 0.08) * Math.min(c.w, c.h) : 0;
  const side = (u, frame, flip, jag = amp) => {
    const pts = [];
    for (let k = 0; k <= teeth; k++) {
      const v = -c.across + 2 * c.across * k / teeth;
      const jitter = jag * ((k + frame + flip) % 2 ? -1 : 1) * (0.6 + 0.4 * ((k * 7 + frame * 13) % 5 / 4));
      pts.push(c.point(u * c.half + jitter, v));
    }
    return pts;
  };
  const d = steps.map((s, i) => {
    const last = i === steps.length - 1;
    const near = side(s.hi, last ? 0 : i, 0);
    const far2 = (shape.form === "sweep" ? side(-1.6, 0, 1, 0) : side(s.lo, last ? 0 : i, 1)).reverse();
    const ring = [...near, ...far2];
    return `M${ring.map((p) => `${n2(p[0])} ${n2(p[1])}`).join("L")}Z`;
  });
  const keyTimes = d.map((_, i) => n4(i / d.length));
  return `<path d="${d[0]}" fill="${c.fill}"><animate attributeName="d" values="${d.join(";")}" keyTimes="${keyTimes.join(";")}" calcMode="discrete" dur="${n4(c.dur)}s" fill="freeze"/></path>`;
}

// src/video/cue.ts
var far = (p, i, bg) => colourGap(p.subarray(i, i + 3), bg);
function shapeOf(p, w, h, bg) {
  let n = 0;
  let x0 = w;
  let x1 = -1;
  let y0 = h;
  let y1 = -1;
  let strength = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = far(p, (y * w + x) * 3, bg);
      if (d < INK_GAP) continue;
      n++;
      strength += d;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return { cover: n / (w * h), x0, x1, y0, y1, strength: n ? strength / n : 0 };
}
function modeColour(pixels) {
  const flat = new Uint8Array(pixels.length * 3);
  for (const [i, p] of pixels.entries()) flat.set(p, i * 3);
  return pixels.length ? dominantColour(flat) : "#000000";
}
function readEnd(shapes, from, dir, w, h) {
  const run = [];
  for (let k = 0, i = from; k < 7 && i >= 0 && i < shapes.length; k++, i += dir) run.push(shapes[i]);
  while (run.length && run[0].cover === 0) run.shift();
  const full = run[run.length - 1];
  if (run.length < 3 || full.cover === 0) return { change: "cut" };
  const reach = run.findIndex((s) => s.cover >= 0.85 * full.cover);
  if (run[0].strength < 0.7 * full.strength && reach <= 2) return { change: "fade" };
  const cx = (s) => (s.x0 + s.x1) / 2 / w;
  const cy = (s) => (s.y0 + s.y1) / 2 / h;
  const first = run[0];
  const dx = cx(full) - cx(first);
  const dy = cy(full) - cy(first);
  const last = run[reach];
  const width = (s) => (s.x1 - s.x0 + 1) / w;
  const height = (s) => (s.y1 - s.y0 + 1) / h;
  const grew = { w: width(last) / Math.max(1e-6, width(first)), h: height(last) / Math.max(1e-6, height(first)) };
  const fx = dir === 1 ? dx : -dx;
  const fy = dir === 1 ? dy : -dy;
  const opposite = { left: "right", right: "left", up: "down", down: "up" };
  if (Math.max(Math.abs(dx), Math.abs(dy)) >= 0.08 && grew.w < 1.25 && grew.h < 1.25) {
    const travel2 = Math.abs(fx) >= Math.abs(fy) ? fx > 0 ? "right" : "left" : fy > 0 ? "down" : "up";
    return { change: "slide", way: dir === 1 ? opposite[travel2] : travel2 };
  }
  if (grew.w >= 1.4 !== grew.h >= 1.4 && Math.max(grew.w, grew.h) >= 1.4) {
    const along2 = grew.w >= 1.4 ? Math.abs(last.x0 - first.x0) <= Math.abs(last.x1 - first.x1) ? "right" : "left" : Math.abs(last.y0 - first.y0) <= Math.abs(last.y1 - first.y1) ? "down" : "up";
    return { change: "reveal", way: opposite[along2] };
  }
  if (grew.w >= 1.3 && grew.h >= 1.3 && Math.abs(dx) < 0.04 && Math.abs(dy) < 0.04) return { change: "pop" };
  return { change: "cut" };
}
function readCue(frames, pixelsPerBoxHeight = 1) {
  const { width: w, height: h, count } = frames;
  if (count < 4) return null;
  const per = evenSample(frames.data, 9).map((p2) => dominantColour(p2));
  const tally = /* @__PURE__ */ new Map();
  for (const c of per) tally.set(c, (tally.get(c) ?? 0) + 1);
  const boxColour = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "#000000";
  const bg = hexToRgb(boxColour);
  const shapes = frames.data.map((p2) => shapeOf(p2, w, h, bg));
  const peak = Math.max(...shapes.map((s2) => s2.cover));
  if (peak < 5e-3) return null;
  const on = shapes.map((s2) => s2.cover >= Math.max(4e-3, 0.2 * peak));
  const first = on.indexOf(true);
  const last = on.lastIndexOf(true);
  if (first < 0) return null;
  const middle = shapes.slice(first, last + 1);
  const entry = readEnd(shapes, Math.max(0, first - 1), 1, w, h);
  const leave = readEnd(shapes, Math.min(count - 1, last + 1), -1, w, h);
  const sorted = middle.map((s2) => s2.cover).sort((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length * 0.75)] ?? 0;
  let dip = null;
  const lo = first + Math.floor((last - first) * 0.25);
  const hi = first + Math.ceil((last - first) * 0.75);
  for (let i = lo; i <= hi; i++)
    if (shapes[i].cover < 0.7 * typical && on[i]) dip = round3(frames.timeOf(i));
  const mid = shapes.indexOf(shapes.slice(first, last + 1).reduce((best, s2) => s2.cover > best.cover ? s2 : best));
  const p = frames.data[mid];
  const s = shapes[mid];
  const inkPixels = [];
  const edgePixels = [];
  const isInk = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (far(p, i * 3, bg) >= INK_GAP) isInk[i] = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!isInk[i]) continue;
      const px = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
      inkPixels.push(px);
      const outer = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ].some(([dx, dy]) => {
        const nx = x + dx;
        const ny = y + dy;
        return nx < 0 || ny < 0 || nx >= w || ny >= h || isInk[ny * w + nx] === 0;
      });
      if (outer) edgePixels.push(px);
    }
  }
  const fill = modeColour(inkPixels);
  const edge = edgePixels.length ? modeColour(edgePixels) : fill;
  const ring = edge !== fill ? edge : null;
  const heightShare = (s.y1 - s.y0 + 1) / h;
  return {
    t0: round3(frames.timeOf(first)),
    t1: round3(frames.timeOf(last)),
    enter: entry.change,
    exit: leave.change,
    ...entry.way ? { enterFrom: entry.way } : {},
    ...leave.way ? { exitTo: leave.way } : {},
    dipAt: dip,
    style: {
      fill,
      stroke: ring,
      box: boxColour,
      inkHeightPx: round1((s.y1 - s.y0 + 1) * pixelsPerBoxHeight),
      inkHeight: round3(heightShare)
    }
  };
}

// src/video/follow.ts
function colourMask(rgb, colour, tolerance) {
  const n = rgb.length / 3;
  const mask = new Uint8Array(n);
  const t2 = tolerance * tolerance;
  for (let i = 0; i < n; i++) {
    const dr = rgb[i * 3] - colour[0];
    const dg = rgb[i * 3 + 1] - colour[1];
    const db = rgb[i * 3 + 2] - colour[2];
    if (dr * dr + dg * dg + db * db <= t2) mask[i] = 1;
  }
  return mask;
}
function followColour(frames, colour, tolerance, scale) {
  const { width: w, height: h } = frames;
  return frames.data.map((rgb, f) => {
    const mask = colourMask(rgb, colour, tolerance);
    let n = 0;
    let sx = 0;
    let sy = 0;
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!mask[y * w + x]) continue;
        n++;
        sx += x;
        sy += y;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (n < 4) return null;
    const cx = sx / n;
    const cy = sy / n;
    let mxx = 0;
    let myy = 0;
    let mxy = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!mask[y * w + x]) continue;
        mxx += (x - cx) ** 2;
        myy += (y - cy) ** 2;
        mxy += (x - cx) * (y - cy);
      }
    }
    const round = Math.abs(mxx - myy) < 0.05 * (mxx + myy) && Math.abs(mxy) < 0.05 * (mxx + myy);
    let angle = 0.5 * Math.atan2(2 * mxy, mxx - myy) * 180 / Math.PI;
    if (angle < 0) angle += 180;
    angle = round1(angle) % 180;
    return {
      t: round1(frames.timeOf(f) * 1e3) / 1e3,
      area: Math.round(n / (w * h) * 1e4) / 1e4,
      cx: round1((cx + 0.5) * scale),
      cy: round1((cy + 0.5) * scale),
      x: round1(x0 * scale),
      y: round1(y0 * scale),
      width: round1((x1 - x0 + 1) * scale),
      height: round1((y1 - y0 + 1) * scale),
      angle: round ? null : round1(angle)
    };
  });
}
function speedOf(spots) {
  const seen = spots.filter((s) => s !== null);
  if (seen.length < 2) return null;
  const first = seen[0];
  const last = seen[seen.length - 1];
  let maxStep = 0;
  for (let i = 1; i < seen.length; i++)
    maxStep = Math.max(
      maxStep,
      Math.hypot(seen[i].cx - seen[i - 1].cx, seen[i].cy - seen[i - 1].cy)
    );
  const dt = last.t - first.t;
  return {
    avgPxPerSec: dt > 0 ? round1(Math.hypot(last.cx - first.cx, last.cy - first.cy) / dt) : 0,
    maxStepPx: round1(maxStep)
  };
}
function traceOutlines(mask, w, h, minArea = 12) {
  const seen = new Uint8Array(w * h);
  const out = [];
  const at2 = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : mask[y * w + x];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x] || seen[y * w + x] || at2(x - 1, y)) continue;
      const stack = [y * w + x];
      let area = 0;
      seen[y * w + x] = 1;
      while (stack.length) {
        const k = stack.pop();
        area++;
        const kx = k % w;
        const ky = Math.floor(k / w);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1]
        ]) {
          const nx = kx + dx;
          const ny = ky + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx] && !seen[ny * w + nx]) {
            seen[ny * w + nx] = 1;
            stack.push(ny * w + nx);
          }
        }
      }
      if (area < minArea) continue;
      const ring = [
        [-1, 0],
        [-1, -1],
        [0, -1],
        [1, -1],
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1]
      ];
      const indexOf = (dx, dy) => ring.findIndex(([rx, ry]) => rx === dx && ry === dy);
      const pts = [[x, y]];
      let px = x;
      let py = y;
      let back = 0;
      let guard = 0;
      do {
        let moved = false;
        for (let k = 1; k <= 8; k++) {
          const idx = (back + k) % 8;
          const nx = px + ring[idx][0];
          const ny = py + ring[idx][1];
          if (!at2(nx, ny)) continue;
          const prev = ring[(idx + 7) % 8];
          back = indexOf(px + prev[0] - nx, py + prev[1] - ny);
          px = nx;
          py = ny;
          moved = true;
          break;
        }
        if (!moved) break;
        pts.push([px, py]);
      } while ((px !== x || py !== y) && ++guard < w * h * 4);
      out.push({ pts, area });
    }
  }
  return out.sort((a, b) => b.area - a.area).map((o) => o.pts);
}
function simplify(pts, eps) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let worst = 0;
    let at2 = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      const d = Math.abs((by - ay) * px - (bx - ax) * py + bx * ay - by * ax) / len;
      if (d > worst) {
        worst = d;
        at2 = i;
      }
    }
    if (at2 >= 0 && worst > eps) {
      keep[at2] = 1;
      stack.push([a, at2], [at2, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
function simplifyClosed(pts, eps) {
  const ring = pts.length > 1 && pts[0]?.[0] === pts[pts.length - 1]?.[0] && pts[0]?.[1] === pts[pts.length - 1]?.[1] ? pts.slice(0, -1) : pts;
  if (ring.length < 4) return ring;
  let far2 = 1;
  let best = -1;
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (d > best) {
      best = d;
      far2 = i;
    }
  }
  const a = simplify(ring.slice(0, far2 + 1), eps);
  const b = simplify([...ring.slice(far2), ring[0]], eps);
  return [...a, ...b.slice(1, -1)];
}
function outlinePath(polys, scale) {
  return polys.map(
    (p) => `M${p.map(([x, y]) => `${Math.round((x + 0.5) * scale * 10) / 10} ${Math.round((y + 0.5) * scale * 10) / 10}`).join("L")}Z`
  ).join("");
}

// src/video/frames.ts
import { spawn as spawn2 } from "node:child_process";
var known = /* @__PURE__ */ new Map();
function describe(file, io) {
  let found = known.get(file);
  if (!found) {
    found = Promise.all([probe(file, io), probeColorSpace(file, io)]).then(([specs, space]) => ({
      specs,
      tagged: space !== null
    }));
    known.set(file, found);
    found.catch(() => known.delete(file));
  }
  return found;
}
async function readFrames(file, io, opts) {
  const ffmpeg = await findTool("ffmpeg", io);
  if (!ffmpeg)
    throw new ToolMissingError(`ffmpeg not found on PATH. Install it with: ${platformInfo(io).ffmpegInstallHint}`);
  const { specs, tagged } = await describe(file, io);
  if (!specs?.width || !specs.height) throw new UsageError(`cannot read the video stream of ${file}`);
  const shape = opts.crop ?? { x: 0, y: 0, width: specs.width, height: specs.height };
  const width = Math.max(2, Math.round(opts.width));
  const height = Math.max(2, Math.round(width * shape.height / shape.width));
  const fps = opts.fps ?? specs.fps;
  const start = opts.start ?? 0;
  const untaggedHd = Math.max(specs.width, specs.height) >= 1e3 && !tagged;
  const filters = [`scale=${width}:${height}:flags=area${untaggedHd ? ":in_color_matrix=bt709" : ""}`];
  if (opts.crop) filters.unshift(`crop=${shape.width}:${shape.height}:${shape.x}:${shape.y}`);
  if (opts.fps !== void 0) filters.unshift(`fps=${opts.fps}`);
  const args = ["-v", "error", ...start > 0 ? ["-ss", String(start)] : [], "-i", file];
  if (opts.duration !== void 0) args.push("-t", String(opts.duration));
  args.push("-an", "-vf", filters.join(","), "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1");
  const size = width * height * 3;
  const data = [];
  await new Promise((resolve, reject) => {
    const child = spawn2(ffmpeg, args, { stdio: ["ignore", "pipe", "pipe"] });
    let pending = Buffer.alloc(0);
    let err = "";
    child.stderr.on("data", (c) => {
      err += c.toString("utf8");
    });
    child.stdout.on("data", (c) => {
      pending = pending.length ? Buffer.concat([pending, c]) : c;
      while (pending.length >= size) {
        data.push(Uint8Array.from(pending.subarray(0, size)));
        pending = pending.subarray(size);
      }
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new UsageError(`ffmpeg failed: ${err.trim().split(/\r?\n/).slice(-3).join(" | ")}`));
    });
  });
  return { width, height, fps, count: data.length, startSec: start, data, timeOf: (i) => start + i / fps };
}

// src/video/grade.ts
var NEUTRAL = 40;
var LIT = 20;
var TAIL = 0.2;
var BINS3 = 1024;
function gradeOf(pictures) {
  const count = new Uint32Array(BINS3);
  const neutralCount = new Uint32Array(BINS3);
  const neutralTint = new Float64Array(BINS3);
  let total = 0;
  let sum = 0;
  let sumSq = 0;
  let satSum = 0;
  let lit = 0;
  let neutral = 0;
  for (const rgb of pictures) {
    for (let i = 0; i < rgb.length; i += 3) {
      const r = rgb[i];
      const g = rgb[i + 1];
      const b = rgb[i + 2];
      const l = luma601(r, g, b);
      const bin = Math.min(BINS3 - 1, Math.floor(l * 4));
      count[bin] = count[bin] + 1;
      total++;
      sum += l;
      sumSq += l * l;
      const hi = Math.max(r, g, b);
      const lo = Math.min(r, g, b);
      if (l >= LIT) {
        satSum += (hi - lo) / Math.max(1, hi);
        lit++;
      }
      if (hi - lo <= NEUTRAL) {
        neutralCount[bin] = neutralCount[bin] + 1;
        neutralTint[bin] = neutralTint[bin] + (r - b);
        neutral++;
      }
    }
  }
  const quantile = (q) => {
    let seen = 0;
    for (let k = 0; k < BINS3; k++) {
      seen += count[k];
      if (seen >= q * total) return k / 4;
    }
    return (BINS3 - 1) / 4;
  };
  const tint = (darkest) => {
    const want = Math.ceil(neutral * TAIL);
    let taken = 0;
    let sumTint = 0;
    for (let n = 0; n < BINS3 && taken < want; n++) {
      const k = darkest ? n : BINS3 - 1 - n;
      const c = neutralCount[k];
      if (!c) continue;
      const use = Math.min(c, want - taken);
      sumTint += neutralTint[k] / c * use;
      taken += use;
    }
    return taken ? sumTint / taken : 0;
  };
  const mean2 = total ? sum / total : 0;
  return {
    saturation: round1((lit ? satSum / lit : 0) * 100),
    contrast: round1(total ? Math.sqrt(Math.max(0, sumSq / total - mean2 * mean2)) : 0),
    black: round1(total ? quantile(0.02) : 0),
    white: round1(total ? quantile(0.98) : 0),
    shadowTint: round1(tint(true)),
    highlightTint: round1(tint(false))
  };
}
function gradeAdvice(reference, output) {
  const out = [];
  const d = (k) => round1(output[k] - reference[k]);
  const note = (text, v, limit) => {
    if (Math.abs(v) >= limit) out.push(text.replace("{v}", String(Math.abs(v))));
  };
  note(
    d("saturation") > 0 ? "colours are {v} points too saturated" : "colours are {v} points too flat",
    d("saturation"),
    5
  );
  note(d("contrast") > 0 ? "contrast is {v} too high" : "contrast is {v} too low", d("contrast"), 6);
  note(d("black") > 0 ? "blacks are {v} too lifted" : "blacks are {v} too crushed", d("black"), 8);
  note(d("white") > 0 ? "whites are {v} too bright" : "whites are {v} too dull", d("white"), 8);
  note(d("shadowTint") > 0 ? "shadows are {v} too warm" : "shadows are {v} too cool", d("shadowTint"), 6);
  note(d("highlightTint") > 0 ? "highlights are {v} too warm" : "highlights are {v} too cool", d("highlightTint"), 6);
  return out;
}

// src/video/grid.ts
function components(mask, gw, gh, diagonal) {
  const seen = new Uint8Array(mask.length);
  const out = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue;
    const stack = [s];
    seen[s] = 1;
    const cells = [];
    while (stack.length) {
      const k = stack.pop();
      cells.push(k);
      const x = k % gw;
      const y = Math.floor(k / gw);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!diagonal && dx !== 0 && dy !== 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const nk = ny * gw + nx;
          if (mask[nk] && !seen[nk]) {
            seen[nk] = 1;
            stack.push(nk);
          }
        }
      }
    }
    out.push(cells);
  }
  return out;
}
function boxOf(group, gw, cell, w, h) {
  const xs = group.map((c) => c % gw);
  const ys = group.map((c) => Math.floor(c / gw));
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  return [
    round3(x0 * cell / w),
    round3(y0 * cell / h),
    round3((Math.max(...xs) - x0 + 1) * cell / w),
    round3((Math.max(...ys) - y0 + 1) * cell / h)
  ];
}

// src/video/layout.ts
var MAX_SAMPLES = 60;
var BAR_TIME = 2;
var BAR_FLAT = 6;
var BAR_DARK = 28;
var BAR_LIGHT = 228;
var BAR_EDGE = 20;
var MIN_BAR = 0.025;
var MAX_BAR = 0.3;
var CELL = 6;
var FROZEN_TIME = 1.5;
var FROZEN_DETAIL = 14;
var MOVING_TIME = 6;
var MOVING_SHARE = 0.3;
var MAX_FROZEN = 6;
function grey(rgb) {
  const g = new Float32Array(rgb.length / 3);
  for (let i = 0; i < g.length; i++)
    g[i] = luma601(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  return g;
}
function isBar(greys, w, h, line, byRow) {
  const len = byRow ? w : h;
  const at2 = (g, k) => byRow ? g[line * w + k] : g[k * w + line];
  let lumaSum = 0;
  let flat = 0;
  let drift = 0;
  const means = greys.map((g) => {
    const v = [];
    for (let k = 0; k < len; k++) v.push(at2(g, k));
    return v;
  });
  for (const v of means) {
    lumaSum += v.reduce((s, x) => s + x, 0) / len;
    flat = Math.max(flat, std(v));
  }
  const light = lumaSum / means.length;
  for (let k = 0; k < len; k++) {
    const series = means.map((v) => v[k]);
    const m = series.reduce((s, x) => s + x, 0) / series.length;
    drift = Math.max(drift, series.reduce((s, x) => s + Math.abs(x - m), 0) / series.length);
  }
  return flat <= BAR_FLAT && drift <= BAR_TIME && (light <= BAR_DARK || light >= BAR_LIGHT);
}
function findBorder(greys, w, h) {
  const lineMean = (g, line, byRow) => {
    let s = 0;
    const len = byRow ? w : h;
    for (let k = 0; k < len; k++) s += byRow ? g[line * w + k] : g[k * w + line];
    return s / len;
  };
  const run = (from, to, step, byRow, max) => {
    let n = 0;
    let line = from;
    for (; line !== to && n < max; line += step) {
      if (!isBar(greys, w, h, line, byRow)) break;
      n++;
    }
    if (n === 0 || n >= max || line === to) return 0;
    const contrast = Math.max(
      ...greys.map((g) => Math.abs(lineMean(g, line, byRow) - lineMean(g, line - step, byRow)))
    );
    return contrast >= BAR_EDGE ? n : 0;
  };
  const top = run(0, h, 1, true, Math.floor(h * MAX_BAR));
  const bottom = run(h - 1, -1, -1, true, Math.floor(h * MAX_BAR));
  const left = run(0, w, 1, false, Math.floor(w * MAX_BAR));
  const right = run(w - 1, -1, -1, false, Math.floor(w * MAX_BAR));
  const paired = (a, b2) => a > 0 && b2 > 0 && a / b2 >= 0.5 && a / b2 <= 2 ? [a, b2] : [0, 0];
  const [t, b] = paired(top, bottom);
  const [l, r] = paired(left, right);
  const border = {
    top: t / h >= MIN_BAR ? round3(t / h) : 0,
    bottom: b / h >= MIN_BAR ? round3(b / h) : 0,
    left: l / w >= MIN_BAR ? round3(l / w) : 0,
    right: r / w >= MIN_BAR ? round3(r / w) : 0
  };
  return border.top || border.bottom || border.left || border.right ? border : null;
}
function findFrozen(greys, w, h, border) {
  const gw = Math.floor(w / CELL);
  const gh = Math.floor(h / CELL);
  const moving = new Float32Array(gw * gh);
  const detail2 = new Float32Array(gw * gh);
  const frozenCell = new Uint8Array(gw * gh);
  let movingCells = 0;
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      const k = cy * gw + cx;
      let dev = 0;
      let count = 0;
      const mean2 = new Float32Array(CELL * CELL);
      for (const g of greys) {
        for (let y = 0; y < CELL; y++)
          for (let x = 0; x < CELL; x++)
            mean2[y * CELL + x] = mean2[y * CELL + x] + g[(cy * CELL + y) * w + cx * CELL + x] / greys.length;
      }
      for (const g of greys) {
        for (let y = 0; y < CELL; y++) {
          for (let x = 0; x < CELL; x++) {
            dev += Math.abs(g[(cy * CELL + y) * w + cx * CELL + x] - mean2[y * CELL + x]);
            count++;
          }
        }
      }
      moving[k] = dev / count;
      detail2[k] = std(mean2);
      if (moving[k] > MOVING_TIME) movingCells++;
    }
  }
  if (movingCells / (gw * gh) < MOVING_SHARE) return [];
  const bx0 = (border?.left ?? 0) * w;
  const bx1 = (1 - (border?.right ?? 0)) * w;
  const by0 = (border?.top ?? 0) * h;
  const by1 = (1 - (border?.bottom ?? 0)) * h;
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      const k = cy * gw + cx;
      const x = cx * CELL;
      const y = cy * CELL;
      if (x < bx0 || x + CELL > bx1 || y < by0 || y + CELL > by1) continue;
      if (moving[k] <= FROZEN_TIME && detail2[k] >= FROZEN_DETAIL) frozenCell[k] = 1;
    }
  }
  return components(frozenCell, gw, gh, true).filter((g) => g.length >= 3).sort((a, b) => b.length - a.length).slice(0, MAX_FROZEN).map((g) => ({ box: boxOf(g, gw, CELL, w, h) }));
}
function pictureLayout(frames) {
  if (frames.count < 8) return { border: null, frozen: [] };
  const rgbs = evenSample(frames.data, MAX_SAMPLES);
  const greys = rgbs.map(grey);
  const border = findBorder(greys, frames.width, frames.height);
  return { border, frozen: findFrozen(greys, frames.width, frames.height, border) };
}
function cropFrames(frames, border) {
  const x0 = Math.round(border.left * frames.width);
  const x1 = frames.width - Math.round(border.right * frames.width);
  const y0 = Math.round(border.top * frames.height);
  const y1 = frames.height - Math.round(border.bottom * frames.height);
  const w = x1 - x0;
  const h = y1 - y0;
  const data = frames.data.map((rgb) => {
    const out = new Uint8Array(w * h * 3);
    for (let y = 0; y < h; y++)
      out.set(rgb.subarray(((y0 + y) * frames.width + x0) * 3, ((y0 + y) * frames.width + x1) * 3), y * w * 3);
    return out;
  });
  return { ...frames, width: w, height: h, data };
}

// src/video/range.ts
function changedFrames(frames, threshold = 3, max = 24) {
  if (frames.count === 0) return [];
  const kept = [{ i: 0, change: Number.POSITIVE_INFINITY }];
  for (let i = 1; i < frames.count; i++) {
    const last = kept[kept.length - 1];
    const d = meanAbsDiff(frames.data[last.i], frames.data[i]);
    if (d > threshold) kept.push({ i, change: d });
  }
  const end = frames.count - 1;
  if (kept[kept.length - 1].i !== end) kept.push({ i: end, change: Number.POSITIVE_INFINITY });
  while (kept.length > max) {
    let worst = 1;
    for (let k = 1; k < kept.length - 1; k++)
      if (kept[k].change < kept[worst].change) worst = k;
    kept.splice(worst, 1);
  }
  return kept.map((k) => k.i);
}
function evenFrames(frames, every) {
  const out = [];
  const step = Math.max(1, Math.round(every * frames.fps));
  for (let i = 0; i < frames.count; i += step) out.push(i);
  if (frames.count && out[out.length - 1] !== frames.count - 1) out.push(frames.count - 1);
  return out;
}

// src/video/camera.ts
var WIDTH = 60;
var BORDER = 0.1;
function shrink(rgb, w, h) {
  const f = Math.max(1, Math.round(w / WIDTH));
  const sw = Math.floor(w / f);
  const sh = Math.floor(h / f);
  const g = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let s = 0;
      for (let j = 0; j < f; j++)
        for (let i = 0; i < f; i++) {
          const k = ((y * f + j) * w + x * f + i) * 3;
          s += luma601(rgb[k], rgb[k + 1], rgb[k + 2]);
        }
      g[y * sw + x] = s / (f * f);
    }
  }
  return { w: sw, h: sh, g };
}
var sampleAt = (p, x, y) => {
  const cx = Math.min(p.w - 1.001, Math.max(0, x));
  const cy = Math.min(p.h - 1.001, Math.max(0, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;
  const at2 = (xx, yy) => p.g[yy * p.w + xx];
  return at2(x0, y0) * (1 - fx) * (1 - fy) + at2(x0 + 1, y0) * fx * (1 - fy) + at2(x0, y0 + 1) * (1 - fx) * fy + at2(x0 + 1, y0 + 1) * fx * fy;
};
function error(a, b, s, dx, dy) {
  const x0 = Math.floor(a.w * BORDER);
  const x1 = Math.ceil(a.w * (1 - BORDER));
  const y0 = Math.floor(a.h * BORDER);
  const y1 = Math.ceil(a.h * (1 - BORDER));
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const px = a.w / 2 + (x - a.w / 2) / s - dx;
      const py = a.h / 2 + (y - a.h / 2) / s - dy;
      sum += Math.abs(b.g[y * b.w + x] - sampleAt(a, px, py));
      n++;
    }
  }
  return sum / n;
}
function estimate(a, b) {
  const base = error(a, b, 1, 0, 0);
  if (base < 1.2) return { s: 1, dx: 0, dy: 0, gain: 0, still: true };
  let s = 1;
  let dx = 0;
  let dy = 0;
  let best = base;
  for (const step of [2, 1, 0.5, 0.25]) {
    let moved = true;
    for (let round = 0; moved && round < 6; round++) {
      moved = false;
      for (const [ddx, ddy, ds] of [
        [step, 0, 0],
        [-step, 0, 0],
        [0, step, 0],
        [0, -step, 0],
        [0, 0, step * 0.01],
        [0, 0, -step * 0.01]
      ]) {
        const e = error(a, b, s + ds, dx + ddx, dy + ddy);
        if (e < best - 1e-6) {
          best = e;
          s += ds;
          dx += ddx;
          dy += ddy;
          moved = true;
        }
      }
    }
  }
  return { s, dx, dy, gain: 1 - best / base, still: false };
}
var MIN_GAIN = 0.3;
function cameraMove(frames) {
  if (frames.count < 6) return null;
  const gap = Math.max(1, Math.round(frames.fps * 0.2));
  const shrunk = /* @__PURE__ */ new Map();
  const small = (i) => {
    let p = shrunk.get(i);
    if (!p) {
      p = shrink(frames.data[i], frames.width, frames.height);
      shrunk.set(i, p);
    }
    return p;
  };
  const w = small(0).w;
  const h = small(0).h;
  const steps = [];
  for (let i = 0; i + gap < frames.count; i += gap) steps.push(estimate(small(i), small(i + gap)));
  const moving = steps.filter((s) => !s.still);
  if (!moving.length) return null;
  const explained = moving.filter((s) => s.gain >= MIN_GAIN);
  const fit = explained.length / moving.length;
  if (fit < 0.6) return null;
  let scale = 1;
  let x = 0;
  let y = 0;
  const path2 = [{ t: frames.timeOf(0), scale: 1, x: 0, y: 0 }];
  steps.forEach((s, k) => {
    if (!s.still && s.gain >= MIN_GAIN) {
      scale *= s.s;
      x += s.dx / w;
      y += s.dy / h;
    }
    path2.push({ t: frames.timeOf(Math.min(frames.count - 1, (k + 1) * gap)), scale, x, y });
  });
  const lnScale = Math.log(scale);
  const dxs = explained.map((s) => s.dx / w);
  const dys = explained.map((s) => s.dy / h);
  const rough = (v) => {
    const resid = v.map(
      (q, i) => q - v[Math.max(0, i - 1)] / 2 - v[Math.min(v.length - 1, i + 1)] / 2
    );
    const flips = resid.slice(1).filter((q, i) => Math.sign(q) !== Math.sign(resid[i])).length;
    return { rms: resid.length > 2 ? std(resid) : 0, flips: resid.length > 2 ? flips / (resid.length - 1) : 0 };
  };
  const rx = rough(dxs);
  const ry = rough(dys);
  const shake = Math.max(rx.flips >= 0.4 ? rx.rms : 0, ry.flips >= 0.4 ? ry.rms : 0);
  const zoomed2 = Math.abs(lnScale) >= 0.05;
  const panned = Math.max(Math.abs(x), Math.abs(y)) >= 0.04;
  if (!zoomed2 && !panned && shake < 6e-3) return null;
  const count = Math.min(8, path2.length);
  const points = Array.from(
    { length: count },
    (_, k) => path2[Math.round(k * (path2.length - 1) / Math.max(1, count - 1))]
  ).map((p) => ({
    t: round3(p.t),
    scale: round3(p.scale),
    x: round3(p.x),
    y: round3(p.y)
  }));
  const kind = zoomed2 && panned ? "zoom_pan" : zoomed2 ? lnScale > 0 ? "zoom_in" : "zoom_out" : panned ? "pan" : "shake";
  const moves = panned ? Math.abs(x) >= Math.abs(y) ? x > 0 ? "right" : "left" : y > 0 ? "down" : "up" : void 0;
  return {
    kind,
    ...moves ? { moves } : {},
    scale: round3(scale),
    dx: round3(x),
    dy: round3(y),
    shake: round3(shake),
    fit: round3(fit),
    points
  };
}

// src/video/groups.ts
var MIN_RUN = 3;
var REGULAR = 0.3;
var ALIKE = 2;
function sequencesOf(events) {
  const out = [];
  for (const kind of ["appear", "disappear", "change"]) {
    const list = events.filter((e) => e.kind === kind).sort((a, b) => a.t0 - b.t0);
    let i = 0;
    while (i + MIN_RUN <= list.length) {
      let j = i + 1;
      while (j < list.length) {
        const a = list[j].area / list[i].area;
        if (a > ALIKE || a < 1 / ALIKE) break;
        const gaps = list.slice(i, j + 1).map((e, k, arr) => k ? e.t0 - arr[k - 1].t0 : 0).slice(1);
        if (gaps.length >= 2 && (gaps.some((g) => g <= 0) || std(gaps) / mean(gaps) > REGULAR)) break;
        j++;
      }
      const run = list.slice(i, j);
      if (run.length >= MIN_RUN) {
        const gaps = run.slice(1).map((e, k) => e.t0 - run[k].t0);
        out.push({
          n: run.length,
          kind,
          firstAt: run[0].t0,
          interval: round3(mean(gaps)),
          each: round3(mean(run.map((e) => e.t1 - e.t0)))
        });
        i = j;
      } else i++;
    }
  }
  return out.sort((a, b) => a.firstAt - b.firstAt);
}
var CELL2 = 6;
var STILL = 1.5;
var OFF_BACKGROUND = 45;
var MAX_STATIC = 8;
function staticElements(frames) {
  if (frames.count < 4) return [];
  const { width: w, height: h } = frames;
  const gw = Math.floor(w / CELL2);
  const gh = Math.floor(h / CELL2);
  const back = hexToRgb(dominantColour(frames.data[Math.floor(frames.count / 2)]));
  const first = frames.data[0];
  const still = new Uint8Array(gw * gh);
  const colourOf = [];
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      const sum = [0, 0, 0];
      for (let y = 0; y < CELL2; y++) {
        for (let x = 0; x < CELL2; x++) {
          const i = ((cy * CELL2 + y) * w + cx * CELL2 + x) * 3;
          for (let c = 0; c < 3; c++) sum[c] = sum[c] + first[i + c] / (CELL2 * CELL2);
        }
      }
      colourOf.push(sum);
      if (colourGap(sum, back) < OFF_BACKGROUND) continue;
      let moves = false;
      for (let y = 0; y < CELL2 && !moves; y++) {
        for (let x = 0; x < CELL2 && !moves; x++) {
          const i = ((cy * CELL2 + y) * w + cx * CELL2 + x) * 3;
          for (const f of frames.data) {
            if (Math.max(
              Math.abs(f[i] - first[i]),
              Math.abs(f[i + 1] - first[i + 1]),
              Math.abs(f[i + 2] - first[i + 2])
            ) > STILL) {
              moves = true;
              break;
            }
          }
        }
      }
      if (!moves) still[cy * gw + cx] = 1;
    }
  }
  return components(still, gw, gh, false).filter((g) => g.length >= 2 && g.length <= 0.35 * gw * gh).sort((a, b) => b.length - a.length).slice(0, MAX_STATIC).map((g) => {
    const far2 = (c) => colourGap(colourOf[c], back);
    const mid = colourOf[g.reduce((best, c) => far2(c) > far2(best) ? c : best, g[0])];
    return { box: boxOf(g, gw, CELL2, w, h), colour: toHex(mid.map(Math.round)) };
  });
}

// src/video/tone.ts
var CELL3 = 8;
var MIN_RANGE = 3;
var MAX_RANGE = 45;
var MAX_STEP = 14;
var TURN_SHARE = 0.25;
var MIN_TURN = 1.5;
var MAX_TONES = 8;
function cellSeries(frames, gw, gh) {
  const { width: w, count: n } = frames;
  const out = [];
  for (let c = 0; c < gw * gh; c++) out.push(new Float32Array(n));
  for (let t = 0; t < n; t++) {
    const rgb = frames.data[t];
    for (let cy = 0; cy < gh; cy++) {
      for (let cx = 0; cx < gw; cx++) {
        let s = 0;
        for (let y = 0; y < CELL3; y++) {
          for (let x = 0; x < CELL3; x++) {
            const i = ((cy * CELL3 + y) * w + cx * CELL3 + x) * 3;
            s += luma601(rgb[i], rgb[i + 1], rgb[i + 2]);
          }
        }
        out[cy * gw + cx][t] = s / (CELL3 * CELL3);
      }
    }
  }
  return out;
}
function reversals(s, turn) {
  let dir = 0;
  let extreme = s[0];
  let count = 0;
  for (let i = 1; i < s.length; i++) {
    const v = s[i];
    if (dir >= 0 && v > extreme) {
      extreme = v;
      if (dir === 0 && v - s[0] > turn) dir = 1;
    } else if (dir <= 0 && v < extreme) {
      extreme = v;
      if (dir === 0 && s[0] - v > turn) dir = -1;
    } else if (dir === 1 && extreme - v > turn) {
      count++;
      dir = -1;
      extreme = v;
    } else if (dir === -1 && v - extreme > turn) {
      count++;
      dir = 1;
      extreme = v;
    }
  }
  return count;
}
function toneEvents(frames) {
  const { width: w, height: h, count: n } = frames;
  if (n < 6) return [];
  const gw = Math.floor(w / CELL3);
  const gh = Math.floor(h / CELL3);
  if (gw < 2 || gh < 2) return [];
  const series = cellSeries(frames, gw, gh);
  const kinds = [];
  const range2 = [];
  for (const s of series) {
    let lo = Number.POSITIVE_INFINITY;
    let hi = Number.NEGATIVE_INFINITY;
    let step = 0;
    for (let i = 0; i < s.length; i++) {
      const v = s[i];
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
      if (i > 0) step = Math.max(step, Math.abs(v - s[i - 1]));
    }
    const r = hi - lo;
    range2.push(r);
    if (r < MIN_RANGE || r > MAX_RANGE || step > MAX_STEP) {
      kinds.push(null);
      continue;
    }
    const turns = reversals(s, Math.max(MIN_TURN, TURN_SHARE * r));
    const net = s[s.length - 1] - s[0];
    if (turns >= 3) kinds.push("flicker");
    else if (Math.abs(net) >= 0.6 * r) kinds.push(net > 0 ? "brighten" : "darken");
    else kinds.push(null);
  }
  const out = [];
  for (const kind of ["brighten", "darken", "flicker"]) {
    const mask = new Uint8Array(gw * gh);
    kinds.forEach((k, c) => {
      if (k === kind) mask[c] = 1;
    });
    for (const group of components(mask, gw, gh, false)) {
      if (group.length < 2) continue;
      const starts = [];
      const ends = [];
      for (const c of group) {
        const s = series[c];
        const r = range2[c];
        let a = 0;
        while (a < n - 1 && Math.abs(s[a] - s[0]) < 0.1 * r) a++;
        let b = n - 1;
        while (b > 0 && Math.abs(s[b] - s[n - 1]) < 0.1 * r) b--;
        starts.push(Math.max(0, a - 1));
        ends.push(Math.min(n - 1, Math.max(a, b + 1)));
      }
      const f0 = median(starts);
      const f1 = Math.max(f0 + 1, median(ends));
      const curve = [];
      const points = Math.min(8, f1 - f0 + 1);
      for (let k = 0; k < points; k++) {
        const f = f0 + Math.round((f1 - f0) * k / Math.max(1, points - 1));
        let sum = 0;
        for (const c of group) sum += series[c][f];
        curve.push(round1(sum / group.length));
      }
      const meanRange = group.reduce((s, c) => s + range2[c], 0) / group.length;
      out.push({
        t0: round3(frames.timeOf(f0)),
        t1: round3(frames.timeOf(f1)),
        box: boxOf(group, gw, CELL3, w, h),
        kind,
        from: curve[0],
        to: curve[curve.length - 1],
        curve,
        rank: group.length * meanRange
      });
    }
  }
  return out.sort((a, b) => b.rank - a.rank).slice(0, MAX_TONES).sort((a, b) => a.t0 - b.t0).map(({ rank: _rank, ...e }) => e);
}

// src/video/events.ts
var CELL4 = 4;
var DIFF3 = 12;
var ACTIVE = 0.12;
var CONT = 0.7;
var MIN_AREA = 2e-3;
var MAX_EVENTS = 20;
var hex = (r, g, b) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
function easingOf(profile) {
  const total = profile.reduce((s, v2) => s + v2, 0);
  if (profile.length < 4 || total <= 0) return "instant";
  let acc = 0;
  const half = Math.floor((profile.length - 1) / 2);
  for (let i = 0; i <= half; i++) acc += profile[i];
  const shareInFirstHalf = acc / total;
  if (shareInFirstHalf > 0.68) return "ease_out";
  if (shareInFirstHalf < 0.32) return "ease_in";
  const mean2 = total / profile.length;
  let v = 0;
  for (const p of profile) v += (p - mean2) ** 2;
  const cv = Math.sqrt(v / profile.length) / (mean2 + 1e-6);
  return cv < 0.45 ? "linear" : "ease_in_out";
}
var corr = (a, b) => a.length < 6 ? 0 : correlation(a, b);
function stdOfBox(rgb, w, x0, y0, x1, y1) {
  let n = 0;
  let m = 0;
  let q = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const g = luma601(
        rgb[(y * w + x) * 3],
        rgb[(y * w + x) * 3 + 1],
        rgb[(y * w + x) * 3 + 2]
      );
      n++;
      m += g;
      q += g * g;
    }
  }
  return n ? Math.sqrt(Math.max(0, q / n - (m / n) ** 2)) : 0;
}
function keyFramesOf(activity, fps, startSec, max = 12) {
  const n = activity.length + 1;
  const peak = Math.max(0, ...activity);
  const cand = /* @__PURE__ */ new Map([[0, 1e9]]);
  cand.set(n - 1, 1e9);
  if (peak > 0) {
    const thr = Math.max(4e-3, 0.1 * peak);
    let i = 0;
    while (i < activity.length) {
      if (activity[i] <= thr) {
        i++;
        continue;
      }
      let j = i;
      while (j < activity.length && activity[j] > thr) j++;
      let top = 0;
      for (let k = i; k < j; k++) top = Math.max(top, activity[k]);
      cand.set(Math.max(0, i - 1), Math.max(cand.get(Math.max(0, i - 1)) ?? 0, top));
      cand.set(Math.min(n - 1, j), Math.max(cand.get(Math.min(n - 1, j)) ?? 0, top));
      for (let k = i + 1; k < j - 1; k++) {
        const lo = Math.max(i, k - 3);
        const hi = Math.min(j - 1, k + 3);
        let local = Number.POSITIVE_INFINITY;
        let left = 0;
        let right = 0;
        for (let q = lo; q <= hi; q++) {
          local = Math.min(local, activity[q]);
          if (q < k) left = Math.max(left, activity[q]);
          if (q > k) right = Math.max(right, activity[q]);
        }
        if (activity[k] === local && activity[k] < 0.6 * Math.min(left, right))
          cand.set(k, Math.max(cand.get(k) ?? 0, 0.5 * top));
      }
      const step = Math.max(2, Math.round(0.5 * fps));
      for (let k = i + step; k < j - Math.floor(step / 2); k += step) if (!cand.has(k)) cand.set(k, 0.3 * top);
      i = j;
    }
  }
  const out = [...cand.keys()].sort((a, b) => a - b);
  while (out.length > max) {
    let worst = 1;
    for (let k = 1; k < out.length - 1; k++)
      if ((cand.get(out[k]) ?? 0) < (cand.get(out[worst]) ?? 0)) worst = k;
    if (worst >= out.length - 1) break;
    out.splice(worst, 1);
  }
  return out.map((f) => round3(startSec + f / fps));
}
function motionEvents(frames) {
  const { width: w, height: h, count: n } = frames;
  const fps = frames.fps;
  const empty = {
    fps,
    events: [],
    layer: null,
    keyFrames: n ? [frames.timeOf(0)].map(round3) : [],
    tones: [],
    sequences: [],
    statics: [],
    camera: null
  };
  if (n < 3) return empty;
  const gw = Math.floor(w / CELL4);
  const gh = Math.floor(h / CELL4);
  const cells = gw * gh;
  const act = new Uint8Array((n - 1) * cells);
  const activity = [];
  for (let t = 0; t < n - 1; t++) {
    const a = frames.data[t];
    const b = frames.data[t + 1];
    let on = 0;
    for (let cy = 0; cy < gh; cy++) {
      for (let cx = 0; cx < gw; cx++) {
        let c = 0;
        for (let y = 0; y < CELL4; y++) {
          for (let x = 0; x < CELL4; x++) {
            const i = ((cy * CELL4 + y) * w + cx * CELL4 + x) * 3;
            const d = Math.max(
              Math.abs(a[i] - b[i]),
              Math.abs(a[i + 1] - b[i + 1]),
              Math.abs(a[i + 2] - b[i + 2])
            );
            if (d > DIFF3) c++;
          }
        }
        if (c / (CELL4 * CELL4) > ACTIVE) {
          act[t * cells + cy * gw + cx] = 1;
          on++;
        }
      }
    }
    activity.push(on / cells);
  }
  const keyFrames = keyFramesOf(activity, fps, frames.timeOf(0));
  const count = new Int32Array(cells);
  const onset = new Int32Array(cells).fill(-1);
  const last = new Int32Array(cells).fill(-1);
  for (let t = 0; t < n - 1; t++) {
    for (let k = 0; k < cells; k++) {
      if (!act[t * cells + k]) continue;
      count[k] = count[k] + 1;
      if (onset[k] < 0) onset[k] = t;
      last[k] = t;
    }
  }
  const cont = new Uint8Array(cells);
  const trans = new Uint8Array(cells);
  let contN = 0;
  let cx0 = gw;
  let cy0 = gh;
  let cx1 = -1;
  let cy1 = -1;
  for (let k = 0; k < cells; k++) {
    if (count[k] > CONT * (n - 1)) {
      cont[k] = 1;
      contN++;
      const x = k % gw;
      const y = Math.floor(k / gw);
      cx0 = Math.min(cx0, x);
      cx1 = Math.max(cx1, x);
      cy0 = Math.min(cy0, y);
      cy1 = Math.max(cy1, y);
    } else if (count[k] > 0) trans[k] = 1;
  }
  const layer = contN / cells > 0.01 ? {
    share: round3(contN / cells),
    box: [round3(cx0 / gw), round3(cy0 / gh), round3((cx1 + 1 - cx0) / gw), round3((cy1 + 1 - cy0) / gh)]
  } : null;
  const gap = Math.max(2, Math.round(0.24 * fps));
  const events = [];
  for (const comp of components(trans, gw, gh, true)) {
    const sorted = [...new Set(comp.map((k) => onset[k]))].sort((p, q) => p - q);
    const cuts = [sorted[0]];
    for (let i = 1; i < sorted.length; i++)
      if (sorted[i] - sorted[i - 1] > gap) cuts.push(sorted[i]);
    cuts.forEach((c0, ci) => {
      const c1 = cuts[ci + 1] ?? Number.POSITIVE_INFINITY;
      const group = comp.filter((k) => onset[k] >= c0 && onset[k] < c1);
      if (group.length / cells < MIN_AREA) return;
      const xs = group.map((k) => k % gw);
      const ys = group.map((k) => Math.floor(k / gw));
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const y0 = Math.min(...ys);
      const y1 = Math.max(...ys);
      const ons = group.map((k) => onset[k]);
      const ends = group.map((k) => last[k]).sort((p, q) => p - q);
      const t0 = Math.min(...ons);
      const t1 = ends[Math.floor(0.9 * (ends.length - 1))];
      const profile = [];
      for (let t = t0; t <= t1; t++) {
        let s = 0;
        for (const k of group) s += act[t * cells + k];
        profile.push(s);
      }
      const before = frames.data[Math.max(0, t0)];
      const after = frames.data[Math.min(n - 1, t1 + 2)];
      const sb = stdOfBox(before, w, x0 * CELL4, y0 * CELL4, (x1 + 1) * CELL4, (y1 + 1) * CELL4);
      const sa = stdOfBox(after, w, x0 * CELL4, y0 * CELL4, (x1 + 1) * CELL4, (y1 + 1) * CELL4);
      let kind = "change";
      if (sb < 0.5 * sa && sa > 6) kind = "appear";
      else if (sa < 0.5 * sb && sb > 6) kind = "disappear";
      const src = kind === "disappear" ? before : after;
      const other = kind === "disappear" ? after : before;
      const px = [];
      for (const k of group) {
        const bx = k % gw * CELL4;
        const by = Math.floor(k / gw) * CELL4;
        for (let y = 0; y < CELL4; y++) {
          for (let x = 0; x < CELL4; x++) {
            const i = ((by + y) * w + bx + x) * 3;
            const d = Math.max(
              Math.abs(src[i] - other[i]),
              Math.abs(src[i + 1] - other[i + 1]),
              Math.abs(src[i + 2] - other[i + 2])
            );
            if (d > DIFF3) px.push([src[i], src[i + 1], src[i + 2]]);
          }
        }
      }
      const med = (c) => {
        const v = px.map((p) => p[c]).sort((p, q) => p - q);
        return v[Math.floor(v.length / 2)];
      };
      const ev = {
        t0: round3(frames.timeOf(t0 + 1)),
        t1: round3(frames.timeOf(Math.max(t1 + 1, t0 + 2))),
        box: [round3(x0 / gw), round3(y0 / gh), round3((x1 + 1 - x0) / gw), round3((y1 + 1 - y0) / gh)],
        area: round3(group.length / cells),
        kind,
        easing: easingOf(profile),
        ...px.length ? { colour: hex(med(0), med(1), med(2)) } : {},
        rank: group.length / cells * (t1 - t0 + 1)
      };
      const perFrame = profile.length ? profile.reduce((s, v) => s + v, 0) / profile.length / group.length : 1;
      if (perFrame < 0.35 && group.length >= 12) {
        const cxr = corr(ons.map(Number), xs);
        const cyr = corr(ons.map(Number), ys);
        if (Math.max(Math.abs(cxr), Math.abs(cyr)) > 0.6) {
          const dir = Math.abs(cxr) >= Math.abs(cyr) ? cxr > 0 ? "right" : "left" : cyr > 0 ? "down" : "up";
          if (kind === "change") ev.slide = dir;
          else ev.sweep = dir;
        }
      }
      if (!ev.sweep && !ev.slide && t1 - t0 >= 2) {
        const mid = Math.max(t0 + 1, Math.floor((t0 + t1) / 2));
        const centre = (a, b) => {
          let sx = 0;
          let sy = 0;
          let s = 0;
          for (let t = a; t <= b; t++) {
            for (const k of group) {
              if (act[t * cells + k]) {
                sx += k % gw;
                sy += Math.floor(k / gw);
                s++;
              }
            }
          }
          return s ? [sx / s / gw, sy / s / gh] : null;
        };
        const p = centre(t0, mid - 1);
        const q = centre(mid, t1);
        if (p && q) {
          const dx = q[0] - p[0];
          const dy = q[1] - p[1];
          if (Math.max(Math.abs(dx), Math.abs(dy)) > 0.02)
            ev.slide = Math.abs(dy) > Math.abs(dx) ? dy > 0 ? "down" : "up" : dx > 0 ? "right" : "left";
        }
      }
      events.push(ev);
    });
  }
  const span = n / fps;
  const kept = events.filter(
    (e) => e.slide !== void 0 || e.sweep !== void 0 || !(e.kind === "change" && (e.box[2] * e.box[3] > 0.5 || e.area < 0.01 || e.t1 - e.t0 > 0.8 * span))
  );
  const top = [...kept].sort((a, b) => b.rank - a.rank).slice(0, MAX_EVENTS);
  const clean = top.sort((a, b) => a.t0 - b.t0 || a.box[1] - b.box[1]).map(({ rank: _rank, ...e }) => e);
  return {
    fps,
    events: clean,
    layer,
    keyFrames,
    tones: toneEvents(frames),
    sequences: sequencesOf(kept),
    statics: staticElements(frames),
    camera: cameraMove(frames)
  };
}

// src/video/vn-map.ts
var ENTRY_SIDE = { left: "right", right: "left", up: "bottom", down: "top" };
var TRAVEL_SIDE = { left: "left", right: "right", up: "top", down: "bottom" };
var NATIVE_CHANGE = "a colour block or shape with keyframes";
var OVERLAY = `build the change from VN items over the cut: ${NATIVE_CHANGE} (add_overlay color or add_sticker, then set_keyframes); an SVG cover only when the shape of the edge matters`;
var AI_CUSTOM = ["ai:custom"];
function vnAdvice(b, index = 0) {
  const side = b.direction ? TRAVEL_SIDE[b.direction] : void 0;
  switch (b.kind) {
    case "cut":
      return { support: "none" };
    case "fade":
      return { support: "supported", tool: "set_transition", type: b.via === "white" ? "fade-white" : "fade-black" };
    case "dissolve":
      return { support: "supported", tool: "set_transition", type: "dissolve" };
    case "wipe":
      if (b.direction === "center_out") return { support: "supported", tool: "set_transition", type: "circle-crop" };
      if (b.direction === "edges_in")
        return { support: "supported", tool: "set_transition", type: "circle-crop-reverse" };
      if (side) return { support: "supported", tool: "set_transition", type: `wipe-${side}` };
      return {
        support: "unsupported",
        reason: "a wipe whose shape or direction is not one of VN's presets",
        overlay: OVERLAY,
        ai: AI_CUSTOM,
        // a measured shape comes with a cover SVG (written by `analyze video`)
        ...b.shape ? { file: coverPath(index) } : {},
        ...b.presets?.length ? { candidates: (b.vnMatches ?? b.presets).map((m) => m.type) } : {}
      };
    // VN's own transitions (the `tool_value` of its transition catalog): a burst of white, a zoom with radial blur, a spin, a whip, a glitch, a blur
    case "flash":
      return { support: "supported", tool: "set_transition", type: "fade-white" };
    case "zoom":
      return {
        support: "supported",
        tool: "set_transition",
        type: b.direction === "zoom_out" ? "zoom-blur-reverse" : "zoom-blur"
      };
    case "spin": {
      const left = (b.turn ?? 0) < 0;
      if (Math.abs(b.turn ?? 0) >= 90)
        return { support: "supported", tool: "set_transition", type: left ? "rotate-blur-reverse" : "rotate-blur" };
      return { support: "supported", tool: "set_transition", type: b.grows ? "rotate-zoom-reverse" : "rotate-zoom" };
    }
    case "whip":
      return b.from ? { support: "supported", tool: "set_transition", type: `shake-${b.from}` } : { support: "unsupported", reason: "a whip whose direction was not read", overlay: OVERLAY, ai: AI_CUSTOM };
    case "glitch":
      return { support: "supported", tool: "set_transition", type: "glitch" };
    case "blur":
      return { support: "supported", tool: "set_transition", type: "blur" };
    case "mask":
      return {
        support: "candidates",
        tool: "set_transition",
        types: (b.vnMatches ?? []).map((m) => m.type),
        reason: "matched against the descriptions of VN's masks, not read from the frames: preview each candidate against the reference",
        overlay: OVERLAY,
        ai: AI_CUSTOM
      };
    case "slide":
      if (side && b.mode === "push") return { support: "supported", tool: "set_transition", type: `push-${side}` };
      if (side && b.mode === "cover") return { support: "supported", tool: "set_transition", type: `slide-${side}` };
      return {
        support: "unsupported",
        reason: "the old picture slides away from the new one, which VN has no preset for",
        ...side ? { nearest: `push-${side}` } : {},
        overlay: OVERLAY,
        ai: AI_CUSTOM
      };
    default:
      return {
        support: "unsupported",
        reason: "the change was not read with confidence: look at the frames first",
        overlay: OVERLAY,
        ai: AI_CUSTOM
      };
  }
}

// src/video/vn-effects.ts
var BIG_AREA = 0.2;
function eventAdvice(e) {
  const slot = e.kind === "disappear" ? "out" : "in";
  if (e.kind === "change") {
    return e.slide ? { tool: "set_keyframes", note: `x or y keyframes, travelling ${e.slide}; easing ${e.easing}` } : {
      tool: "set_keyframes",
      note: `keyframes for opacity, scale or rotation (follow the colour with analyze range --follow to read them); easing ${e.easing}`
    };
  }
  if (e.sweep) {
    const side = ENTRY_SIDE[e.sweep];
    return {
      tool: "set_animation",
      slot,
      id: `gradient-mask-from-${side}`,
      note: `a wipe from the ${side} edge; reveal-from-${side} keeps a hard edge; for text expanding-lines`
    };
  }
  if (e.slide)
    return {
      tool: "set_animation",
      slot,
      id: `slide-from-${ENTRY_SIDE[e.slide]}`,
      // a big part of the picture that "travels" is often a shape growing in from an edge or a front sweeping over it, which a
      // slide preset moves as a whole and so cannot draw: look at the frames, and build it from a block with scale keyframes
      note: `moves ${e.slide} while fading`,
      ...(e.area ?? 0) >= BIG_AREA ? {
        check: "a large part of the picture: a shape growing from an edge or a front sweeping over it is a block with scale keyframes or a mask, not a slide"
      } : {}
    };
  if (e.scale) return { tool: "set_animation", slot, id: "scale-up", note: "grows while fading" };
  if (e.easing === "instant")
    return {
      tool: "none",
      note: e.kind === "appear" ? "it simply starts: place the clip at the time" : "it simply ends: end the clip at the time"
    };
  return { tool: "set_animation", slot, id: "fade", note: "opacity only" };
}
function adviceCell(a) {
  if (a.tool === "none") return "-";
  if (a.tool === "set_keyframes") return "set_keyframes";
  return `set_animation ${a.slot} ${a.id}${a.check ? ` (check: ${a.check})` : ""}`;
}

// src/video/sections.ts
var MIN_SECTION_SEC = 0.3;
function sectionSpans(boundaries, startSec, endSec) {
  const out = [];
  let from = startSec;
  for (const b of boundaries) {
    if (b.startSec - from >= MIN_SECTION_SEC) out.push({ startSec: from, endSec: b.startSec });
    from = Math.max(from, b.kind === "cut" ? b.startSec : b.endSec);
  }
  if (endSec - from >= MIN_SECTION_SEC) out.push({ startSec: from, endSec });
  return out;
}
function sliceFrames(frames, fromSec, toSec) {
  const a = Math.max(0, Math.ceil((fromSec - frames.startSec) * frames.fps - 1e-6));
  const b = Math.min(frames.count, Math.ceil((toSec - frames.startSec) * frames.fps - 1e-6));
  const data = frames.data.slice(a, Math.max(a, b));
  return { ...frames, count: data.length, data, startSec: frames.timeOf(a), timeOf: (i) => frames.timeOf(a + i) };
}
function analyseSections(frames, boundaries, startSec, endSec) {
  return sectionSpans(boundaries, startSec, endSec).map((span, i) => ({
    index: i + 1,
    startSec: round3(span.startSec),
    endSec: round3(span.endSec),
    ...motionEvents(sliceFrames(frames, span.startSec, span.endSec))
  }));
}
var pct2 = (n) => Math.round(n * 100);
var CAMERA_WORDS = {
  zoom_in: "zoom in",
  zoom_out: "zoom out",
  zoom_pan: "zoom and pan",
  pan: "pan",
  shake: "shake"
};
function sectionMarkdown(s) {
  const lines = [`# Section ${s.index}: ${s.startSec} to ${s.endSec} s`, ""];
  if (s.layer)
    lines.push(
      `Keeps changing all through (a drifting or particle layer): ${pct2(s.layer.share)}% of the picture, box ${s.layer.box.map(pct2).join(",")} %.`
    );
  lines.push(
    `Key frames (s): ${s.keyFrames.join(", ")}.`,
    "",
    `${s.events.length} events (at most 20 are kept, the biggest and longest first). Boxes are x, y, width, height in % of the picture.`
  );
  if (s.events.length) {
    lines.push(
      "",
      "| from | to | box % | what | easing | how | colour | VN |",
      "|------|----|-------|------|--------|-----|--------|----|"
    );
    for (const e of s.events) {
      const how = e.sweep ? `sweeps ${e.sweep}` : e.slide ? `travels ${e.slide}` : e.scale ? "grows" : "-";
      lines.push(
        `| ${e.t0} | ${e.t1} | ${e.box.map(pct2).join(",")} | ${e.kind} | ${e.easing} | ${how} | ${e.colour ?? "-"} | ${adviceCell(eventAdvice(e))} |`
      );
    }
  }
  if (s.camera) {
    const c = s.camera;
    const what = c.kind === "shake" ? `a shake (jitter ${Math.round(c.shake * 1e3) / 10}% of the width): set_clip_fx shake (search_resources kind fx), or small x and y keyframes` : `${CAMERA_WORDS[c.kind]}${c.moves ? ` (content moves ${c.moves})` : ""}: net scale ${c.scale}, shift ${Math.round(c.dx * 100)}% across and ${Math.round(c.dy * 100)}% down; set_keyframes scale, x and y from the path below (set_clip_zoom zoom-in or zoom-out for a plain slow zoom)`;
    lines.push(
      "",
      `Camera over the whole stretch: ${what}. Explained by one global move in ${Math.round(c.fit * 100)}% of the steps.`,
      "",
      `Path (s: scale, x, y as shares of the frame): ${c.points.map((p) => `${p.t}: ${p.scale} ${p.x} ${p.y}`).join(" | ")}`
    );
  }
  if (s.sequences.length) {
    lines.push(
      "",
      "Staggers (like events one after another at a steady interval): give each item its own start, interval apart.",
      ""
    );
    for (const q of s.sequences)
      lines.push(`- ${q.n} ${q.kind} events from ${q.firstAt} s, every ${q.interval} s, each taking ${q.each} s`);
  }
  if (s.statics.length) {
    lines.push(
      "",
      "Blocks that never move in this stretch (box x,y,w,h in % of the picture, colour): add them once for the whole stretch.",
      ""
    );
    for (const b of s.statics) lines.push(`- ${b.box.map(pct2).join(",")} ${b.colour}`);
  }
  if (s.shapes?.length) {
    lines.push(
      "",
      "Shapes in the picture at the middle of the stretch (box x,y,w,h in % of the picture, colour; `cut` is the sides it runs off: a half shape on an edge is a shape centred outside the picture):",
      ""
    );
    for (const b of s.shapes)
      lines.push(
        `- ${b.shape} ${b.box.map(pct2).join(",")} ${b.colour}${b.cut.length ? ` (runs off ${b.cut.join(", ")})` : ""}`
      );
  }
  if (s.thinLines?.length) {
    lines.push(
      "",
      "Thin dark lines (positions in % across or down the picture; a rule between columns or a grid):",
      ""
    );
    for (const l of s.thinLines) lines.push(`- ${l.direction}, ${l.widthPx} px wide, at ${l.at.map(pct2).join(", ")}`);
  }
  if (s.tones.length) {
    lines.push(
      "",
      "Changes of tone (no edge moves: a fade, a glow or a flicker); brightness 0-255, read frame by frame:",
      "",
      "| from | to | box % | what | brightness | VN |",
      "|------|----|-------|------|------------|----|"
    );
    for (const e of s.tones) {
      const vn = e.kind === "flicker" ? "set_keyframes opacity, up and down" : "set_keyframes opacity, a smooth ramp (or set_animation in fade)";
      lines.push(`| ${e.t0} | ${e.t1} | ${e.box.map(pct2).join(",")} | ${e.kind} | ${e.curve.join(" ")} | ${vn} |`);
    }
  }
  return `${lines.join("\n")}
`;
}

// src/video/report.ts
var estimateTokens = (text) => Math.ceil(text.length / 4);
var MAX_ROWS = 60;
var label = (b) => {
  const how = [b.kind, b.mode, b.via, b.direction].filter(Boolean).join(" ");
  const read = b.fit !== void 0 && b.fit < 0.6 ? `${how} (fit ${b.fit})` : how;
  return b.note ? `${read} (${b.note})` : read;
};
var vnCell = (a) => {
  if (a.support === "none") return "-";
  if (a.support === "supported") return `set_transition ${a.type}`;
  if (a.support === "candidates")
    return `set_transition ${a.types[0]}${a.types.length > 1 ? ` (or ${a.types.slice(1).join(", ")})` : ""}: a candidate from the guide descriptions, preview it; or ${a.ai.join("/")} (credits)`;
  if (a.file)
    return `no preset${a.candidates?.length ? `; try ${a.candidates.join(", ")}` : ""}; or ${NATIVE_CHANGE}; add_svg ${a.file} at the start time when the edge shape matters; or ${a.ai.join("/")} (credits)`;
  return `no preset${a.nearest ? `; nearest ${a.nearest}` : ""}; ${NATIVE_CHANGE}, or ${a.ai.join("/")} (credits)`;
};
var alikeCell = (b) => {
  const named = b.vn.support === "supported" ? b.vn.type : null;
  const alike = (b.vnMatches ?? []).map((m) => m.type).filter((t) => t !== named);
  return alike.length ? `; looks like VN's ${alike.join(", ")}` : "";
};
function withAdvice(boundaries) {
  return boundaries.map((b, i) => ({
    ...b,
    vn: vnAdvice(b, i),
    confidence: !b.corrected && (b.kind === "uncertain" || b.kind === "mask" || b.note || (b.fit ?? 1) < 0.6) ? "low" : "high",
    source: b.corrected ? "user" : b.kind === "mask" ? "inferred" : "measured"
  }));
}
var MAX_LOOKS = 6;
function lookLines(a) {
  const rows = a.boundaries.map((b, i) => ({ b, row: i + 1 })).filter((r) => r.b.confidence === "low").slice(0, MAX_LOOKS);
  if (!rows.length) return [];
  return [
    "",
    "Look at these before you build (the frames did not settle them):",
    ...rows.map(({ b, row }) => {
      const from = Math.max(0, b.startSec - 0.2);
      const to = Math.min(a.durationSec, b.endSec + 0.2);
      return `- row ${row}, ${b.startSec} s, ${label(b)}: \`vn-design analyze range ${a.file} --start ${from.toFixed(2)} --end ${to.toFixed(2)} --every-frame --out <work>\``;
    })
  ];
}
var share = (n) => `${Math.round(n * 1e3) / 10}%`;
function layoutLines(l) {
  if (!l) return [];
  const out = [];
  const border = l.border;
  if (border) {
    const sides = ["top", "bottom", "left", "right"].filter((k) => border[k]);
    out.push(
      `Bars that never change (letterbox): ${sides.map((k) => `${k} ${share(border[k])}`).join(", ")} of the frame. Everything below is measured inside them: boxes of events, blocks and sequences are shares of the picture inside (a share x of the picture inside is left + x * (1 - left - right) of the frame across, and the same down), and analyze range --crop takes pixels of the whole frame. Set the clip's crop or aspect ratio in VN to match.`,
      ""
    );
  }
  if (l.frozen.length)
    out.push(
      `Blocks frozen over changing footage (candidates: a logo, a watermark, a lower third, a caption lane; box x,y,w,h in % of the frame): ${l.frozen.map((f) => f.box.map((v) => Math.round(v * 100)).join(",")).join("; ")}. Add one as an overlay or sticker that lasts the whole video.`,
      ""
    );
  return out;
}
function timingLines(t) {
  if (!t) return [];
  const out = [];
  if (t.sourceFps !== null)
    out.push(
      `The pictures really change ${t.sourceFps} times a second (a regular repeated frame): make the project at ${t.sourceFps} fps, or the motion will run at the wrong speed.`
    );
  if (t.holds.length)
    out.push(
      `Still stretches (nothing changes; a freeze frame when the picture moved before and after): ${t.holds.slice(0, 10).map((h) => `${h.t0}-${h.t1} s`).join(", ")}. Use freeze_frame for a freeze.`
    );
  return out.length ? [...out, ""] : [];
}
function audioLines(au) {
  if (!au) return [];
  const out = [];
  if (au.bpm !== null) out.push(`Sound: about ${au.bpm} beats a minute (confidence ${au.bpmConfidence}).`);
  const c = au.cutsOnBeat;
  if (c)
    out.push(
      `${c.share * 100 >= 100 ? "All" : `${Math.round(c.share * c.n)} of ${c.n}`} cuts and changes fall within 60 ms of a beat (chance would give ${Math.round(c.chance * 100)}%, median offset ${c.medianOffsetMs} ms): ${c.synced ? "the edit follows the beat, so place cuts from the beat grid (detect_beats, set_beats) and not from the measured seconds" : "the cuts and changes do not follow the beat"}.`
    );
  if (au.transients.length)
    out.push(
      `Sound candidates (sudden rises, not proof of a sound effect; t kind rise in dB): ${au.transients.map((t) => `${t.t} ${t.kind} ${t.rise}`).join("; ")}.`
    );
  return out.length ? [...out, ""] : [];
}
function analysisMarkdown(a) {
  const cuts = a.boundaries.filter((b) => b.kind === "cut").length;
  const uncertain = a.boundaries.filter((b) => b.kind === "uncertain").length;
  const rest = a.boundaries.length - cuts - uncertain;
  const lines = [
    `# ${a.file}`,
    "",
    `${a.durationSec} s, ${a.width}x${a.height}, ${a.fps} fps. ${a.boundaries.length} boundaries: ${cuts} cuts, ${rest} transitions, ${uncertain} uncertain.`,
    "Times are seconds in the video. A transition starts at its first changed frame; a cut is the first frame of the new picture.",
    "",
    ...layoutLines(a.layout),
    ...audioLines(a.audio),
    ...timingLines(a.timing),
    "| # | at | length | what | strength | VN |",
    "|---|----|--------|------|----------|----|"
  ];
  a.boundaries.slice(0, MAX_ROWS).forEach((b, i) => {
    lines.push(
      `| ${i + 1} | ${b.startSec} | ${b.durationSec} | ${label(b)} | ${b.strength} | ${vnCell(b.vn)}${alikeCell(b)} |`
    );
  });
  if (a.boundaries.length > MAX_ROWS) lines.push("", `${a.boundaries.length - MAX_ROWS} more in analysis.json.`);
  if (a.innerChanges?.length)
    lines.push(
      "",
      `${a.innerChanges.length} small changes inside the pictures are not listed as boundaries: pieces appearing one after another (see the events of the sections; times in \`innerChanges\` of analysis.json).`
    );
  if (a.sections.length) {
    lines.push(
      "",
      "| section | from | to | events | file | ~tokens |",
      "|---------|------|----|--------|------|---------|"
    );
    a.sections.slice(0, MAX_ROWS).forEach((sec) => {
      lines.push(
        `| ${sec.index} | ${sec.startSec} | ${sec.endSec} | ${sec.events.length}${sec.layer ? " + a moving layer" : ""} | sections/${sec.index}.md | ${estimateTokens(sectionMarkdown(sec))} |`
      );
    });
    if (a.sections.length > MAX_ROWS) lines.push("", `${a.sections.length - MAX_ROWS} more sections in analysis.json.`);
  }
  lines.push(
    ...lookLines(a),
    "",
    "`uncertain` means the frames were not read with confidence: look at them (`analyze range`) before deciding.",
    `\`no preset\` means VN has no matching \`set_transition\`: take the nearest preset, or build the change from VN items (${NATIVE_CHANGE}); a cover SVG only when the shape of the edge matters; VN's AI transition spends credits (quote first).`
  );
  return `${lines.join("\n")}
`;
}

// src/video/retime.ts
function motionCurve(frames) {
  const raw = [0];
  for (let i = 1; i < frames.count; i++)
    raw.push(meanAbsDiff(frames.data[i - 1], frames.data[i]));
  const sm = raw.map(
    (_, i) => raw[Math.max(0, i - 1)] / 4 + raw[i] / 2 + raw[Math.min(raw.length - 1, i + 1)] / 4
  );
  const top = Math.max(...sm, 1e-9);
  return sm.map((v) => v / top);
}
var POINT_EVERY = 0.5;
function retime(reference, clip) {
  const a = motionCurve(reference);
  const b = motionCurve(clip);
  const n = a.length;
  const m = b.length;
  const INF = Number.POSITIVE_INFINITY;
  const cost = Array.from({ length: n }, () => new Float32Array(m).fill(INF));
  const from = Array.from({ length: n }, () => new Int8Array(m));
  cost[0][0] = Math.abs(a[0] - b[0]);
  for (let i = 1; i < n; i++) {
    for (let j2 = 0; j2 < m; j2++) {
      for (let step = 0; step <= 3; step++) {
        const pj = j2 - step;
        if (pj < 0) continue;
        const prev = cost[i - 1][pj];
        if (prev === INF) continue;
        const c = prev + Math.abs(a[i] - b[j2]) + (step === 1 ? 0 : 0.04 * Math.abs(step - 1));
        if (c < cost[i][j2]) {
          cost[i][j2] = c;
          from[i][j2] = step;
        }
      }
    }
  }
  let end = 0;
  const last = cost[n - 1];
  for (let k = 1; k < m; k++) if (last[k] < last[end]) end = k;
  const path2 = new Array(n);
  let j = end;
  for (let i = n - 1; i >= 0; i--) {
    path2[i] = j;
    j -= from[i][j];
  }
  const points = [];
  const stepFrames = Math.max(1, Math.round(POINT_EVERY * reference.fps));
  for (let i = 0; i < n; i += stepFrames) {
    const k = Math.min(n - 1, i + stepFrames);
    const dt = (k - i) / reference.fps;
    points.push({
      t: round3(reference.timeOf(i)),
      source: round3(clip.timeOf(path2[i])),
      speed: dt > 0 ? round3((path2[k] - path2[i]) / clip.fps / dt) : 1
    });
  }
  return { points, cost: round3(last[end] / n) };
}

// src/video/shapes.ts
var MIN_AREA2 = 0.015;
var BACKGROUND = 0.6;
var MATCH = 0.86;
var LEVELS = 24;
function groups(mask, w, h) {
  const seen = new Uint8Array(mask.length);
  const out = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const comp = { cells: [], x0: w, y0: h, x1: 0, y1: 0 };
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      const x = i % w;
      const y = (i - x) / w;
      comp.cells.push(i);
      comp.x0 = Math.min(comp.x0, x);
      comp.x1 = Math.max(comp.x1, x);
      comp.y0 = Math.min(comp.y0, y);
      comp.y1 = Math.max(comp.y1, y);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (mask[j] && !seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    out.push(comp);
  }
  return out;
}
var TEMPLATES = [
  { shape: "rectangle", inside: () => true },
  { shape: "ellipse", inside: (u, v) => (2 * u - 1) ** 2 + (2 * v - 1) ** 2 <= 1 },
  // a half ellipse that sits on an edge of the picture: the other half is outside (a cap)
  { shape: "ellipse", inside: (u, v) => u * u + (2 * v - 1) ** 2 <= 1 },
  { shape: "ellipse", inside: (u, v) => (1 - u) ** 2 + (2 * v - 1) ** 2 <= 1 },
  { shape: "ellipse", inside: (u, v) => (2 * u - 1) ** 2 + v * v <= 1 },
  { shape: "ellipse", inside: (u, v) => (2 * u - 1) ** 2 + (1 - v) ** 2 <= 1 },
  { shape: "diamond", inside: (u, v) => Math.abs(2 * u - 1) + Math.abs(2 * v - 1) <= 1 },
  // a diamond that sits on an edge: half of it is a triangle
  { shape: "triangle", inside: (u, v) => Math.abs(2 * u - 1) <= v },
  { shape: "triangle", inside: (u, v) => Math.abs(2 * u - 1) <= 1 - v },
  { shape: "triangle", inside: (u, v) => Math.abs(2 * v - 1) <= u },
  { shape: "triangle", inside: (u, v) => Math.abs(2 * v - 1) <= 1 - u }
];
function classify(c, w) {
  const bw = c.x1 - c.x0 + 1;
  const bh = c.y1 - c.y0 + 1;
  const set = new Set(c.cells);
  let best = { shape: "irregular", score: 0 };
  for (const t of TEMPLATES) {
    let both = 0;
    let either = 0;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const inTemplate = t.inside((x + 0.5) / bw, (y + 0.5) / bh);
        const inBlock = set.has((c.y0 + y) * w + c.x0 + x);
        if (inTemplate && inBlock) both++;
        if (inTemplate || inBlock) either++;
      }
    }
    const score = either ? both / either : 0;
    if (score > best.score) best = { shape: t.shape, score };
  }
  return best.score >= MATCH ? best : { shape: "irregular", score: best.score };
}
function blockShapes(rgb, w, h) {
  const total = w * h;
  const step = 256 / LEVELS;
  const classOf = new Int32Array(total);
  const count = /* @__PURE__ */ new Map();
  for (let i = 0; i < total; i++) {
    const k = (Math.floor(rgb[i * 3] / step) * LEVELS + Math.floor(rgb[i * 3 + 1] / step)) * LEVELS + Math.floor(rgb[i * 3 + 2] / step);
    classOf[i] = k;
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  const out = [];
  for (const [k, n] of count) {
    if (n < MIN_AREA2 * total || n > BACKGROUND * total) continue;
    const mask = new Uint8Array(total);
    for (let i = 0; i < total; i++) if (classOf[i] === k) mask[i] = 1;
    for (const c of groups(mask, w, h)) {
      if (c.cells.length < MIN_AREA2 * total) continue;
      const { shape } = classify(c, w);
      const mid = c.cells[Math.floor(c.cells.length / 2)];
      const cut = [];
      if (c.y0 === 0) cut.push("top");
      if (c.y1 === h - 1) cut.push("bottom");
      if (c.x0 === 0) cut.push("left");
      if (c.x1 === w - 1) cut.push("right");
      out.push({
        shape,
        box: [round3(c.x0 / w), round3(c.y0 / h), round3((c.x1 - c.x0 + 1) / w), round3((c.y1 - c.y0 + 1) / h)],
        colour: toHex([rgb[mid * 3], rgb[mid * 3 + 1], rgb[mid * 3 + 2]]),
        area: round3(c.cells.length / total),
        cut
      });
    }
  }
  return out.sort((a, b) => b.area - a.area);
}
var LINE_DEPTH = 25;
var LINE_RUN = 0.6;
var MAX_LINE_PX = 4;
function thinLines(gray, w, h) {
  const out = [];
  const scan = (direction) => {
    const along2 = direction === "vertical" ? h : w;
    const across = direction === "vertical" ? w : h;
    const at2 = (a, c) => direction === "vertical" ? gray[a * w + c] : gray[c * w + a];
    const lines = [];
    for (const d of [MAX_LINE_PX + 1]) {
      let run = null;
      for (let c = d; c < across - d; c++) {
        let dark = 0;
        let counted = 0;
        for (let a = 0; a < along2; a++) {
          const here = at2(a, c);
          const sides = Math.min(at2(a, c - d), at2(a, c + d));
          if (Math.abs(at2(a, c - d) - at2(a, c + d)) > 80 && Math.max(at2(a, c - d), at2(a, c + d)) - here < LINE_DEPTH)
            continue;
          counted++;
          if (sides - here >= LINE_DEPTH) dark++;
        }
        const isLine = counted >= 0.5 * along2 && dark >= LINE_RUN * counted;
        if (isLine) {
          if (run) run.to = c;
          else run = { from: c, to: c };
        } else if (run) {
          lines.push(run);
          run = null;
        }
      }
      if (run) lines.push(run);
    }
    const thin = lines.filter((l) => l.to - l.from + 1 <= MAX_LINE_PX);
    if (thin.length)
      out.push({
        direction,
        at: thin.map((l) => round3((l.from + l.to + 1) / 2 / across)),
        widthPx: Math.round(thin.reduce((s, l) => s + (l.to - l.from + 1), 0) / thin.length)
      });
  };
  scan("vertical");
  scan("horizontal");
  return out;
}
function grayOf(rgb) {
  const g = new Float32Array(rgb.length / 3);
  for (let i = 0; i < g.length; i++)
    g[i] = luma601(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  return g;
}

// src/video/font.ts
var GLYPHS = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  s: ["00000", "00000", "01111", "10000", "01110", "00001", "11110"]
};
var GLYPH_W = 5;
var GLYPH_H = 7;
var textWidth = (text, scale) => text.length * (GLYPH_W + 1) * scale;
function drawText(rgb, width, text, x, y, scale, color) {
  const height = rgb.length / 3 / width;
  [...text].forEach((ch, i) => {
    const g = GLYPHS[ch];
    if (!g) return;
    for (let gy = 0; gy < GLYPH_H; gy++) {
      for (let gx = 0; gx < GLYPH_W; gx++) {
        if (g[gy]?.[gx] !== "1") continue;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const px = x + (i * (GLYPH_W + 1) + gx) * scale + dx;
            const py = y + gy * scale + dy;
            if (px < 0 || py < 0 || px >= width || py >= height) continue;
            const k = (py * width + px) * 3;
            rgb[k] = color[0];
            rgb[k + 1] = color[1];
            rgb[k + 2] = color[2];
          }
        }
      }
    }
  });
}

// src/video/png.ts
import { deflateSync } from "node:zlib";
var crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 4294967295;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  Buffer.from(data.buffer, data.byteOffset, data.length).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePng(rgb, width, height) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, rgb.byteOffset + y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array(0))
  ]);
}

// src/video/sheet.ts
var MAX_SHEET_SIDE = 1568;
var LABEL_SCALE = 2;
var LABEL_H = GLYPH_H * LABEL_SCALE + 6;
var timeLabel = (sec) => sec.toFixed(3);
function makeSheet(frames, opts) {
  const cols = Math.max(1, Math.min(opts.columns, opts.indices.length));
  const rows = Math.ceil(opts.indices.length / cols);
  const gap = 4;
  const cellW = frames.width;
  const cellH = frames.height + LABEL_H;
  const width = cols * cellW + (cols + 1) * gap;
  const height = rows * cellH + (rows + 1) * gap;
  const px = new Uint8Array(width * height * 3).fill(24);
  opts.indices.forEach((frame, n) => {
    const x0 = gap + n % cols * (cellW + gap);
    const y0 = gap + Math.floor(n / cols) * (cellH + gap);
    const src = frames.data[frame];
    for (let y = 0; y < frames.height; y++) {
      px.set(src.subarray(y * cellW * 3, (y + 1) * cellW * 3), ((y0 + y) * width + x0) * 3);
    }
    const label2 = timeLabel(frames.timeOf(frame));
    drawText(
      px,
      width,
      label2,
      x0 + Math.max(0, Math.floor((cellW - textWidth(label2, LABEL_SCALE)) / 2)),
      y0 + frames.height + 3,
      LABEL_SCALE,
      [255, 235, 120]
    );
  });
  return { png: encodePng(px, width, height), width, height };
}
function sheetCapacity(cellW, cellH) {
  const gap = 4;
  const columns = Math.max(1, Math.floor((MAX_SHEET_SIDE - gap) / (cellW + gap)));
  const rows = Math.max(1, Math.floor((MAX_SHEET_SIDE - gap) / (cellH + LABEL_H + gap)));
  return { columns, rows };
}
function makePairSheet(left, right, pairs, columns) {
  const w = left.width;
  const joined = pairs.map(({ l, r }) => {
    const out = new Uint8Array((w * 2 + 2) * left.height * 3).fill(60);
    for (let y = 0; y < left.height; y++) {
      out.set(left.data[l].subarray(y * w * 3, (y + 1) * w * 3), y * (w * 2 + 2) * 3);
      out.set(right.data[r].subarray(y * w * 3, (y + 1) * w * 3), (y * (w * 2 + 2) + w + 2) * 3);
    }
    return out;
  });
  const frames = {
    width: w * 2 + 2,
    height: left.height,
    fps: left.fps,
    count: joined.length,
    startSec: 0,
    data: joined,
    timeOf: (i) => left.timeOf(pairs[i].l)
  };
  return makeSheet(frames, { columns, indices: joined.map((_, i) => i) });
}

// src/video/timing.ts
var REPEAT = 12e-4;
var MIN_HOLD = 0.25;
function readTiming(track, timeOf) {
  const repeated = [];
  for (let i2 = 0; i2 < track.count; i2++) repeated.push(i2 > 0 && track.pix[i2] < REPEAT);
  const holds = [];
  let i = 1;
  while (i < track.count) {
    if (!repeated[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < track.count && repeated[j + 1]) j++;
    if ((j - i + 1) / track.fps >= MIN_HOLD) holds.push({ t0: round3(timeOf(i - 1)), t1: round3(timeOf(j)) });
    i = j + 1;
  }
  const singles = [];
  for (let k = 1; k < track.count - 1; k++) if (repeated[k] && !repeated[k - 1] && !repeated[k + 1]) singles.push(k);
  let sourceFps = null;
  if (singles.length >= 4) {
    const gaps = singles.slice(1).map((k, n) => k - singles[n]);
    const spacing = mean(gaps);
    if (std(gaps) / spacing < 0.15 && spacing >= 2 && singles.length / track.count >= 0.08) {
      const raw = track.fps * (1 - 1 / spacing);
      const usual = [12, 15, 20, 24, 25, 30, 48, 50];
      const near = usual.reduce((a, b) => Math.abs(b - raw) < Math.abs(a - raw) ? b : a);
      sourceFps = Math.abs(near - raw) <= 1.2 ? near : Math.round(raw * 10) / 10;
    }
  }
  return { holds, sourceFps };
}

// src/video/commands.ts
var MAX_ANALYSED_FRAMES = 3600;
var MAX_RETIME_SEC = 120;
async function clearFolder(dir, ending) {
  for (const name of await readdir(dir).catch(() => [])) {
    if (name.endsWith(ending)) await rm(path.join(dir, name), { force: true });
  }
}
var SHAPE_WIDTH = 540;
var video = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      out: { type: "string" },
      width: { type: "string" },
      "max-sec": { type: "string" },
      start: { type: "string" },
      end: { type: "string" }
    },
    1
  );
  const file = path.resolve(io.cwd, positionals[0]);
  if (typeof values.out !== "string") throw new UsageError("give --out <folder> for the analysis files");
  const out = path.resolve(io.cwd, values.out);
  const width = numberFlag(values, "width", { positive: true, integer: true }) ?? 96;
  const maxSec = numberFlag(values, "max-sec", { positive: true }) ?? 2.5;
  const start = numberFlag(values, "start") ?? 0;
  const end = numberFlag(values, "end", { positive: true });
  if (end !== void 0 && end <= start) throw new UsageError("--end must be after --start");
  const specs = await probe(file, io);
  if (!specs?.width || !specs.height) {
    await readFrames(file, io, { width, duration: 0.1 });
    throw new UsageError(`cannot read the video stream of ${file}`);
  }
  const length = (end ?? specs.duration_sec) - start;
  if (length * specs.fps > MAX_ANALYSED_FRAMES) {
    throw new UsageError(
      `${Math.round(length)} s at ${specs.fps} fps is too much to hold in memory at once: give --start and --end for a part of at most ${Math.floor(MAX_ANALYSED_FRAMES / specs.fps)} s`
    );
  }
  const span = end !== void 0 ? { duration: end - start } : {};
  const samplesRead = specs.has_audio ? readAudio(file, io, start, end !== void 0 ? end - start : void 0) : null;
  samplesRead?.catch(() => void 0);
  const [small, big] = await Promise.all([
    readFrames(file, io, { width, start, ...span }),
    readFrames(file, io, { width: 180, fps: Math.min(15, specs.fps), start, ...span })
  ]);
  const layout = pictureLayout(small);
  const inside = (f) => layout.border ? cropFrames(f, layout.border) : f;
  const picture = inside(small);
  const track = buildTrack(picture);
  const changes = detectChanges(picture, track, maxSec);
  const corrections = await readCorrections(path.join(out, "corrections.json"));
  const boundaries = withAdvice(applyCorrections(changes.boundaries, corrections));
  const timing = readTiming(track, picture.timeOf);
  const samples2 = samplesRead ? await samplesRead : null;
  const audio = samples2 ? readAudioFeatures(
    samples2,
    // a video made of shapes that appear on the beat has few boundaries: the small changes inside the pictures count too
    [
      ...boundaries.filter((b) => b.kind !== "uncertain").map((b) => b.startSec),
      ...changes.inner.map((c) => c.startSec)
    ],
    start
  ) : null;
  const analysis = {
    file: path.basename(file),
    durationSec: specs.duration_sec,
    fps: specs.fps,
    width: specs.width,
    height: specs.height,
    analysedWidth: small.width,
    layout,
    audio,
    timing,
    boundaries,
    ...changes.inner.length ? { innerChanges: changes.inner } : {},
    sections: analyseSections(inside(big), boundaries, start, end ?? specs.duration_sec)
  };
  for (const sec of analysis.sections) {
    const mid = (sec.startSec + sec.endSec) / 2;
    const one = inside(await readFrames(file, io, { width: SHAPE_WIDTH, start: mid, duration: 1.5 / specs.fps }));
    const rgb = one.data[0];
    if (!rgb) continue;
    const shapes = blockShapes(rgb, one.width, one.height);
    const lines = thinLines(grayOf(rgb), one.width, one.height);
    if (shapes.length) sec.shapes = shapes;
    if (lines.length) sec.thinLines = lines;
  }
  await clearFolder(path.join(out, "transitions"), ".svg");
  await clearFolder(path.join(out, "sections"), ".md");
  for (const b of boundaries) {
    if (b.shape && b.vn.support === "unsupported" && b.vn.file) {
      await writeFileEnsured(
        path.join(out, b.vn.file),
        coverSvg(b.shape, {
          width: specs.width,
          height: specs.height,
          fps: specs.fps,
          ...layout.border ? { inset: layout.border } : {}
        })
      );
    }
  }
  const md = analysisMarkdown(analysis);
  await writeFileEnsured(path.join(out, "analysis.md"), md);
  await writeFileEnsured(path.join(out, "analysis.json"), `${JSON.stringify(analysis, null, 2)}
`);
  for (const sec of analysis.sections) {
    await writeFileEnsured(path.join(out, "sections", `${sec.index}.md`), sectionMarkdown(sec));
  }
  const cuts = boundaries.filter((b) => b.kind === "cut").length;
  const uncertain = boundaries.filter((b) => b.kind === "uncertain").length;
  const text = [
    `${boundaries.length} boundaries in ${analysis.durationSec} s: ${cuts} cuts, ${boundaries.length - cuts - uncertain} transitions, ${uncertain} uncertain`,
    `read first: ${path.join(out, "analysis.md")} (about ${estimateTokens(md)} tokens)`,
    `for programs, not for reading: ${path.join(out, "analysis.json")}`
  ].join("\n");
  return {
    exit: 0,
    result: {
      boundaries: boundaries.length,
      cuts,
      uncertain,
      files: { read: "analysis.md", data: "analysis.json" },
      out
    },
    text
  };
};
registerCommand("analyze video", video);
var MAX_FRAMES = 24;
function colourFlag(flag2, value) {
  const rgb = parseHexColor(String(value));
  if (!rgb) throw new UsageError(`--${flag2} must be a colour like #F84B1F: ${String(value)}`);
  return { rgb, hex: String(value).replace("#", "").toUpperCase() };
}
function cropFlag(value) {
  if (value === void 0) return void 0;
  const parts = String(value).split(",").map((p) => p.trim());
  const n = parts.map(Number);
  if (parts.length !== 4 || n.some((v, i) => parts[i] === "" || !Number.isInteger(v) || v < 0) || n[2] < 2 || n[3] < 2) {
    throw new UsageError(`--crop must look like x,y,width,height (whole numbers): ${String(value)}`);
  }
  return { x: n[0], y: n[1], width: n[2], height: n[3] };
}
var range = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      start: { type: "string" },
      end: { type: "string" },
      out: { type: "string" },
      every: { type: "string" },
      "every-frame": { type: "boolean" },
      crop: { type: "string" },
      cell: { type: "string" },
      "max-frames": { type: "string" },
      follow: { type: "string" },
      trace: { type: "string" },
      curve: { type: "boolean" },
      grade: { type: "boolean" },
      cue: { type: "boolean" },
      tolerance: { type: "string" },
      ranges: { type: "string" },
      transcript: { type: "string" }
    },
    1
  );
  const file = path.resolve(io.cwd, positionals[0]);
  if (typeof values.out !== "string") throw new UsageError("give --out <folder> for the pictures");
  const out = path.resolve(io.cwd, values.out);
  if (values.ranges !== void 0) {
    const stretches = String(values.ranges).split(",").map((r) => r.split("-").map((v) => Number(v.trim())));
    if (stretches.some(
      (r) => r.length !== 2 || r.some((v) => !Number.isFinite(v) || v < 0) || r[1] <= r[0]
    ))
      throw new UsageError(
        `--ranges must look like 0.5-1.2,3-4.5 (start-end in seconds, end after start): ${String(values.ranges)}`
      );
    const rest = withoutFlags(args, ["ranges", "start", "end", "out"]);
    const parts = [];
    for (const [i, [a, b]] of stretches.entries()) {
      const r = await range(
        [...rest, "--start", String(a), "--end", String(b), "--out", path.join(out, `r${i + 1}`)],
        io
      );
      parts.push({ start: a, end: b, result: r.result, text: r.text ?? "" });
    }
    return {
      exit: 0,
      result: { ranges: parts.map(({ text: _t, ...p }) => p) },
      text: parts.map((p) => `[${p.start}-${p.end} s]
${p.text}`).join("\n\n")
    };
  }
  const start = numberFlag(values, "start", { required: true });
  const end = numberFlag(values, "end", { required: true });
  if (end <= start) throw new UsageError("--end must be after --start");
  const every = numberFlag(values, "every", { positive: true });
  const cell = numberFlag(values, "cell", { positive: true, integer: true }) ?? 240;
  const max = numberFlag(values, "max-frames", { positive: true, integer: true }) ?? MAX_FRAMES;
  if (every !== void 0 && values["every-frame"] === true)
    throw new UsageError("give --every or --every-frame, not both");
  const crop = cropFlag(values.crop);
  const follow = values.follow === void 0 ? void 0 : colourFlag("follow", values.follow);
  const trace = values.trace === void 0 ? void 0 : colourFlag("trace", values.trace);
  const tolerance = numberFlag(values, "tolerance", { positive: true }) ?? 48;
  const curve = values.curve === true;
  const grade = values.grade === true;
  const cue = values.cue === true;
  if (cue && !crop) throw new UsageError("--cue needs --crop x,y,w,h: the box the caption or sticker sits in");
  const measuring = follow !== void 0 || trace !== void 0 || curve || grade || cue;
  const frames = await readFrames(file, io, {
    width: measuring ? Math.max(cell, 360) : cell,
    start,
    duration: end - start,
    ...every !== void 0 ? { fps: 1 / every } : {},
    ...crop ? { crop } : {}
  });
  if (frames.count === 0) throw new UsageError(`no frames between ${start} s and ${end} s`);
  if (measuring) {
    const specs = await probe(file, io);
    const scale = (crop?.width ?? specs?.width) / frames.width;
    const lines = [];
    const result = { frames: frames.count };
    if (follow) {
      const spots = followColour(frames, follow.rgb, tolerance, scale);
      const name = `follow-${follow.hex}-${start}-${end}.json`;
      await writeFileEnsured(path.join(out, name), `${JSON.stringify(spots, null, 1)}
`);
      const seen = spots.filter((x) => x !== null);
      const speed = speedOf(spots);
      result.follow = { file: path.join(out, name), seen: seen.length, speed };
      const step = Math.max(1, Math.ceil(spots.length / 12));
      lines.push(
        `#${follow.hex}: seen in ${seen.length} of ${frames.count} frames; t area cx cy width height angle (video px), every ${step} frame(s):`
      );
      spots.forEach((sp, i) => {
        if (i % step === 0)
          lines.push(
            sp ? `${sp.t} ${sp.area} ${sp.cx} ${sp.cy} ${sp.width} ${sp.height} ${sp.angle ?? "-"}` : `${round3(frames.timeOf(i))} not seen`
          );
      });
      if (speed)
        lines.push(
          `centre moves ${speed.avgPxPerSec} px/s on average, at most ${speed.maxStepPx} px between two frames`
        );
      lines.push(`all frames: ${path.join(out, name)}`);
    }
    if (curve) {
      const points = frames.data.map((rgb, i) => {
        let r = 0;
        let g = 0;
        let b = 0;
        const n = rgb.length / 3;
        for (let k = 0; k < rgb.length; k += 3) {
          r += rgb[k];
          g += rgb[k + 1];
          b += rgb[k + 2];
        }
        const mean2 = (v) => round1(v / n);
        return {
          t: round3(frames.timeOf(i)),
          luma: round1(luma601(r / n, g / n, b / n)),
          r: mean2(r),
          g: mean2(g),
          b: mean2(b)
        };
      });
      const name = `curve-${start}-${end}.json`;
      await writeFileEnsured(
        path.join(out, name),
        `${JSON.stringify(points)}
`
      );
      result.curve = { file: path.join(out, name), frames: points.length };
      const step = Math.max(1, Math.ceil(points.length / 40));
      lines.push(
        `brightness (0-255) of ${crop ? "the crop" : "the picture"} from ${points[0]?.t} s, one value per ${step} frame(s) of ${frames.fps} fps:`,
        points.filter((_, i) => i % step === 0).map((x) => x.luma).join(" "),
        `all frames, with the colour means: ${path.join(out, name)}`
      );
    }
    if (cue && crop) {
      const c = readCue(frames, crop.height / frames.height);
      result.cue = c;
      lines.push(
        c ? `cue ${c.t0}-${c.t1} s: enters by ${c.enter}${c.enterFrom ? ` from the ${c.enterFrom}` : ""}, leaves by ${c.exit}${c.exitTo ? ` to the ${c.exitTo}` : ""}${c.dipAt !== null ? `, dips at ${c.dipAt} s` : ""}; fill ${c.style.fill}, stroke ${c.style.stroke ?? "none"}, box ${c.style.box}, drawn part ${c.style.inkHeightPx} px high (${Math.round(c.style.inkHeight * 100)}% of the box)` : "nothing is drawn in that box"
      );
    }
    if (grade) {
      const g = gradeOf(evenSample(frames.data, 30));
      result.grade = g;
      lines.push(
        `grade of ${crop ? "the crop" : "the picture"}: saturation ${g.saturation}, contrast ${g.contrast}, black ${g.black}, white ${g.white}, shadow tint ${g.shadowTint}, highlight tint ${g.highlightTint} (tint: red minus blue, positive is warm)`
      );
    }
    if (trace) {
      const outlines = frames.data.map((rgb, i) => {
        const polys = traceOutlines(colourMask(rgb, trace.rgb, tolerance), frames.width, frames.height).map(
          (p) => simplifyClosed(p, 1.1)
        );
        return { t: round3(frames.timeOf(i)), d: outlinePath(polys, scale) };
      });
      const name = `trace-${trace.hex}-${start}-${end}.json`;
      await writeFileEnsured(path.join(out, name), `${JSON.stringify(outlines)}
`);
      result.trace = { file: path.join(out, name), bytes: JSON.stringify(outlines).length };
      lines.push(
        `outlines of #${trace.hex}, one SVG path per frame, in video px: ${path.join(out, name)} (keep it in the work folder: it is the reference's own shape, not for a style pack)`
      );
    }
    return { exit: 0, result, text: lines.join("\n") };
  }
  const picked = values["every-frame"] === true ? frames.data.map((_, i) => i) : every !== void 0 ? evenFrames(frames, every) : changedFrames(frames, 3, max);
  const { columns, rows } = sheetCapacity(frames.width, frames.height);
  const perSheet = columns * rows;
  const files = [];
  for (let k = 0; k < picked.length; k += perSheet) {
    const part = picked.slice(k, k + perSheet);
    const sheet = makeSheet(frames, { columns: Math.min(columns, part.length), indices: part });
    const name = `range-${start}-${end}${picked.length > perSheet ? `-${files.length + 1}` : ""}.png`;
    await writeFileEnsured(path.join(out, name), sheet.png);
    files.push({
      file: path.join(out, name),
      times: part.map((i) => Math.round(frames.timeOf(i) * 1e3) / 1e3),
      width: sheet.width,
      height: sheet.height,
      tokens: Math.ceil(sheet.width * sheet.height / 750)
    });
  }
  const words = typeof values.transcript === "string" ? wordsAt(
    parseSrt(await readFile2(path.resolve(io.cwd, values.transcript), "utf8")).cues,
    picked.map((i) => round3(frames.timeOf(i)))
  ) : [];
  const text = [
    ...files.map(
      (f) => `${f.file}: ${f.times.length} frames ${f.times[0]}-${f.times[f.times.length - 1]} s, about ${f.tokens} tokens`
    ),
    ...words.map((w) => `${w.t} s: ${w.text}`)
  ].join("\n");
  return {
    exit: 0,
    result: { frames: picked.length, of: frames.count, files, ...words.length ? { words } : {} },
    text
  };
};
function withoutFlags(args, names) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const name = a.startsWith("--") ? a.slice(2).split("=")[0] : void 0;
    if (name !== void 0 && names.includes(name)) {
      if (!a.includes("=")) i++;
      continue;
    }
    out.push(a);
  }
  return out;
}
function wordsAt(cues, times) {
  const out = [];
  for (const t of times) {
    const cue = cues.find((c) => c.startSec <= t && t < c.endSec);
    if (cue) out.push({ t, text: cue.text.replace(/\s+/g, " ").trim() });
  }
  return out;
}
registerCommand("analyze range", range);
var compareVideo = async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      reference: { type: "string" },
      output: { type: "string" },
      out: { type: "string" },
      every: { type: "string" },
      worst: { type: "string" },
      "max-lag": { type: "string" },
      retime: { type: "boolean" }
    },
    0
  );
  if (typeof values.reference !== "string" || typeof values.output !== "string")
    throw new UsageError("give --reference <video> and --output <video>");
  const ref = path.resolve(io.cwd, values.reference);
  const outFile = path.resolve(io.cwd, values.output);
  const folder = typeof values.out === "string" ? path.resolve(io.cwd, values.out) : void 0;
  const every = numberFlag(values, "every", { positive: true }) ?? 0.1;
  const worst = numberFlag(values, "worst", { positive: true, integer: true }) ?? 8;
  const maxLag = numberFlag(values, "max-lag", { positive: true }) ?? 3;
  if (values.retime === true) {
    const [refSpecs2, clipSpecs] = await Promise.all([probe(ref, io), probe(outFile, io)]);
    if ((refSpecs2?.duration_sec ?? 0) > MAX_RETIME_SEC || (clipSpecs?.duration_sec ?? 0) > MAX_RETIME_SEC)
      throw new UsageError(
        `--retime compares shots of at most ${MAX_RETIME_SEC} s: cut the reference and the clip to the shot first`
      );
    const [ref15, clip15] = await Promise.all([
      readFrames(ref, io, { width: 48, fps: 15 }),
      readFrames(outFile, io, { width: 48, fps: 15 })
    ]);
    const r = retime(ref15, clip15);
    const lines2 = [
      `how the clip must play to match the motion of the reference (cost ${r.cost}; low is a good match):`,
      ...r.points.slice(0, 40).map((p) => `reference ${p.t} s: clip ${p.source} s, speed ${p.speed}`),
      ...r.points.length > 40 ? [`(the first 40 of ${r.points.length} points; all of them are in the JSON result)`] : [],
      "A speed near 1 is as recorded, 0 a freeze, above 1 a speed-up: copy them into set_clip_speed (a speed curve) and freeze_frame."
    ];
    return { exit: 0, result: { retime: r }, text: lines2.join("\n") };
  }
  const [refSpecs, outSpecs] = await Promise.all([probe(ref, io), probe(outFile, io)]);
  const fits = (sp) => sp !== null && sp.duration_sec * sp.fps <= MAX_ANALYSED_FRAMES;
  const sampled = { fps: 1 / every };
  const all = refSpecs && fits(refSpecs) && fits(outSpecs) ? { width: 72, fps: refSpecs.fps } : null;
  const [a, b, small, smallOut, refAll, outAll] = await Promise.all([
    readFrames(ref, io, { width: 96, ...sampled }),
    readFrames(outFile, io, { width: 96, ...sampled }),
    folder ? readFrames(ref, io, { width: 160, ...sampled }) : null,
    folder ? readFrames(outFile, io, { width: 160, ...sampled }) : null,
    all ? readFrames(ref, io, all) : null,
    all ? readFrames(outFile, io, all) : null
  ]);
  if (a.count === 0 || b.count === 0) throw new UsageError("a video has no frames to compare");
  const { result, refIdx, outIdx } = compareVideos(a, b, maxLag, worst);
  if (result.frames.length === 0) throw new UsageError("the two videos do not overlap in time");
  let sheet;
  if (folder && small && smallOut) {
    const outFrames = {
      ...smallOut,
      data: outIdx.map(
        (r) => resize(smallOut.data[r], smallOut.width, smallOut.height, small.width, small.height)
      ),
      width: small.width,
      height: small.height
    };
    const pairs = refIdx.map((l, i) => ({ l, r: i }));
    const made = makePairSheet(small, outFrames, pairs, Math.max(1, Math.min(3, pairs.length)));
    sheet = path.join(folder, "compare-worst.png");
    await writeFileEnsured(sheet, made.png);
    await writeFileEnsured(path.join(folder, "compare.json"), `${JSON.stringify(result, null, 1)}
`);
  }
  const advice = refIdx.flatMap((l, i) => {
    const f = frameAdvice(
      a.data[l],
      resize(b.data[outIdx[i]], b.width, b.height, a.width, a.height),
      a.width,
      a.height
    );
    return f?.lines.length ? [{ t: round3(a.timeOf(l)), ...f }] : [];
  });
  const gradeRef = gradeOf(evenSample(a.data, 30));
  const gradeOut = gradeOf(evenSample(b.data, 30));
  const gradeLines = gradeAdvice(gradeRef, gradeOut);
  const flashes = refAll && outAll ? droppedFrames(refAll, outAll, Math.round(result.offsetSec * refAll.fps)) : void 0;
  const lines = [
    `score ${result.score} (layout ${result.layout}, detail ${result.detail}, colour ${result.colour}) over ${result.frames.length} frames, one every ${result.everySec} s`,
    result.offsetSec !== 0 ? `the output runs ${Math.abs(result.offsetSec)} s ${result.offsetSec > 0 ? "late" : "early"}: line the timing up first (the scores are taken after lining up)` : "timing lines up",
    `least alike (reference times, s): ${result.worst.join(", ")}`,
    ...flashes?.length ? [
      `frames of the output that drop out for one frame (s, in the reference's time): ${flashes.slice(0, 12).join(", ")}`
    ] : [],
    ...gradeLines.length ? [`grade: ${gradeLines.join("; ")}`] : [],
    ...advice.slice(0, 6).map((x) => `at ${x.t} s: ${x.lines.slice(0, 3).join("; ")}`),
    ...sheet ? [`reference left, output right: ${sheet}`] : []
  ];
  const { frames: _frames, ...summary } = result;
  return {
    exit: 0,
    result: {
      ...summary,
      advice,
      grade: { reference: gradeRef, output: gradeOut, advice: gradeLines },
      ...flashes ? { dropped: flashes } : {},
      ...sheet ? { sheet } : {}
    },
    text: lines.join("\n")
  };
};
registerCommand("compare video", compareVideo);
