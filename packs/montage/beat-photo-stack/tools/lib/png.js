'use strict';
// Minimal PNG reader and writer on Node's built-in zlib. No dependencies.
// decode: 8 or 16 bit gray, gray+alpha, RGB, RGBA and palette images, not interlaced. Returns { width, height, channels, data }
//         where data holds 8-bit samples (16-bit samples keep their high byte) and channels is 1, 2, 3 or 4.
// encode: 8-bit gray (1), RGB (3) or RGBA (4).
const zlib = require('zlib');

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encode(width, height, channels, data) {
  const colorType = { 1: 0, 3: 2, 4: 6 }[channels];
  if (colorType === undefined) throw new Error('png.encode: channels must be 1, 3 or 4');
  if (data.length !== width * height * channels) throw new Error('png.encode: wrong data length');
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = colorType; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = width * channels;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type 0 (none)
    Buffer.from(data.buffer, data.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

function decode(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIG)) throw new Error('not a PNG file');
  let pos = 8, width = 0, height = 0, depth = 0, ctype = 0, interlace = 0, plte = null, trns = null;
  const idat = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('latin1', pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { width = body.readUInt32BE(0); height = body.readUInt32BE(4); depth = body[8]; ctype = body[9]; interlace = body[12]; }
    else if (type === 'PLTE') plte = body;
    else if (type === 'tRNS') trns = body;
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (interlace) throw new Error('interlaced PNG is not supported');
  if (depth !== 8 && depth !== 16) throw new Error('PNG bit depth ' + depth + ' is not supported (use 8 or 16)');
  const samples = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  if (!samples) throw new Error('unknown PNG colour type ' + ctype);
  const bpp = samples * (depth / 8);
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const img = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const dst = img.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? img.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? dst[i - bpp] : 0, b = prev ? prev[i] : 0, c = prev && i >= bpp ? prev[i - bpp] : 0;
      let v = src[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else if (f !== 0) throw new Error('bad PNG filter ' + f);
      dst[i] = v & 255;
    }
  }
  let channels = samples, data = img;
  if (depth === 16) { data = Buffer.alloc(width * height * samples); for (let i = 0; i < data.length; i++) data[i] = img[i * 2]; }
  if (ctype === 3) {
    if (!plte) throw new Error('palette PNG without PLTE');
    const out = Buffer.alloc(width * height * (trns ? 4 : 3));
    for (let i = 0; i < width * height; i++) {
      const k = data[i];
      out[i * (trns ? 4 : 3)] = plte[k * 3]; out[i * (trns ? 4 : 3) + 1] = plte[k * 3 + 1]; out[i * (trns ? 4 : 3) + 2] = plte[k * 3 + 2];
      if (trns) out[i * 4 + 3] = k < trns.length ? trns[k] : 255;
    }
    data = out; channels = trns ? 4 : 3;
  }
  return { width, height, channels, data };
}

// brightness of one pixel as the mean of R, G and B (gray images: the gray value)
function pixelMean(img, x, y) {
  const o = (y * img.width + x) * img.channels, d = img.data;
  return img.channels >= 3 ? (d[o] + d[o + 1] + d[o + 2]) / 3 : d[o];
}
// red channel of one pixel (gray images: the gray value)
function pixelRed(img, x, y) { return img.data[(y * img.width + x) * img.channels]; }

module.exports = { encode, decode, pixelMean, pixelRed };
