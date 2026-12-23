// beat_cut_check.js - are the cuts locked to the music? (local, nothing uploaded)
// 1) ffmpeg -i video.mp4 -vn -ac 1 -ar 22050 -f s16le audio.raw
// 2) cuts.json = JSON array of cut times in seconds (from VN detect_scenes, or computed from the clip list)
// 3) node beat_cut_check.js audio.raw cuts.json
// It builds an onset envelope (10 ms hop), prints the music tempo (autocorrelation), the mean onset strength around the
// cuts (a peak near 0-100 ms = cuts follow the beat; flat = not locked), the lag of each cut to the nearest onset and how
// it drifts over the section. The 12.4-34.8 s window below is the fast-cut section: edit A and B for other timelines.
// Limits: an onset detector, not a beat tracker; cut times from scene detection have 1-frame (33 ms) resolution.
const fs = require('fs');
const buf = fs.readFileSync(process.argv[2]);
const SR = 22050, N = 1024, HOP = 220; // hop = 10 ms
const x = new Float32Array(buf.length / 2);
for (let i = 0; i < x.length; i++) x[i] = buf.readInt16LE(i * 2) / 32768;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = i + k + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}
const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
const nFrames = Math.floor((x.length - N) / HOP);
const lo = Math.floor(30 / (SR / N)), hi = Math.floor(8000 / (SR / N)); // 30 Hz - 8 kHz
let prev = null; const flux = new Float32Array(nFrames);
for (let f = 0; f < nFrames; f++) {
  const re = new Float32Array(N), im = new Float32Array(N);
  for (let i = 0; i < N; i++) re[i] = x[f * HOP + i] * win[i];
  fft(re, im);
  const mag = new Float32Array(hi - lo);
  for (let k = lo; k < hi; k++) mag[k - lo] = Math.log(1 + 100 * Math.hypot(re[k], im[k]));
  if (prev) { let s = 0; for (let k = 0; k < mag.length; k++) s += Math.max(0, mag[k] - prev[k]); flux[f] = s; }
  prev = mag;
}
// frame f centre time = (f*HOP + N/2)/SR ; shift so onset is at frame start
const t0 = (N / 2) / SR;
const tOf = f => f * HOP / SR + t0;
// normalise: subtract local mean (1 s window), clip at 0
const env = new Float32Array(nFrames);
for (let f = 0; f < nFrames; f++) {
  let s = 0, c = 0;
  for (let k = Math.max(0, f - 50); k <= Math.min(nFrames - 1, f + 50); k++) { s += flux[k]; c++; }
  env[f] = Math.max(0, flux[f] - s / c);
}
const sd = Math.sqrt(env.reduce((a, b) => a + b * b, 0) / nFrames);
for (let f = 0; f < nFrames; f++) env[f] /= sd;

const cuts = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')); // seconds
const A = 12.4, B = 34.8;
const fa = Math.round((A - t0) * 100), fb = Math.round((B - t0) * 100);

// 1) tempo from autocorrelation of env inside the fast-cut section
const seg = env.slice(fa, fb); const m = seg.reduce((a, b) => a + b, 0) / seg.length;
const ac = [];
for (let lag = 20; lag <= 120; lag++) { // 0.2 .. 1.2 s
  let s = 0; for (let i = 0; i + lag < seg.length; i++) s += (seg[i] - m) * (seg[i + lag] - m);
  ac.push([lag * 0.01, s / (seg.length - lag)]);
}
const top = ac.map((v, i) => [v[0], v[1], i]).filter(v => v[2] > 0 && v[2] < ac.length - 1 && v[1] > ac[v[2] - 1][1] && v[1] > ac[v[2] + 1][1]).sort((a, b) => b[1] - a[1]).slice(0, 6);
console.log('autocorr peaks (period s, strength, bpm):');
top.forEach(v => console.log('  ', v[0].toFixed(2), v[1].toFixed(3), (60 / v[0]).toFixed(1)));

// 2) mean onset envelope around each cut (offset -300..+300 ms)
const prof = new Float32Array(61);
let used = 0;
for (const c of cuts) {
  const fc = Math.round((c - t0) * 100);
  if (fc - 30 < 0 || fc + 30 >= nFrames) continue;
  for (let o = -30; o <= 30; o++) prof[o + 30] += env[fc + o];
  used++;
}
console.log('cuts used:', used);
console.log('mean onset strength vs offset (ms): ');
let line = '';
for (let o = -30; o <= 30; o += 2) line += `${o * 10}:${(prof[o + 30] / used).toFixed(2)}  `;
console.log(line);
let best = -1, bi = 0; for (let o = 0; o <= 60; o++) if (prof[o] > best) { best = prof[o]; bi = o - 30; }
const base = prof.reduce((a, b) => a + b, 0) / prof.length / used;
console.log(`peak offset ${bi * 10} ms strength ${(best / used).toFixed(2)}; average over window ${base.toFixed(2)}`);

// 3) distance from each cut to the nearest strong onset (peak > 1.0 sd) vs shifted cuts (null)
const peaks = [];
for (let f = 2; f < nFrames - 2; f++) if (env[f] > 1.0 && env[f] >= env[f - 1] && env[f] > env[f + 1]) peaks.push(tOf(f));
function meanNear(shift) {
  let s = 0, n = 0;
  for (const c of cuts) {
    const tt = c + shift; let d = 9;
    for (const p of peaks) { const dd = Math.abs(p - tt); if (dd < d) d = dd; }
    s += d; n++;
  }
  return s / n;
}
const real = meanNear(0);
const nulls = []; for (let s = -0.18; s <= 0.18; s += 0.01) if (Math.abs(s) > 0.0001) nulls.push(meanNear(s));
const nm = nulls.reduce((a, b) => a + b, 0) / nulls.length;
console.log(`strong onsets in section: ${peaks.filter(p => p >= A && p <= B).length}`);
console.log(`mean distance cut->nearest onset: real ${(real * 1000).toFixed(0)} ms ; shifted-null mean ${(nm * 1000).toFixed(0)} ms (min ${(Math.min(...nulls) * 1000).toFixed(0)}, max ${(Math.max(...nulls) * 1000).toFixed(0)})`);
let within = 0; for (const c of cuts) { let d = 9; for (const p of peaks) d = Math.min(d, Math.abs(p - c)); if (d <= 0.05) within++; }
console.log(`cuts within 50 ms of a strong onset: ${within}/${cuts.length}`);

// 4) per-cut lag to the strongest onset within [-120, +250] ms, and drift over the section
const lags = [];
for (const c of cuts) {
  const fc = Math.round((c - t0) * 100); let bf = -1, bv = 0;
  for (let o = -12; o <= 25; o++) { const v = env[fc + o]; if (v > bv) { bv = v; bf = o; } }
  lags.push({ c, lag: bf * 10, v: bv });
}
const strong = lags.filter(l => l.v > 1.5);
console.log('cuts with a clear onset (>1.5 sd) in [-120,+250] ms:', strong.length + '/' + lags.length);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
console.log('lag ms: mean', mean(strong.map(l => l.lag)).toFixed(0), 'median', med(strong.map(l => l.lag)));
const sdv = Math.sqrt(mean(strong.map(l => (l.lag - mean(strong.map(q => q.lag))) ** 2)));
console.log('lag std (ms):', sdv.toFixed(0));
for (let k = 0; k < 3; k++) { const part = lags.slice(k * 20, k * 20 + 20).filter(l => l.v > 1.5); console.log(`third ${k + 1}: n=${part.length} mean lag ${mean(part.map(l => l.lag)).toFixed(0)} ms`); }
// beat grid: regress strong onset times; tempo from long-range peaks
const pk = peaks.filter(p => p >= A && p <= B);
console.log('lag histogram (10 ms bins):');
const h = {}; strong.forEach(l => h[l.lag] = (h[l.lag] || 0) + 1); console.log(JSON.stringify(h));
