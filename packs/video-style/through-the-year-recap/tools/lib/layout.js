'use strict';
// The year layout shared by make_matte, make_zoom_matte and make_roll:
// ink width = 83 % of the frame width, centred horizontally, vertical centre at 52 % of the frame height.
const ttf = require('./ttf');
const R = require('./raster');

const W = 1920, H = 1080;

function inkBounds(font, text, em = 400) { return R.bounds(R.flatten(ttf.textPaths(font, text, em), 0.01)); }

// matrix that maps a string laid out at em 400 (origin at its baseline start) into the frame, using the ink box of `refText`
function yearMatrix(font, refText) {
  const rb = inkBounds(font, refText);
  const s = (0.83 * W) / rb.width;
  return { rb, s, tx: 0.5 * W - rb.width * s / 2, ty: 0.52 * H - rb.height * s / 2,
    m(dy = 0) { return R.mul(R.mul(R.translate(-rb.x, -rb.y), R.scale(s, s)), R.translate(this.tx, this.ty + dy)); } };
}

module.exports = { W, H, inkBounds, yearMatrix };
