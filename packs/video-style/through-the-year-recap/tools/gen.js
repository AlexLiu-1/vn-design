// gen.js - build the add_clips lists (4 batches of at most 16) for the fast-cut project.
//   node gen.js <slices-folder> <moments> [--period 0.3859] [--cuts N] [--total 36.135] [--open 12.4] [--out clips.json]
//     <slices-folder>  the OUT folder of make_slices.sh / make_child_slices.sh (A_open_*.mp4, Z_end_*.mp4, M_<index>.mp4)
//     <moments>        comma-separated clip indexes, in the order the cuts should appear (the same indexes you gave to MOMENTS=)
//     --period         beat period of the music in seconds (eighth note, e.g. 0.3859). Every cut then lasts round(30*(open+(k+1)P)) - round(30*(open+kP)) frames
//                      (11 or 12), the number of cuts is round((total - open - 1.4) / P) unless --cuts is given, the last shot absorbs the rest.
//                      Without --period: the sample's pattern, 59 cuts of 11 or 12 frames (21 x 12 + 38 x 11).
//     --cuts           number of fast cuts (default: see above)
//     --total          total length in seconds (default 36.135)   --open  length of the opening shot (default 12.4)
//   If there are fewer moments than cuts the list is walked again, rotated by half, using 1.6 s into each slice instead of 0.2 s
//   (make_slices.sh makes 2.6 s slices for that). With enough moments every cut uses a different clip.
//   Prints the batches to stdout (paste each as the "clips" argument of add_clips) and writes the whole list to --out (default clips.json).
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const opt = {};
const pos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) { opt[args[i].slice(2)] = args[++i]; } else pos.push(args[i]);
}
if (pos.length < 2) { console.error('usage: node gen.js <slices-folder> <moments comma list> [--period P] [--cuts N] [--total T] [--open S] [--out file]'); process.exit(2); }
const dir = path.resolve(pos[0]);
const moments = pos[1].split(',').map(s => s.trim()).filter(Boolean).map(Number);
const total = +(opt.total || 36.135), open = +(opt.open || 12.4), P = opt.period ? +opt.period : 0;
const files = fs.readdirSync(dir);
const find = re => { const f = files.find(x => re.test(x)); if (!f) { console.error('missing file in ' + dir + ' matching ' + re); process.exit(2); } return path.join(dir, f); };
const mFile = id => { const f = files.find(x => { const m = x.match(/^M_(\d+)\.mp4$/); return m && +m[1] === id; }); if (!f) { console.error('missing slice for moment ' + id); process.exit(2); } return path.join(dir, f); };
const nCuts = opt.cuts ? +opt.cuts : (P ? Math.round((total - open - 1.4) / P) : 59);
const framesOf = k => P
  ? Math.round(30 * (open + (k + 1) * P)) - Math.round(30 * (open + k * P))
  : ((Math.floor((k + 1) * 21 / 59) > Math.floor(k * 21 / 59)) ? 12 : 11);
const clips = [{ path: find(/^A_open_.*\.mp4$/) }];
let frames = 0, n12 = 0;
for (let k = 0; k < nCuts; k++) {
  const pass = Math.floor(k / moments.length);
  const idx = k % moments.length;
  const rot = pass === 0 ? 0 : Math.ceil(moments.length / 2) * pass;
  const id = moments[(idx + rot) % moments.length];
  const f = framesOf(k);
  if (f === 12) n12++;
  frames += f;
  const off = pass === 0 ? 0.2 : 1.6;
  clips.push({ path: mFile(id), trimStartSec: off, trimEndSec: +(off + f / 30).toFixed(4) });
}
const endAt = Math.round(30 * open + frames) / 30;
const endLen = +(total - endAt).toFixed(3);
if (endLen < 0.3) { console.error('warning: the last shot would be only ' + endLen + ' s; use fewer cuts (--cuts)'); }
clips.push({ path: find(/^Z_end_.*\.mp4$/), durationSec: endLen });
console.error('cuts ' + nCuts + ' (12-frame cuts: ' + n12 + '), fast section ends at ' + endAt.toFixed(3) + ' s, last shot ' + endLen + ' s, total ' + (endAt + endLen).toFixed(3) + ' s, clips ' + clips.length);
fs.writeFileSync(opt.out || 'clips.json', JSON.stringify(clips));
for (let i = 0; i < clips.length; i += 16) console.log('BATCH' + (i / 16) + ' ' + clips.slice(i, i + 16).length + '\n' + JSON.stringify(clips.slice(i, i + 16)));
