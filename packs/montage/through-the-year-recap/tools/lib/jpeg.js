'use strict';
// Size and EXIF of a JPEG or PNG file without decoding it. No dependencies.
const fs = require('fs');

function tiff(buf, base) { // base = offset of the TIFF header; returns { orient, dateOriginal, dateTime }
  const le = buf.toString('latin1', base, base + 2) === 'II';
  const u16 = o => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const u32 = o => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const out = {};
  const ascii = (o, cnt) => { const p = cnt > 4 ? base + u32(o + 8) : o + 8; return buf.toString('latin1', p, p + cnt).replace(/\0.*$/, '').trim(); };
  const ifd = (off, onTag) => {
    if (off <= 0 || base + off + 2 > buf.length) return;
    const n = u16(base + off);
    for (let i = 0; i < n; i++) {
      const o = base + off + 2 + i * 12;
      if (o + 12 > buf.length) return;
      onTag(u16(o), o);
    }
  };
  let exifIfd = 0;
  ifd(u32(base + 4), (tag, o) => {
    if (tag === 0x0112) out.orient = u16(o + 8);
    else if (tag === 0x0132) out.dateTime = ascii(o, u32(o + 4));
    else if (tag === 0x8769) exifIfd = u32(o + 8);
  });
  if (exifIfd) ifd(exifIfd, (tag, o) => { if (tag === 0x9003) out.dateOriginal = ascii(o, u32(o + 4)); });
  return out;
}

// { type: 'jpeg'|'png', width, height, orient, exif } ; orient is 1 when there is none, exif is DateTimeOriginal, else DateTime, else ''
function info(file) {
  const buf = fs.readFileSync(file);
  if (buf.length > 24 && buf.toString('latin1', 1, 4) === 'PNG') {
    return { type: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), orient: 1, exif: '' };
  }
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('not a JPEG or PNG file');
  let pos = 2, width = 0, height = 0, ex = {};
  while (pos + 4 < buf.length) {
    if (buf[pos] !== 0xff) { pos++; continue; }
    const m = buf[pos + 1];
    if (m === 0xff) { pos++; continue; }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { pos += 2; continue; }
    const len = buf.readUInt16BE(pos + 2);
    if (m === 0xe1 && buf.toString('latin1', pos + 4, pos + 10) === 'Exif\0\0') { try { ex = tiff(buf, pos + 10); } catch (e) { ex = {}; } }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { height = buf.readUInt16BE(pos + 5); width = buf.readUInt16BE(pos + 7); break; }
    if (m === 0xda) break;
    pos += 2 + len;
  }
  return { type: 'jpeg', width, height, orient: ex.orient || 1, exif: ex.dateOriginal || ex.dateTime || '' };
}

module.exports = { info };
