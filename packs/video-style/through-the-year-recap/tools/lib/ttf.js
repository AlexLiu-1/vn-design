'use strict';
// Minimal TrueType reader: turns a string into glyph outlines. No dependencies.
// Supports .ttf (glyf outlines, including composite glyphs) and the first font of a .ttc. cmap formats 4 and 12.
// Not supported: .otf files with CFF outlines ("OTTO"); use the .ttf of the font (Poppins ExtraBold ships as .ttf).
// Layout is the plain advance width of each glyph: no kerning, no ligatures, like GraphicsPath.AddString.
const fs = require('fs');

function load(file) {
  const buf = fs.readFileSync(file);
  let base = 0;
  const sig = buf.toString('latin1', 0, 4);
  if (sig === 'OTTO') throw new Error('this font has CFF outlines (.otf); pass the .ttf (TrueType) file of the font');
  if (sig === 'ttcf') base = buf.readUInt32BE(12);
  else if (!(sig === '\u0000\u0001\u0000\u0000' || sig === 'true')) throw new Error('not a TrueType font file');
  const n = buf.readUInt16BE(base + 4), tab = {};
  for (let i = 0; i < n; i++) {
    const o = base + 12 + i * 16;
    tab[buf.toString('latin1', o, o + 4)] = { off: buf.readUInt32BE(o + 8), len: buf.readUInt32BE(o + 12) };
  }
  for (const t of ['head', 'maxp', 'hhea', 'hmtx', 'cmap', 'loca', 'glyf']) if (!tab[t]) throw new Error('font has no ' + t + ' table (only TrueType outlines are supported)');
  const head = tab.head.off;
  const font = {
    buf, tab,
    upm: buf.readUInt16BE(head + 18),
    locaLong: buf.readInt16BE(head + 50) === 1,
    numGlyphs: buf.readUInt16BE(tab.maxp.off + 4),
    numHM: buf.readUInt16BE(tab.hhea.off + 34),
    cmapSub: pickCmap(buf, tab.cmap.off),
    cache: new Map()
  };
  return font;
}

function pickCmap(buf, off) {
  const n = buf.readUInt16BE(off + 2);
  let best = null, bestScore = -1;
  for (let i = 0; i < n; i++) {
    const pid = buf.readUInt16BE(off + 4 + i * 8), eid = buf.readUInt16BE(off + 6 + i * 8), so = off + buf.readUInt32BE(off + 8 + i * 8);
    const fmt = buf.readUInt16BE(so);
    if (fmt !== 4 && fmt !== 12) continue;
    const score = (pid === 3 && eid === 10 ? 4 : pid === 3 && eid === 1 ? 3 : pid === 0 ? 2 : 1);
    if (score > bestScore) { bestScore = score; best = { off: so, fmt }; }
  }
  if (!best) throw new Error('font has no usable Unicode cmap');
  return best;
}

function glyphIndex(font, cp) {
  const { buf } = font, { off, fmt } = font.cmapSub;
  if (fmt === 12) {
    const ng = buf.readUInt32BE(off + 12);
    for (let i = 0; i < ng; i++) {
      const o = off + 16 + i * 12, s = buf.readUInt32BE(o), e = buf.readUInt32BE(o + 4);
      if (cp >= s && cp <= e) return buf.readUInt32BE(o + 8) + (cp - s);
    }
    return 0;
  }
  const segX2 = buf.readUInt16BE(off + 6), seg = segX2 / 2;
  const endO = off + 14, startO = endO + segX2 + 2, deltaO = startO + segX2, rangeO = deltaO + segX2;
  for (let i = 0; i < seg; i++) {
    const end = buf.readUInt16BE(endO + i * 2);
    if (cp > end) continue;
    const start = buf.readUInt16BE(startO + i * 2);
    if (cp < start) return 0;
    const delta = buf.readInt16BE(deltaO + i * 2), ro = buf.readUInt16BE(rangeO + i * 2);
    if (ro === 0) return (cp + delta) & 0xffff;
    const g = buf.readUInt16BE(rangeO + i * 2 + ro + (cp - start) * 2);
    return g === 0 ? 0 : (g + delta) & 0xffff;
  }
  return 0;
}

function advance(font, gid) {
  const { buf, tab } = font;
  const i = Math.min(gid, font.numHM - 1);
  return buf.readUInt16BE(tab.hmtx.off + i * 4);
}

// contours of one glyph in font units, y up: each contour is a list of { x, y, on }
function glyphContours(font, gid, depth = 0) {
  if (font.cache.has(gid)) return font.cache.get(gid);
  const { buf, tab } = font;
  const lo = font.locaLong ? buf.readUInt32BE(tab.loca.off + gid * 4) : buf.readUInt16BE(tab.loca.off + gid * 2) * 2;
  const hi = font.locaLong ? buf.readUInt32BE(tab.loca.off + gid * 4 + 4) : buf.readUInt16BE(tab.loca.off + gid * 2 + 2) * 2;
  let out = [];
  if (hi > lo) {
    let p = tab.glyf.off + lo;
    const nc = buf.readInt16BE(p); p += 10;
    if (nc >= 0) {
      const ends = []; for (let i = 0; i < nc; i++) { ends.push(buf.readUInt16BE(p)); p += 2; }
      const npts = nc ? ends[nc - 1] + 1 : 0;
      p += 2 + buf.readUInt16BE(p); // skip instructions
      const flags = [];
      while (flags.length < npts) { const f = buf[p++]; flags.push(f); if (f & 8) { let r = buf[p++]; while (r-- > 0) flags.push(f); } }
      const xs = [], ys = [];
      let v = 0;
      for (let i = 0; i < npts; i++) { const f = flags[i]; if (f & 2) { const d = buf[p++]; v += f & 16 ? d : -d; } else if (!(f & 16)) { v += buf.readInt16BE(p); p += 2; } xs.push(v); }
      v = 0;
      for (let i = 0; i < npts; i++) { const f = flags[i]; if (f & 4) { const d = buf[p++]; v += f & 32 ? d : -d; } else if (!(f & 32)) { v += buf.readInt16BE(p); p += 2; } ys.push(v); }
      let s = 0;
      for (const e of ends) { const c = []; for (let i = s; i <= e; i++) c.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 1) }); out.push(c); s = e + 1; }
    } else if (depth < 6) {
      let more = true;
      while (more) {
        const fl = buf.readUInt16BE(p), gi = buf.readUInt16BE(p + 2); p += 4;
        let dx = 0, dy = 0;
        if (fl & 1) { if (fl & 2) { dx = buf.readInt16BE(p); dy = buf.readInt16BE(p + 2); } p += 4; } else { if (fl & 2) { dx = buf.readInt8(p); dy = buf.readInt8(p + 1); } p += 2; }
        let a = 1, b = 0, c = 0, d = 1;
        const f2 = i => buf.readInt16BE(p + i * 2) / 16384;
        if (fl & 8) { a = d = f2(0); p += 2; } else if (fl & 0x40) { a = f2(0); d = f2(1); p += 4; } else if (fl & 0x80) { a = f2(0); b = f2(1); c = f2(2); d = f2(3); p += 8; }
        for (const cont of glyphContours(font, gi, depth + 1)) out.push(cont.map(q => ({ x: a * q.x + c * q.y + dx, y: b * q.x + d * q.y + dy, on: q.on })));
        more = !!(fl & 0x20);
      }
    }
  }
  font.cache.set(gid, out);
  return out;
}

// a TrueType contour -> closed path of segments: { x, y } start, then { type: 'L', x, y } or { type: 'Q', cx, cy, x, y }
function contourToPath(pts) {
  if (pts.length < 2) return null;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true });
  let startIdx = pts.findIndex(q => q.on), start;
  let seq;
  if (startIdx >= 0) { start = pts[startIdx]; seq = pts.slice(startIdx + 1).concat(pts.slice(0, startIdx + 1)); }
  else { start = mid(pts[0], pts[pts.length - 1]); seq = pts.slice(); seq.push(start); }
  const segs = [];
  let off = null;
  for (const q of seq) {
    if (q.on) { if (off) { segs.push({ type: 'Q', cx: off.x, cy: off.y, x: q.x, y: q.y }); off = null; } else segs.push({ type: 'L', x: q.x, y: q.y }); }
    else { if (off) { const m = mid(off, q); segs.push({ type: 'Q', cx: off.x, cy: off.y, x: m.x, y: m.y }); } off = q; }
  }
  if (off) segs.push({ type: 'Q', cx: off.x, cy: off.y, x: start.x, y: start.y });
  return { x: start.x, y: start.y, segs };
}

// the string as paths at emSize pixels, origin at the left end of the baseline, y down
function textPaths(font, text, emSize) {
  const k = emSize / font.upm, paths = [];
  let pen = 0;
  for (const ch of String(text)) {
    const gid = glyphIndex(font, ch.codePointAt(0));
    for (const c of glyphContours(font, gid)) {
      const p = contourToPath(c);
      if (!p) continue;
      const T = (x, y) => [(x + 0) * k + pen, -y * k];
      const [sx, sy] = T(p.x, p.y);
      paths.push({ x: sx, y: sy, segs: p.segs.map(s => {
        const [x, y] = T(s.x, s.y);
        if (s.type === 'L') return { type: 'L', x, y };
        const [cx, cy] = T(s.cx, s.cy);
        return { type: 'Q', cx, cy, x, y };
      }) });
    }
    pen += advance(font, gid) * k;
  }
  return paths;
}

function familyName(font) {
  const { buf, tab } = font;
  if (!tab.name) return 'unknown';
  const off = tab.name.off, n = buf.readUInt16BE(off + 2), so = off + buf.readUInt16BE(off + 4);
  let best = null;
  for (let i = 0; i < n; i++) {
    const o = off + 6 + i * 12, pid = buf.readUInt16BE(o), eid = buf.readUInt16BE(o + 2), id = buf.readUInt16BE(o + 6), len = buf.readUInt16BE(o + 8), so2 = so + buf.readUInt16BE(o + 10);
    if (id !== 1) continue;
    if (pid === 3 || pid === 0) { const b = Buffer.from(buf.subarray(so2, so2 + len)); for (let k = 0; k + 1 < b.length; k += 2) { const a = b[k]; b[k] = b[k + 1]; b[k + 1] = a; } return b.toString('utf16le'); }
    if (!best) best = buf.toString('latin1', so2, so2 + len);
  }
  return best || 'unknown';
}

module.exports = { load, textPaths, familyName };
