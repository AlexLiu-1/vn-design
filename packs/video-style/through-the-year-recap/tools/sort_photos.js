// sort_photos.js - order photos by capture date (step 2 of the photo workflow)
// 1) powershell -File scan_photos.ps1 -Dir <photo folder> -Out scan.json
// 2) node sort_photos.js scan.json sorted.json        (also writes sorted.csv beside it)
// Date rule: EXIF DateTimeOriginal (or DateTime) when present; otherwise the file's modified time.
// Photos WITHOUT EXIF (WeChat "mmexport*", screenshots, "Image_*", re-saved copies) get src = "mtime":
// that is the save/export time, not the capture time, so do not trust it for age order - skip those photos or check by eye.
// A file name date that disagrees with EXIF (e.g. IMG_20250116_* re-saved in 2025 from 2020-2024 photos) is printed as a mismatch:
// EXIF wins.
const fs = require('fs');
const [inFile, outFile] = process.argv.slice(2);
if (!inFile || !outFile) { console.log('usage: node sort_photos.js scan.json sorted.json'); process.exit(2); }
const rows = JSON.parse(fs.readFileSync(inFile, 'utf8').replace(/^\uFEFF/, '')).map(x => {
  const date = x.exif ? x.exif.replace(/^(\d{4}):(\d\d):(\d\d) /, '$1-$2-$3 ') : x.mtime;
  let fn = null, m = x.name.match(/(20\d{2})(\d{2})(\d{2})/);
  if (m && /^(IMG_|faceu)/.test(x.name)) fn = `${m[1]}-${m[2]}-${m[3]}`;
  return { ...x, date, src: x.exif ? 'exif' : 'mtime', fn };
}).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name < b.name ? -1 : 1));
rows.forEach((r, i) => (r.idx = i + 1));
rows.filter(r => r.fn && Math.abs(new Date(r.date.slice(0, 10)) - new Date(r.fn)) > 2 * 864e5)
  .forEach(r => console.log('date mismatch (EXIF wins):', r.name, r.date, 'file name says', r.fn));
console.log('photos:', rows.length, '| with EXIF:', rows.filter(r => r.src === 'exif').length, '| no EXIF (date unreliable):', rows.filter(r => r.src !== 'exif').length);
fs.writeFileSync(outFile, JSON.stringify(rows));
fs.writeFileSync(outFile.replace(/\.json$/, '.csv'), 'idx,date,src,name,w,h,orient\n' + rows.map(r => [r.idx, r.date, r.src, r.name, r.w, r.h, r.orient].join(',')).join('\n'));
