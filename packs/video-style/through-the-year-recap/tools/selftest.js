#!/usr/bin/env node
// Self-test of the Node tools of this pack. Runs every tool end to end in a temporary folder and checks the results.
//   node selftest.js [--font <a .ttf font file>]      (a system font is looked for when --font is not given)
// The matte, roll and scan_matte checks need a TrueType font; the photo and sheet checks need ffmpeg (on PATH or FF=...).
// What cannot be checked here is skipped and reported. Exit code 0 = everything that ran passed. The same on Windows and macOS.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { parse } = require('./lib/args');
const png = require('./lib/png');

const a = parse(process.argv.slice(2));
let fails = 0, skipped = 0;
const ok = (name, cond, extra = '') => { if (cond) console.log('  ok   ' + name); else { fails++; console.log('  FAIL ' + name + (extra ? '  ' + extra : '')); } };
const skip = (name, why) => { skipped++; console.log('  skip ' + name + ' (' + why + ')'); };
const node = (script, args) => execFileSync(process.execPath, [path.join(__dirname, script), ...args], { encoding: 'utf8' });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'recap-selftest-'));
const T = p => path.join(tmp, p);

console.log('png codec');
{
  const px = Buffer.alloc(4 * 3 * 4); for (let i = 0; i < px.length; i++) px[i] = (i * 37) & 255;
  const back = png.decode(png.encode(4, 3, 4, px));
  ok('encode then decode gives the same pixels', back.width === 4 && back.height === 3 && back.channels === 4 && back.data.equals(px));
}

console.log('year mattes');
const fonts = [a.get('font'), '/System/Library/Fonts/Supplemental/Arial Bold.ttf', 'C:\\Windows\\Fonts\\arialbd.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'];
const font = fonts.find(f => f && f !== true && fs.existsSync(f));
if (!font) skip('make_matte, make_zoom_matte, scan_matte, make_roll', 'no .ttf font found; pass --font <file>');
else {
  console.log('  font: ' + font);
  const line = node('make_matte.js', ['--out', T('matte.png'), '--font', font]).trim();
  const m = line.match(/w%=([\d.]+) h%=([\d.]+) cy%=([\d.]+)/);
  ok('make_matte: digits 83 % wide, centred at 52 %', m && Math.abs(m[1] - 83) < 0.6 && Math.abs(m[3] - 52) < 0.6, line);
  const img = png.decode(fs.readFileSync(T('matte.png')));
  ok('make_matte: a 1920x1080 picture', img.width === 1920 && img.height === 1080);
  const scan = node('scan_matte.js', [T('matte.png')]);
  ok('scan_matte: finds the digits and the third base bar', /vertical extent: top=\d+ bottom=\d+/.test(scan) && /third run/.test(scan) && /base bar/.test(scan), scan);
  node('make_zoom_matte.js', ['--out', T('zoom.png'), '--font', font, '--px', '0.58', '--py', '0.70', '--s', '4.66203']);
  const z = png.decode(fs.readFileSync(T('zoom.png')));
  let white = 0; for (let i = 0; i < z.width * z.height; i += 7) if (z.data[i * 4] > 128) white++;
  ok('make_zoom_matte: a 1920x1080 picture with white and black areas', z.width === 1920 && white > 1000 && white < (z.width * z.height) / 7 - 1000);
  const rl = node('make_roll.js', ['--out-dir', T('roll'), '--font', font]).trim();
  const frames = fs.readdirSync(T('roll')).filter(n => /^f\d{3}\.png$/.test(n));
  ok('make_roll: 72 frames', frames.length === 72, rl);
  const lastRoll = png.decode(fs.readFileSync(T('roll/f071.png')));
  ok('make_roll: the last frame is identical to the static matte', lastRoll.data.equals(img.data));
}

console.log('photo workflow');
const ffBin = process.env.FF || 'ffmpeg';
const hasFF = !spawnSync(ffBin, ['-version']).error;
if (!hasFF) skip('scan_photos, photo_sheets, make_photo_composites, make_sheets', 'ffmpeg not found');
else {
  fs.mkdirSync(T('photos'));
  // two synthetic JPEGs; the first gets an EXIF block (orientation 6, DateTimeOriginal 2021:07:04 10:20:30, DateTime 2024:01:02 03:04:05)
  for (const [n, w, h] of [['a.jpg', 640, 360], ['b.jpg', 360, 640]]) {
    spawnSync(ffBin, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc=size=${w}x${h}:rate=1`, '-frames:v', '1', T('photos/' + n)]);
  }
  const jp = fs.readFileSync(T('photos/a.jpg'));
  const e = (f, ...v) => { const b = Buffer.alloc(f === 'H' ? 2 : 4); (f === 'H' ? b.writeUInt16BE : b.writeUInt32BE).call(b, v[0], 0); return b; };
  const dto = Buffer.from('2021:07:04 10:20:30\0'), dt = Buffer.from('2024:01:02 03:04:05\0');
  const ifd0 = 8, n0 = 3, dtOff = ifd0 + 2 + n0 * 12 + 4, exIfd = dtOff + 20, dtoOff = exIfd + 2 + 12 + 4;
  const ent = (tag, type, count, val) => Buffer.concat([e('H', tag), e('H', type), e('I', count), val]);
  const tiff = Buffer.concat([Buffer.from('MM'), e('H', 42), e('I', 8), e('H', n0),
    ent(0x0112, 3, 1, Buffer.concat([e('H', 6), Buffer.alloc(2)])), ent(0x0132, 2, 20, e('I', dtOff)), ent(0x8769, 4, 1, e('I', exIfd)), e('I', 0), dt,
    e('H', 1), ent(0x9003, 2, 20, e('I', dtoOff)), e('I', 0), dto]);
  const payload = Buffer.concat([Buffer.from('Exif\0\0'), tiff]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), e('H', payload.length + 2), payload]);
  fs.writeFileSync(T('photos/a.jpg'), Buffer.concat([jp.subarray(0, 2), app1, jp.subarray(2)]));

  node('scan_photos.js', ['--dir', T('photos'), '--out', T('scan.json')]);
  const rows = JSON.parse(fs.readFileSync(T('scan.json'), 'utf8'));
  ok('scan_photos: 2 rows with size', rows.length === 2 && rows[0].w === 640 && rows[0].h === 360 && rows[1].w === 360, JSON.stringify(rows));
  ok('scan_photos: EXIF orientation and the original date are read', rows[0].orient === 6 && rows[0].exif === '2021:07:04 10:20:30' && rows[1].orient === 1 && rows[1].exif === '', JSON.stringify(rows));
  node('sort_photos.js', [T('scan.json'), T('sorted.json')]);
  const sorted = JSON.parse(fs.readFileSync(T('sorted.json'), 'utf8'));
  ok('sort_photos: the photo with EXIF date is first and numbered', sorted.length === 2 && sorted[0].name === 'a.jpg' && sorted[0].idx === 1);
  node('photo_sheets.js', ['--dir', T('photos'), '--json', T('sorted.json'), '--out-dir', T('psheets')]);
  ok('photo_sheets: sheet_01.jpg written', fs.existsSync(T('psheets/sheet_01.jpg')) && fs.statSync(T('psheets/sheet_01.jpg')).size > 2000);
  fs.writeFileSync(T('picks.json'), JSON.stringify({ rows: [{ order: 0, name: 'a.jpg', orient: 6 }, { order: 1, name: 'b.jpg', orient: 1 }] }));
  node('make_photo_composites.js', ['--dir', T('photos'), '--picks', T('picks.json'), '--out-dir', T('comp')]);
  const size = f => spawnSync(ffBin, ['-hide_banner', '-i', f], { encoding: 'utf8' }).stderr.match(/, (\d+)x(\d+)/);
  const s0 = size(T('comp/p00.jpg')), s1 = size(T('comp/p01.jpg'));
  ok('make_photo_composites: p00.jpg and p01.jpg are 1920x1080', s0 && s1 && s0[1] === '1920' && s0[2] === '1080' && s1[1] === '1920' && s1[2] === '1080');
  fs.mkdirSync(T('th'));
  for (const [i, n] of ['a.jpg', 'b.jpg'].entries()) spawnSync(ffBin, ['-v', 'error', '-y', '-i', T('photos/' + n), '-vf', 'scale=-2:200', T(`th/${String(i).padStart(3, '0')}.jpg`)]);
  node('make_sheets.js', ['--th-dir', T('th'), '--out-dir', T('sheets')]);
  const sh = png.decode(fs.readFileSync(T('sheets/sheet0.png')));
  ok('make_sheets: sheet0.png is 12 x 120 wide and 200 high', sh.width === 1440 && sh.height === 200);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${fails ? 'FAILED: ' + fails : 'all passed'}${skipped ? ' (skipped: ' + skipped + ')' : ''}`);
process.exit(fails ? 1 : 0);
