#!/usr/bin/env node
// pendulum-engine: pure Node (no dependencies), runs on macOS and Windows.
// Commands: words | storyboard | geometry | plan | check | selftest   (see workflow/production-flow.md)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PACK = path.resolve(HERE, '..');
const rd = (p) => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
const wr = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 1));
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const r1 = (v) => Math.round(v * 10) / 10;
const deg = (r) => (r * 180) / Math.PI;
const rad = (d) => (d * Math.PI) / 180;
const FW = 720, FH = 1280; // reference canvas for all pixel numbers (9:16)

// ---------- geometry ----------------------------------------------------------
// Estimated box of a headline: widest line * font size * charWidthEm, centred on the device.
export function textBox(lay, name, lines) {
  const dev = lay.devices[name];
  const n = Math.max(...String(lines).split(/\n|\/|\\n/).map((l) => l.trim().length));
  const w = Math.min(dev.bounds[1] - dev.bounds[0], n * lay.type.headlinePx[name] * lay.type.charWidthEm);
  return { L0: dev.centerX - w / 2, W0: w };
}
// A device has a pivot above the frame; the rope is the ray from the pivot through the bob.
// xl = x of the bob on the circle of radius `length` around the pivot.
export function ropeAt(dev, xl, yAt) {
  const [px, py] = dev.pivot;
  const dx = xl - px;
  const yl = py + Math.sqrt(Math.max(1, dev.length ** 2 - dx * dx));
  const k = (dev.topY - py) / (yl - py);
  const xt = px + dx * k; // where the rope line meets the top edge of the window
  const rot = deg(Math.atan2(xt - xl, yl - dev.topY)); // positive: bob left of the top point
  const xe = px + (dx * ((yAt ?? dev.textY) - py)) / (yl - py); // where the rope line crosses the height yAt (centre of the masked item)
  return { xt, rot, xe };
}
// The bob sits on the rope at a FIXED distance from the top point: rope length never changes.
export function bobAt(dev, xt, rot) {
  const r = rad(rot);
  return { x: xt - dev.visibleLength * Math.sin(r), y: dev.topY + dev.visibleLength * Math.cos(r) };
}
// Wipe masks. The VN rectangle mask turns about its own centre, so the edge is placed
// by width and centre so that it lies exactly on the rope line (checked in `selftest`).
export function leftMask(xe, L0, W0, rot, M) {
  const a = (xe - L0) / W0, c = Math.cos(rad(rot));
  if (a > 1 + M / W0) return { x: 0.5, y: 0.5, width: 2, height: 2, rotation: r1(rot) };
  const w = Math.min(2, Math.max(0.05, ((a * W0 + M) * c) / W0));
  return { x: r4(Math.max(-0.5, a - w / 2 / c)), y: 0.5, width: r4(w), height: 2, rotation: r1(rot) };
}
export function rightMask(xe, L0, W0, rot, M) {
  const a = (xe - L0) / W0, c = Math.cos(rad(rot));
  if (a < -M / W0) return { x: 0.5, y: 0.5, width: 2, height: 2, rotation: r1(rot) };
  const w = Math.min(2, Math.max(0.05, (((1 - a) * W0 + M) * c) / W0));
  return { x: r4(Math.min(1.5, a + w / 2 / c)), y: 0.5, width: r4(w), height: 2, rotation: r1(rot) };
}
const ease = (u) => (1 - Math.cos(Math.PI * u)) / 2;
// fixed steps from a, then b itself (so keyframes of different items line up on the same times)
const grid = (a, b, step) => {
  const o = [];
  for (let i = 0; a + i * step < b - 0.05; i++) o.push(Math.round((a + i * step) * 1000) / 1000);
  o.push(Math.round(b * 1000) / 1000);
  return o;
};

// ---------- words: estimate word times when the cloud gave none ----------------
function cmdWords(a) {
  // input: segments.json = [{text,startSec,endSec}] (sentences or chunks); output: [{text,startSec,endSec}]
  const seg = rd(a.segments);
  const out = [];
  for (const s of seg) {
    const ws = String(s.text).split(/\s+/).filter(Boolean);
    const wt = ws.map((w) => Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, '').length) + (/[,.;:!?]$/.test(w) ? 2 : 0));
    const tot = wt.reduce((x, y) => x + y, 0);
    let t = s.startSec;
    ws.forEach((w, i) => {
      const d = ((s.endSec - s.startSec) * wt[i]) / tot;
      out.push({ text: w, startSec: r4(t), endSec: r4(t + d), estimated: true });
      t += d;
    });
  }
  wr(a.out, out);
  console.log(`words: ${out.length} words, estimated (about +-0.2 s)`);
}

// ---------- storyboard ---------------------------------------------------------
// script.json: { swings:[{ id, say, trigger, before:{...}, after:{...} }] }, words.json: word times.
// A swing starts where its `say` sentence starts and ends where the next one starts.
function cmdStoryboard(a) {
  const script = rd(a.script), words = rd(a.words), lay = rd(a.layout || path.join(PACK, 'layout/layout.json'));
  const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const flat = words.map((w) => ({ ...w, n: norm(w.text) }));
  let cur = 0;
  // find where the whole spoken line starts: match the complete token sequence, not only its first word
  const starts = script.swings.map((sw) => {
    const toks = norm(sw.say).split(' ').filter(Boolean);
    for (let i = cur; i + toks.length <= flat.length; i++) {
      if (toks.every((t, j) => flat[i + j].n === t)) { cur = i + toks.length; return flat[i].startSec; }
    }
    throw new Error(`swing ${sw.id}: the line "${sw.say}" was not found in the word times after word ${cur}`);
  });
  const endAll = a.end ? Number(a.end) : words[words.length - 1].endSec + 0.8;
  const p = lay.pendulum;
  const out = [];
  let xFrom = null;
  script.swings.forEach((sw, i) => {
    const t0 = r4(i === 0 && p.startAtZero ? 0 : starts[i]);
    let t1 = r4(i + 1 < starts.length ? starts[i + 1] : endAll);
    const dur = t1 - t0;
    if (dur < p.minSwingSec) throw new Error(`swing ${sw.id} lasts ${dur.toFixed(2)} s; the minimum is ${p.minSwingSec} s: merge sentences or slow the voice`);
    const dir = i % 2 === 0 ? +1 : -1; // alternate: right then left
    const lo = p.xMin, hi = p.xMax;
    const xa = xFrom ?? (dir > 0 ? lo : hi);
    const xb = dir > 0 ? hi : lo;
    xFrom = xb;
    // the swing itself takes at most p.maxSwingSec; the card holds afterwards at the end point
    const sweepEnd = p.continuous ? t1 : r4(Math.min(t1, t0 + Math.min(dur, p.maxSwingSec))); // continuous: the swing lasts the whole line, no hold
    out.push({ id: sw.id, t0, t1, sweepEnd, dir, xa, xb, before: sw.before, after: sw.after, say: sw.say, chip: sw.chip,
      tone: sw.after?.tone || 'light', sfx: { whoosh: t0, tick: r4((t0 + sweepEnd) / 2) } });
  });
  let phone = null;
  if (script.phoneFrom) {
    const i = out.findIndex((x) => x.id === script.phoneFrom);
    if (i < 0) throw new Error(`phoneFrom "${script.phoneFrom}" is not a swing id`);
    phone = { from: script.phoneFrom, fromIndex: i, t0: out[i].t0, entrySec: lay.phoneEntry.entrySec };
    out[i].sfx.phoneIn = out[i].t0;
  }
  wr(a.out, { format: 'pendulum-device-reveal.storyboard/1', durationSec: r4(endAll), phone, swings: out });
  console.log(out.map((s) => `${s.id}: ${s.t0}-${s.t1}s dir ${s.dir > 0 ? '->' : '<-'}`).join('\n'));
}

// ---------- geometry ----------------------------------------------------------
function swingPath(sw, t) {
  if (t <= sw.t0) return sw.xa;
  if (t >= sw.sweepEnd) return sw.xb;
  return sw.xa + (sw.xb - sw.xa) * ease((t - sw.t0) / (sw.sweepEnd - sw.t0));
}
function mapX(lay, devName, xDesktop) {
  const d = lay.devices.desktop, v = lay.devices[devName];
  return v.xRange[0] + ((xDesktop - d.xRange[0]) / (d.xRange[1] - d.xRange[0])) * (v.xRange[1] - v.xRange[0]);
}
function cmdGeometry(a) {
  const sb = rd(a.storyboard), lay = rd(a.layout || path.join(PACK, 'layout/layout.json'));
  const step = Number(a.step || 0.1);
  const out = { format: 'pendulum-device-reveal.geometry/1', devices: {} };
  for (const [name, dev] of Object.entries(lay.devices)) {
    if (a.device && a.device !== name) continue;
    const rope = [], logo = [], masks = {};
    const tEnd = sb.durationSec;
    const times = [];
    if (name === 'desktop' && sb.phone) for (let i = 0; i < 10; i++) times.push(r4(sb.phone.t0 + 0.1 * i));
    sb.swings.forEach((sw) => {
      for (const t of grid(sw.t0, sw.sweepEnd, step)) times.push(t);
      times.push(r4(sw.t1 - 0.01));
    });
    const isPhone = name === 'phone' && sb.phone;
    const ph = isPhone ? sb.phone : null;
    const dyAt = (t) => {
      if (!ph) return 0;
      const u = t - ph.t0, st = lay.phoneEntry.steps;
      if (u >= st[st.length - 1].t) return 0;
      for (let i = 1; i < st.length; i++) if (u <= st[i].t) return st[i - 1].dy + ((st[i].dy - st[i - 1].dy) * (u - st[i - 1].t)) / (st[i].t - st[i - 1].t);
      return 0;
    };
    let ts = [...new Set(times.map((t) => r4(t)))].sort((x, y) => x - y).filter((t) => t <= tEnd);
    if (ph) ts = [...new Set([...ts.filter((t) => t >= ph.t0 - 1e-6), ...grid(ph.t0, ph.t0 + ph.entrySec, 0.1)])].sort((x, y) => x - y);
    const swAt = (t) => sb.swings.find((s) => t >= s.t0 - 1e-6 && t < s.t1 - 1e-6) || sb.swings.at(-1); // a time on a boundary belongs to the swing that starts there
    for (const t of ts) {
      const sw = swAt(t);
      const xl = name === 'desktop' ? swingPath(sw, t) : mapX(lay, name, swingPath(sw, t));
      const g = ropeAt(dev, xl), bob = bobAt(dev, g.xt, g.rot);
      const e = { easing: 'linear' };
      const dy = dyAt(t);
      rope.push({ atSec: t, x: r4((g.xt + bob.x) / 2 / FW), y: r4((dev.topY + bob.y) / 2 / FH + dy), rotation: r1(g.rot),
        scale: r4(dev.visibleLength / lay.pendulum.ropeSourcePx), ...e });
      logo.push({ atSec: t, x: r4(bob.x / FW), y: r4(bob.y / FH + dy), rotation: r1(g.rot), ...e });
      if (ph && sb.swings.indexOf(sw) < ph.fromIndex) continue;
      for (const role of sw.roles || Object.keys(lay.roles)) {
        const r = lay.roles[role];
        if (!r.devices.includes(name)) continue;
        const box = r.text ? (sw[r.content === 'old' ? 'before' : 'after'].boxPx?.[name] || textBox(lay, name, sw[r.content === 'old' ? 'before' : 'after'].text)) : r.box[name];
        // `old` content is ahead of the rope, `new` content is in its wake
        const ahead = sw.dir > 0 ? 'right' : 'left';
        const side = r.content === 'old' ? ahead : ahead === 'right' ? 'left' : 'right';
        const cy = r.centerY === 'textY' || r.centerY === undefined ? dev.textY : r.centerY[name];
        const xe = ropeAt(dev, xl, cy).xe;
        const m = (side === 'left' ? leftMask : rightMask)(xe, box.L0, box.W0, g.rot, r.margin);
        (masks[`${sw.id}.${role}`] ||= []).push({ atSec: t, mask: m, easing: 'linear' });
      }
    }
    out.devices[name] = { rope, logo, masks, ...(ph ? { entry: { t0: ph.t0, endSec: r4(ph.t0 + ph.entrySec), dySteps: lay.phoneEntry.steps.map((q) => ({ atSec: r4(ph.t0 + q.t), dy: q.dy })) } } : {}) };
  }
  wr(a.out, out);
  console.log('geometry written:', Object.entries(out.devices).map(([k, v]) => `${k}: ${v.rope.length} keyframes`).join(', '));
}


// ---------- plan: executable operation lists for the VN calls -------------------
// Writes plan_desktop.json, plan_phone.json, plan_glow.json, plan_misc.json.
// Each op: { key, layer (dense integer), create:{tool,args}, mask?, keyframes?:[chunks] }.
// Process the ops in ASCENDING layer order: VN accepts a layer only up to one above the highest layer in use.
function cmdPlan(a) {
  const sb = rd(a.storyboard), geo = rd(a.geometry), script = rd(a.script);
  const lay = rd(a.layout || path.join(PACK, 'layout/layout.json')), tk = rd(path.join(PACK, 'tokens/tokens.json')).colors;
  const hex = (c) => (String(c).startsWith('#') ? c : tk[c]?.value ?? (() => { throw new Error(`unknown colour token ${c}`); })());
  const END = sb.durationSec, sw = sb.swings, outDir = a.out || '.', C = lay.controls, ph = sb.phone;
  const logoLight = a.logoLight, logoWhite = a.logoWhite; // optional pictures; default is a native rounded colour mark
  const thin = (k) => { const o = []; for (const e of k) { if (o.length && e.atSec - o[o.length - 1].atSec < 0.055) continue; o.push(e); } return o; };
  const chunk = (k, n = 45) => { k = thin(k); const o = []; for (let i = 0; i < k.length; i += n) o.push(k.slice(i, i + n)); return o; };
  const RECT = (r = 0, inv = false, k = {}) => ({ shape: 'rectangle', cornerRadius: r, invert: inv, x: 0.5, y: 0.5, width: 1, height: 1, ...k });
  const FULL = { x: 0.5, y: 0.5, width: 2, height: 2 };
  const LAYERS = []; // bottom to top; a key gets the next integer
  const layerOf = (k) => { let i = LAYERS.indexOf(k); if (i < 0) { LAYERS.push(k); i = LAYERS.length - 1; } return i; };
  const keyOrder = ['glow-bot-a', 'glow-bot-b', 'glow-top-a', 'glow-top-b', 'd.window', 'd.page-new', 'd.page-old', 'd.bottom_patch', 'd.head-new', 'd.head-old', 'd.footer', 'd.nav-bar', 'd.nav-sel-pill', 'd.nav-prefix', 'd.nav-chip1', 'd.nav-chip2', 'd.nav-chip3', 'd.nav-chip4', 'd.nav-chip5', 'd.nav-chip6', 'd.nav-sel-text', 'd.brand', 'd.cta-pill', 'd.cta-text', 'd.lights', 'd.address', 'd.rope', 'd.logo', 'd.top_patch',
    'p.bezel', 'p.screen-new', 'p.screen-old', 'p.head-new', 'p.head-old', 'p.footer', 'p.nav-bar', 'p.nav-sel-pill', 'p.nav-chip1', 'p.nav-chip2', 'p.nav-chip3', 'p.nav-chip4', 'p.nav-sel-text', 'p.brand', 'p.cta-pill', 'p.cta-text', 'p.status-time', 'p.status-icons', 'p.patch', 'p.island', 'p.bottom-pill', 'p.bottom-text', 'p.rope', 'p.logo'];
  keyOrder.forEach(layerOf);
  // window transform (desktop only): larger and lower at first, resting when the phone has risen
  const E = lay.entry.keyframes, C0 = [0.454, 0.474];
  const stateAt = (t) => {
    if (!ph) return { x: C0[0], y: C0[1], s: 1 };
    const u = t - ph.t0; if (u <= E[0].t) return { x: E[0].x, y: E[0].y, s: E[0].scale };
    if (u >= E.at(-1).t) return { x: E.at(-1).x, y: E.at(-1).y, s: E.at(-1).scale };
    for (let i = 1; i < E.length; i++) if (u <= E[i].t) { const f = (u - E[i - 1].t) / (E[i].t - E[i - 1].t); return { x: E[i - 1].x + (E[i].x - E[i - 1].x) * f, y: E[i - 1].y + (E[i].y - E[i - 1].y) * f, s: E[i - 1].scale + (E[i].scale - E[i - 1].scale) * f }; }
  };
  const Tpt = (t, x, y) => { const st = stateAt(t); return { x: r4(st.x + st.s * (x - C0[0])), y: r4(st.y + st.s * (y - C0[1])), s: r4(st.s) }; };
  const entryT = ph ? Array.from({ length: 10 }, (_, i) => r4(ph.t0 + 0.1 * i)) : [];
  // item keyframes that make a desktop item follow the window: restX/restY = centre of the item at rest
  const follow = (a0, b0, rx, ry, base = []) => {
    const by = new Map(base.map((e) => [e.atSec, { ...e }]));
    const put = (t) => { const q = Tpt(t, rx, ry); const e = by.get(t) || { atSec: t, easing: 'linear' }; Object.assign(e, { x: q.x, y: q.y, scale: q.s }); by.set(t, e); };
    if (!ph || a0 > ph.t0 + 0.95) return base; // after the entry the window rests: no keyframes needed
    put(r4(a0)); // start (big window, or the first entry step for items that start during the entry)
    for (const t of entryT) if (t >= a0 - 1e-6 && t <= b0 - 0.011) put(t);
    return [...by.keys()].sort((x, y) => x - y).map((t) => by.get(t));
  };
  const ovl = (key, frame, color, a0, b0, lk, mask, kfs, pic, extra = {}) => {
    const o = { atSec: r4(a0), durationSec: r4(b0 - a0), frame, ...(pic ? { path: pic } : { color }), ...extra };
    return { key, layer: layerOf(lk), create: { tool: 'add_overlay', args: { overlays: [o] } }, ...(mask ? { mask } : {}), ...(kfs && kfs.length ? { keyframes: chunk(kfs) } : {}) };
  };
  const txt = (key, content, a0, b0, lk, x, y, font, size, color, extra = {}, mask, kfs) => ({
    key, layer: layerOf(lk), create: { tool: 'add_text', args: { content, atSec: r4(a0), durationSec: r4(b0 - a0), track: 'overlay', layer: layerOf(lk), x, y, font, fontSize: size, color, alignment: 'center', ...extra } },
    ...(mask ? { mask } : {}), ...(kfs && kfs.length ? { keyframes: chunk(kfs) } : {}) });
  const maskKfs = (dev, i, role, a0, b0) => (geo.devices[dev].masks[`${sw[i].id}.${role}`] || []).filter((k) => k.atSec >= a0 - 1e-6 && k.atSec <= b0 - 0.01).map((k) => ({ atSec: k.atSec, mask: k.mask, easing: 'linear' }));
  const interp = (L, t) => {
    const i = L.findIndex((e) => e.atSec >= t - 1e-6);
    if (i < 0) return { ...L.at(-1), atSec: t };
    if (Math.abs(L[i].atSec - t) < 1e-6 || i === 0) return { ...L[i], atSec: t };
    const p0 = L[i - 1], p1 = L[i], u = (t - p0.atSec) / (p1.atSec - p0.atSec), o = { atSec: t };
    for (const k of Object.keys(p0)) if (typeof p0[k] === 'number' && k !== 'atSec') o[k] = r4(p0[k] + (p1[k] - p0[k]) * u); else if (k !== 'atSec') o[k] = p0[k];
    return o;
  };
  const piece = (L, a0, b0) => [interp(L, a0), ...L.filter((e) => e.atSec > a0 + 0.055 && e.atSec < b0 - 0.055), interp(L, r4(b0 - 0.02))].map((e) => ({ ...e, y: Math.min(1, e.y), easing: 'linear' })); // VN refuses a keyframe y above 1
  // white rope and logo from the middle of a swing that turns the page dark to the middle of the next swing
  const wh = [];
  sw.forEach((s, i) => { if (s.tone === 'dark') wh.push([s.sfx.tick, sw[i + 1] ? sw[i + 1].sfx.tick : END]); });
  const spans = (startT) => { const o = []; let t = startT; for (const [x, y] of wh) { if (y <= t + 0.1) continue; /* a dark interval that ended before this start (the phone arrives later) */ if (x > t + 0.1) o.push([t, x, false]); o.push([Math.max(t, x), y, true]); t = y; } if (END > t + 0.1) o.push([t, END, false]); return o; };
  const pieces = (name, startT, g, pre, logoFrame, isDesktop) => spans(startT).flatMap(([a0, b0, w], j) => {
    const tf = (L, isRope) => L.map((e) => { if (!isDesktop) return e; const q = Tpt(e.atSec, e.x, e.y); return { ...e, x: q.x, y: q.y, scale: r4((isRope ? e.scale : 1) * q.s) }; });
    return [
      ovl(`${pre}.rope${j + 1}`, { x: 0.5, y: 0.4, width: 0.003, height: r4(lay.pendulum.ropeSourcePx / FH) }, w ? '#FFFFFF' : tk.rope.value, a0, b0, `${pre}.rope`, null, piece(tf(g.rope, true), a0, b0)),
      ovl(`${pre}.logo${j + 1}`, logoFrame, w ? '#FFFFFF' : '#0E0E0E', a0, b0, `${pre}.logo`, RECT(22), piece(tf(g.logo, false), a0, b0), w ? logoWhite : logoLight)];
  });
  const chipsList = script.chips || C.chips;
  // ------------------------------------------------------------------ background glow (follows the page colour)
  const G = [];
  const mid = (i) => r4((sw[i].t0 + sw[i].t1) / 2);
  // two soft glows per page colour: one above the window and one below it; neither touches the window's bottom corners
  const glows = [['bot', { x: -0.25, y: 0.64, width: 1.5, height: 0.75 }], ['top', { x: -0.25, y: -0.3, width: 1.5, height: 0.6 }]];
  for (let i = -1; i < sw.length; i++) {
    const col = hex(i < 0 ? sw[0].before.bg : sw[i].after.bg);
    const a0 = i < 0 ? 0 : Math.max(0, mid(i) - 0.2), b0 = i + 1 < sw.length ? Math.min(END, mid(i + 1) + 0.3) : END;
    const kf = [];
    if (i >= 0) { kf.push({ atSec: r4(a0), opacity: 0, easing: 'linear' }, { atSec: r4(a0 + 0.5), opacity: 0.35, easing: 'linear' }); } else kf.push({ atSec: 0, opacity: 0.35, easing: 'linear' });
    if (i + 1 < sw.length) { kf.push({ atSec: r4(mid(i + 1) - 0.2), opacity: 0.35, easing: 'linear' }, { atSec: r4(b0 - 0.02), opacity: 0, easing: 'linear' }); }
    for (const [nm, fr] of glows) G.push(ovl(`g.${nm}${i + 1}`, fr, col, a0, b0, `glow-${nm}-${i % 2 === 0 ? 'a' : 'b'}`, { shape: 'circle', size: 0.38, feather: 100, x: 0.5, y: 0.5 }, kf));
  }
  // ------------------------------------------------------------------ DESKTOP
  const D = [], PF = { x: 0.036, y: 0.338, width: 0.835, height: 0.293 }, cen = (f) => [f.x + f.width / 2, f.y + f.height / 2];
  const S = (key, frame, color, lk, mask, extra) => { const [cx, cy] = cen(frame); return ovl(key, frame, color, 0, END, lk, mask, follow(0, END, cx, cy), null, extra); };
  const T = (key, content, lk, x, y, font, size, color, extra, mask) => txt(key, content, 0, END, lk, x, y, font, size, color, extra, mask, follow(0, END, x, y));
  D.push(S('d.window', { x: 0.036, y: 0.316, width: 0.835, height: 0.315 }, tk.chrome.value, 'd.window', RECT(6)));
  const dctl = C.desktop;
  sw.forEach((s, i) => {
    const a0 = i === 0 ? 0 : s.t0, b0 = s.t1, k = `d.${s.id}`, [cx, cy] = cen(PF), ty = r4(lay.devices.desktop.textY / FH);
    D.push(ovl(k + '.base', PF, hex(s.after.bg), a0, b0, 'd.page-new', null, follow(a0, b0, cx, cy)));
    D.push(ovl(k + '.old', PF, hex(s.before.bg), a0, b0, 'd.page-old', RECT(0, false, FULL), follow(a0, b0, cx, cy, maskKfs('desktop', i, 'old_bg', a0, b0))));
    for (const [role, side, nm] of [['new_head', 'after', 'newhead'], ['old_head', 'before', 'oldhead']])
      D.push(txt(`${k}.${nm}`, s[side].text, a0, b0, `d.head-${nm.slice(0, 3)}`, 0.4535, ty, 'Poppins-ExtraBold', lay.type.headlinePx.desktop, hex(s[side].textColor), { letterSpacing: -1, lineSpacing: -30 }, RECT(0, false, FULL), follow(a0, b0, 0.4535, ty, maskKfs('desktop', i, role, a0, b0))));
    D.push(txt(`${k}.footer`, s.after.footer || 'FOOTER', a0, b0, 'd.footer', 0.4535, 0.606, 'Inter-ExtraBold', 3.2, hex(s.after.textColor), { letterSpacing: 0.5, opacity: 0.85 }, null, follow(a0, b0, 0.4535, 0.606)));
    if (s.chip !== undefined && s.chip < dctl.chipCount) {
      const cxs = dctl.chipX0 + s.chip * dctl.chipStep, pf = { x: r4(cxs - dctl.selPill.width / 2), y: r4(dctl.chipY - dctl.selPill.height / 2), width: dctl.selPill.width, height: dctl.selPill.height };
      D.push(ovl(`${k}.selpill`, pf, C.colors.selPill, a0, b0, 'd.nav-sel-pill', RECT(100), follow(a0, b0, cxs, dctl.chipY)));
      D.push(txt(`${k}.seltext`, `\u25CF ${chipsList[s.chip]}`, a0, b0, 'd.nav-sel-text', r4(cxs), dctl.chipY, 'Inter-ExtraBold', dctl.chipSize, C.colors.selText, {}, null, follow(a0, b0, r4(cxs), dctl.chipY)));
    }
  });
  D.push(S('d.bottom_patch', { x: 0.033, y: 0.6, width: 0.841, height: 0.033 }, tk.backdrop.value, 'd.bottom_patch', RECT(28, true, { y: -0.049, width: 0.993, height: 2 })),
    S('d.top_patch', { x: 0.036, y: 0.338, width: 0.835, height: 0.031 }, tk.chrome.value, 'd.top_patch', RECT(28, true, { y: 1, height: 2 })),
    S('d.nav_bar', dctl.bar, C.colors.bar, 'd.nav-bar', RECT(100)),
    S('d.cta_pill', dctl.ctaPill, C.colors.pill, 'd.cta-pill', RECT(100)),
    T('d.lights', '\u25CF \u25CF \u25CF', 'd.lights', 0.092, 0.325, 'Inter-ExtraBold', 4, '#CFCBC6'),
    T('d.address', a.address || script.address || 'example.com/skill', 'd.address', 0.4535, 0.325, 'Inter-SemiBoldItalic', 5, '#6B6762', { backgroundColor: '#E3E0DC' }),
    T('d.brand', `\u25AA ${script.brand || 'BRAND'}`, 'd.brand', dctl.brand.x, dctl.brand.y, 'Inter-ExtraBold', dctl.brand.size, C.colors.brand),
    T('d.cta', script.cta || 'Try it', 'd.cta-text', dctl.cta.x, dctl.cta.y, 'Inter-ExtraBold', dctl.cta.size, C.colors.pillText),
    T('d.prefix', dctl.prefix.text, 'd.nav-prefix', dctl.prefix.x, dctl.chipY, 'Inter-ExtraBold', dctl.chipSize, C.colors.prefix));
  chipsList.slice(0, dctl.chipCount).forEach((n, i) => D.push(T(`d.chip${i + 1}`, `\u25CF ${n}`, `d.nav-chip${i + 1}`, r4(dctl.chipX0 + i * dctl.chipStep), dctl.chipY, 'Inter-ExtraBold', dctl.chipSize, C.colors.chip)));
  D.push(...pieces('desktop', sw[0].t0, geo.devices.desktop, 'd', { x: 0.4, y: 0.62, width: 0.078, height: 0.0438 }, true));
  // ------------------------------------------------------------------ PHONE
  const P = [];
  if (ph) {
    const t0p = ph.t0, st = lay.phoneEntry.steps;
    const dy = (t) => { const u = t - t0p; if (u >= st.at(-1).t) return 0; for (let i = 1; i < st.length; i++) if (u <= st[i].t) return st[i - 1].dy + ((st[i].dy - st[i - 1].dy) * (u - st[i - 1].t)) / (st[i].t - st[i - 1].t); return 0; };
    const ENT = Array.from({ length: 8 }, (_, i) => r4(t0p + 0.1 * i));
    const entry = (rest) => ENT.map((t) => ({ atSec: t, y: Math.min(1, r4(rest + dy(t))), easing: 'linear' })); // VN refuses y above 1
    const merge = (kfs, rest) => { const by = new Map(kfs.map((e) => [e.atSec, { ...e }])); for (const e of entry(rest)) (by.get(e.atSec) || by.set(e.atSec, { atSec: e.atSec, easing: 'linear' }).get(e.atSec)).y = e.y; return [...by.keys()].sort((x, y) => x - y).map((t) => by.get(t)); };
    const SCR = { x: 0.567, y: 0.475, width: 0.307, height: 0.384 }, bez = { x: 0.556, y: 0.469, width: 0.329, height: 0.397 }, yc = (f) => f.y + f.height / 2, pc = C.phone;
    const PS = (key, f, col, lk, m) => ovl(key, f, col, t0p, END, lk, m, entry(yc(f)));
    const PT = (key, content, lk, x, y, size, color, extra = {}) => txt(key, content, t0p, END, lk, x, y, 'Inter-ExtraBold', size, color, extra, null, entry(y));
    // The bezel is drawn bezelScale larger than the screen frame: the black corner patch has square outer corners at the screen corners and they poke out of a bezel arc that is too tight (seen as black spikes at the four phone corners).
    const bezelItem = PS('p.bezel', bez, tk.bezel.value, 'p.bezel', RECT(28));
    bezelItem.keyframes = bezelItem.keyframes.map((c) => c.map((k) => ({ ...k, scale: lay.devices.phone.bezelScale || 1.02 })));
    P.push(bezelItem);
    for (let i = ph.fromIndex; i < sw.length; i++) {
      const s = sw[i], a0 = s.t0, b0 = s.t1, k = `p.${s.id}`, first = i === ph.fromIndex, ty = r4(lay.devices.phone.textY / FH);
      const mk = (role, rest) => (first ? merge(maskKfs('phone', i, role, a0, b0), rest) : maskKfs('phone', i, role, a0, b0));
      P.push(ovl(k + '.base', SCR, hex(s.after.bg), a0, b0, 'p.screen-new', RECT(17), first ? entry(yc(SCR)) : null));
      P.push(ovl(k + '.old', SCR, hex(s.before.bg), a0, b0, 'p.screen-old', RECT(0, false, FULL), mk('old_bg', yc(SCR))));
      P.push(txt(k + '.newhead', s.after.text, a0, b0, 'p.head-new', 0.7194, ty, 'Poppins-ExtraBold', lay.type.headlinePx.phone, hex(s.after.textColor), { letterSpacing: -0.5, lineSpacing: -30 }, RECT(0, false, FULL), mk('new_head', ty)));
      P.push(txt(k + '.oldhead', s.before.text, a0, b0, 'p.head-old', 0.7194, ty, 'Poppins-ExtraBold', lay.type.headlinePx.phone, hex(s.before.textColor), { letterSpacing: -0.5, lineSpacing: -30 }, RECT(0, false, FULL), mk('old_head', ty)));
      P.push(txt(k + '.footer', s.after.footer || 'FOOTER', a0, b0, 'p.footer', pc.footer.x, pc.footer.y, 'Inter-ExtraBold', pc.footer.size, hex(s.after.textColor), { letterSpacing: 0.3, opacity: 0.85 }, null, first ? entry(pc.footer.y) : null));
      if (s.chip !== undefined && s.chip < pc.chipCount) {
        const cxs = r4(pc.chipX0 + s.chip * pc.chipStep), pf = { x: r4(cxs - pc.selPill.width / 2), y: r4(pc.chipY - pc.selPill.height / 2), width: pc.selPill.width, height: pc.selPill.height };
        P.push(ovl(`${k}.selpill`, pf, C.colors.selPill, a0, b0, 'p.nav-sel-pill', RECT(100), first ? entry(yc(pf)) : null));
        P.push(txt(`${k}.seltext`, `\u25CF ${chipsList[s.chip]}`, a0, b0, 'p.nav-sel-text', cxs, pc.chipY, 'Inter-ExtraBold', pc.chipSize, C.colors.selText, {}, null, first ? entry(pc.chipY) : null));
      }
    }
    P.push(PS('p.nav_bar', pc.bar, C.colors.bar, 'p.nav-bar', RECT(100)), PS('p.cta_pill', pc.ctaPill, C.colors.pill, 'p.cta-pill', RECT(100)),
      PS('p.island', { x: 0.671, y: 0.481, width: 0.094, height: 0.016 }, '#050505', 'p.island', RECT(100)),
      PS('p.patch', SCR, tk.bezel.value, 'p.patch', RECT(17, true)),
      PS('p.bottom_pill', pc.bottomPill, '#151515', 'p.bottom-pill', RECT(100)),
      PT('p.time', '9:41', 'p.status-time', pc.time.x, pc.time.y, pc.time.size, '#FFFFFF'),
      PT('p.icons', pc.icons.text, 'p.status-icons', pc.icons.x, pc.icons.y, pc.icons.size, '#FFFFFF'),
      PT('p.brand', `\u25AA ${script.brand || 'BRAND'}`, 'p.brand', pc.brand.x, pc.brand.y, pc.brand.size, '#1A1816'),
      PT('p.cta', script.cta || 'Try it', 'p.cta-text', pc.cta.x, pc.cta.y, pc.cta.size, C.colors.pillText),
      PT('p.bottom', pc.bottomText.text, 'p.bottom-text', pc.bottomText.x, pc.bottomText.y, pc.bottomText.size, '#FFFFFF'));
    chipsList.slice(0, pc.chipCount).forEach((n, i) => P.push(PT(`p.chip${i + 1}`, `\u25CF ${n}`, `p.nav-chip${i + 1}`, r4(pc.chipX0 + i * pc.chipStep), pc.chipY, pc.chipSize, C.colors.chip)));
    P.push(...pieces('phone', t0p, geo.devices.phone, 'p', { x: 0.6, y: 0.66, width: 0.06, height: 0.0336 }, false));
  }
  // ------------------------------------------------------------------ titles, audio, captions
  const M = { projectId: '<projectId>', texts: [
    { key: 't.kicker', args: { content: script.kicker || 'Kicker', atSec: 0, durationSec: END, track: 'text', x: 0.5, y: 0.173, font: 'Barlow-SemiBold', fontSize: 19, color: tk.text_muted.value, alignment: 'center' } },
    { key: 't.headline', args: { content: script.headline || 'Headline', atSec: 0, durationSec: END, track: 'text', x: 0.5, y: 0.223, font: 'Barlow-Bold', fontSize: 39, color: tk.ink.value, alignment: 'center', strokeColor: tk.ink.value, strokeWidth: 2, letterSpacing: -1 } }],
    audio: sw.flatMap((s) => [{ kind: 'sound-effect', soundEffectId: 'Emotion/1758038400-Whoosh', atSec: s.t0 || 0.02, volume: 0.5 }, { kind: 'sound-effect', soundEffectId: 'Cues/1758038400-Menu Selection Click', atSec: s.sfx.tick, volume: 0.5 }]),
    captions: { style: { x: 0.5, y: 0.94, fontSize: 12, color: tk.text_muted.value }, note: 'a style change reaches the other captions but may miss one added later: check every caption' },
    title_animation: 'none: the title must be visible on the first frame' };
  const dense = (ops) => ops.map((o) => o);
  // compact the layers actually used across all three plans (a script without chips leaves holes; VN refuses a layer more than one above the highest in use)
  const usedAll = [...new Set([...G, ...D, ...P].map((o) => o.layer))].sort((x, y) => x - y), rank = new Map(usedAll.map((l, i) => [l, i]));
  for (const o of [...G, ...D, ...P]) { o.layer = rank.get(o.layer); const ar = o.create.args; if (ar.layer !== undefined) ar.layer = o.layer; }
  // two items on one layer must not overlap in time (VN refuses it): check before writing
  for (const [nm, list] of [['glow', G], ['desktop', D], ['phone', P]]) {
    const by = new Map();
    for (const o of list) { const ar = o.create.args, x = ar.overlays ? ar.overlays[0] : ar; (by.get(o.layer) || by.set(o.layer, []).get(o.layer)).push([x.atSec, x.atSec + x.durationSec, o.key]); }
    for (const [l, v] of by) { v.sort((p, q) => p[0] - q[0]); for (let i = 1; i < v.length; i++) if (v[i][0] < v[i - 1][1] - 1e-6) throw new Error(`${nm}: ${v[i - 1][2]} and ${v[i][2]} overlap on layer ${l}: give them different layer keys`); }
   
  }
  fs.mkdirSync(outDir, { recursive: true });
  wr(path.join(outDir, 'plan_glow.json'), { projectId: '<projectId>', note: 'glow, desktop and phone ops share one layer numbering: process them together in ascending layer order', ops: dense(G) });
  wr(path.join(outDir, 'plan_desktop.json'), { projectId: '<projectId>', note: 'glow, desktop and phone ops share one layer numbering: process them together in ascending layer order', ops: dense(D) });
  wr(path.join(outDir, 'plan_phone.json'), { projectId: '<projectId>', note: 'glow, desktop and phone ops share one layer numbering: process them together in ascending layer order', ops: dense(P) });
  wr(path.join(outDir, 'plan_misc.json'), M);
  const all = [...G, ...D, ...P], used = [...new Set(all.map((o) => o.layer))].sort((x, y) => x - y);
  console.log(`plan written to ${outDir}: ${G.length} glow, ${D.length} desktop, ${P.length} phone ops, ${M.audio.length} sound effects; layers 0-${used.at(-1)}`);
}

// ---------- check -------------------------------------------------------------
export function checkGeometry(sb, lay, geo) {
  const problems = [];
  for (const [name, d] of Object.entries(geo.devices)) {
    const dev = lay.devices[name];
    const half = dev.logoSizePx / 2;
    let prev = null;
    d.logo.forEach((k, i) => {
      const bx = k.x * FW, by = k.y * FH, rot = rad(k.rotation);
      const ext = half * (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)));
      if (bx - ext < dev.bounds[0] || bx + ext > dev.bounds[1])
        problems.push(`${name}: logo leaves the window at ${k.atSec}s (x ${bx.toFixed(0)}, bounds ${dev.bounds})`);
      const inEntry = d.entry && k.atSec < d.entry.endSec - 1e-6;
      if (inEntry) { prev = { bx, by, t: k.atSec }; return; }
      if (by + ext > dev.bounds[3]) problems.push(`${name}: logo below the window at ${k.atSec}s`);
      // rope length equals the fixed visible length (top point to bob)
      const r = d.rope[i];
      const topX = r.x * FW * 2 - bx, topY = r.y * FH * 2 - by;
      const len = Math.hypot(bx - topX, by - topY);
      if (Math.abs(len - dev.visibleLength) > 1.5) problems.push(`${name}: rope length ${len.toFixed(1)} at ${k.atSec}s, expected ${dev.visibleLength}`);
      if (prev) {
        const jump = Math.hypot(bx - prev.bx, by - prev.by), dt = k.atSec - prev.t;
        if (dt > 0 && dt < 0.2 && jump / dt > 2200) problems.push(`${name}: bob jumps ${jump.toFixed(0)} px in ${dt.toFixed(2)} s at ${k.atSec}s`);
      }
      prev = { bx, by, t: k.atSec };
    });
  }
  return problems;
}
function cmdCheck(a) {
  const sb = rd(a.storyboard), geo = rd(a.geometry), lay = rd(a.layout || path.join(PACK, 'layout/layout.json'));
  const p = checkGeometry(sb, lay, geo);
  if (p.length) { console.log(p.join('\n')); process.exitCode = 1; } else console.log('check: ok (logo inside the window, rope length constant, no jumps)');
}

// ---------- selftest ----------------------------------------------------------
function cmdSelftest() {
  const lay = rd(path.join(PACK, 'layout/layout.json'));
  const ex = path.join(PACK, 'example');
  const words = []; // synthetic narration: 3 words per swing, 0.35 s per word
  const script = rd(path.join(ex, 'script.json'));
  let t = 0.5;
  for (const sw of script.swings) {
    sw.say.split(/\s+/).forEach((w) => { words.push({ text: w, startSec: r4(t), endSec: r4(t + 0.3) }); t += 0.35; });
    t += Math.max(0, 1.3 - sw.say.split(/\s+/).length * 0.35);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pend-'));
  wr(path.join(tmp, 'words.json'), words);
  cmdStoryboard({ script: path.join(ex, 'script.json'), words: path.join(tmp, 'words.json'), out: path.join(tmp, 'sb.json') });
  cmdGeometry({ storyboard: path.join(tmp, 'sb.json'), out: path.join(tmp, 'geo.json') });
  const sb = rd(path.join(tmp, 'sb.json')), geo = rd(path.join(tmp, 'geo.json'));
  const problems = checkGeometry(sb, lay, geo);
  cmdPlan({ storyboard: path.join(tmp, 'sb.json'), geometry: path.join(tmp, 'geo.json'), script: path.join(ex, 'script.json'), out: path.join(tmp, 'plan') });
  // edge identity: the mask edge crosses the text line exactly where the rope does
  let worst = 0;
  for (const [name, dev] of Object.entries(lay.devices)) {
    for (const x of [dev.xRange[0], (dev.xRange[0] + dev.xRange[1]) / 2, dev.xRange[1]]) {
      const g = ropeAt(dev, x), box = { L0: dev.bounds[0], W0: dev.bounds[1] - dev.bounds[0] };
      for (const f of [leftMask, rightMask]) {
        const m = f(g.xe, box.L0, box.W0, g.rot, 60), rot = rad(m.rotation), cx = box.L0 + m.x * box.W0;
        const edge = f === leftMask ? cx + (m.width * box.W0) / (2 * Math.cos(rot)) : cx - (m.width * box.W0) / (2 * Math.cos(rot));
        if (m.width < 2) worst = Math.max(worst, Math.abs(edge - g.xe));
      }
    }
  }
  if (worst > 0.5) problems.push(`mask edge is ${worst.toFixed(2)} px off the rope line`);
  // script variants: a dark page that ends before the phone arrives, and no chips at all
  const variants = {
    'dark-before-phone': (sc) => { sc.swings[0].after.tone = 'dark'; sc.phoneFrom = sc.swings.at(-1).id; },
    'no-chips': (sc) => { for (const w of sc.swings) delete w.chip; },
  };
  for (const [name, edit] of Object.entries(variants)) {
    try {
      const sc = rd(path.join(ex, 'script.json')); edit(sc);
      wr(path.join(tmp, `${name}.json`), sc);
      cmdStoryboard({ script: path.join(tmp, `${name}.json`), words: path.join(tmp, 'words.json'), out: path.join(tmp, `${name}.sb.json`) });
      cmdGeometry({ storyboard: path.join(tmp, `${name}.sb.json`), out: path.join(tmp, `${name}.geo.json`) });
      cmdPlan({ storyboard: path.join(tmp, `${name}.sb.json`), geometry: path.join(tmp, `${name}.geo.json`), script: path.join(tmp, `${name}.json`), out: path.join(tmp, `${name}.plan`) });
      const layers = [...new Set(['glow', 'desktop', 'phone'].flatMap((n) => rd(path.join(tmp, `${name}.plan`, `plan_${n}.json`)).ops.map((o) => o.layer)))].sort((a, b) => a - b);
      layers.forEach((l, i) => { if (l !== i) problems.push(`${name}: layers are not dense (${l} at position ${i})`); });
    } catch (e) { problems.push(`${name}: ${e.message}`); }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  if (problems.length) { console.log(problems.join('\n')); process.exitCode = 1; }
  else console.log(`selftest: ok (mask edge error ${worst.toFixed(3)} px)`);
}

// ---------- cli ---------------------------------------------------------------
const [cmd, ...rest] = process.argv.slice(2);
const args = {};
for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) args[rest[i].slice(2)] = rest[i + 1]?.startsWith('--') || rest[i + 1] === undefined ? true : rest[++i];
const cmds = { words: cmdWords, storyboard: cmdStoryboard, geometry: cmdGeometry, plan: cmdPlan, check: cmdCheck, selftest: cmdSelftest };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!cmds[cmd]) { console.log('usage: node pendulum-engine.mjs <words|storyboard|geometry|plan|check|selftest> [--option value]'); process.exit(cmd ? 2 : 0); }
  try { cmds[cmd](args); } catch (e) { console.error(`error: ${e.message}`); process.exit(1); }
}
