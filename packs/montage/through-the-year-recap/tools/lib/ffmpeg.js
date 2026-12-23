'use strict';
// Finds ffmpeg and runs it. The executable comes from the FF environment variable, else the first "ffmpeg" on PATH.
const { spawnSync } = require('child_process');

function ffmpeg() {
  const bin = process.env.FF || 'ffmpeg';
  const r = spawnSync(bin, ['-hide_banner', '-version'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    console.error('error: ffmpeg not found. Put it on PATH or set FF=<path to ffmpeg>' + (process.platform === 'win32' ? ' (for example set FF=C:\\tools\\ffmpeg\\bin\\ffmpeg.exe)' : ' (for example brew install ffmpeg)'));
    process.exit(2);
  }
  return bin;
}

// run ffmpeg with args; returns stdout as a Buffer; stops the program with the last lines of stderr when ffmpeg fails
function run(bin, args, input) {
  const r = spawnSync(bin, ['-hide_banner', '-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 29 });
  if (r.error || r.status !== 0) {
    console.error('error: ffmpeg failed: ' + (r.stderr ? r.stderr.toString().split('\n').slice(-4).join('\n') : r.error));
    process.exit(1);
  }
  return r.stdout;
}

// decode an image file to raw rgb24 after the video filter vf (orientation is never applied automatically)
function decodeRGB(bin, file, vf) {
  return run(bin, ['-noautorotate', '-i', file, '-vf', vf + ',format=rgb24', '-frames:v', '1', '-f', 'rawvideo', 'pipe:1']);
}

// encode raw rgb24 to a JPEG file (quality 2 is about 92 %)
function encodeJPEG(bin, rgb, w, h, out) {
  run(bin, ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', 'pipe:0', '-frames:v', '1', '-q:v', '2', '-pix_fmt', 'yuvj420p', out], rgb);
}

// video filter that turns an image upright for an EXIF orientation value (1 = nothing)
function orientFilter(orient) {
  return { 3: 'hflip,vflip', 6: 'transpose=1', 8: 'transpose=2' }[Number(orient)] || null;
}

module.exports = { ffmpeg, run, decodeRGB, encodeJPEG, orientFilter };
