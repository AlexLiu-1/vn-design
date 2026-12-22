'use strict';
// A 5x7 pixel font for the labels on the contact sheets: digits and a few signs. Drawn into an RGB buffer.
const G = {
  '0': '01110 10001 10011 10101 11001 10001 01110', '1': '00100 01100 00100 00100 00100 00100 01110',
  '2': '01110 10001 00001 00010 00100 01000 11111', '3': '11110 00001 00001 01110 00001 00001 11110',
  '4': '00010 00110 01010 10010 11111 00010 00010', '5': '11111 10000 11110 00001 00001 10001 01110',
  '6': '00110 01000 10000 11110 10001 10001 01110', '7': '11111 00001 00010 00100 01000 01000 01000',
  '8': '01110 10001 10001 01110 10001 10001 01110', '9': '01110 10001 10001 01111 00001 00010 01100',
  '-': '00000 00000 00000 11111 00000 00000 00000', ':': '00000 00100 00000 00000 00100 00000 00000',
  '.': '00000 00000 00000 00000 00000 01100 01100', '/': '00001 00001 00010 00100 01000 10000 10000',
  '_': '00000 00000 00000 00000 00000 00000 11111'
};

// draw `text` with its top-left corner at (x, y); each font pixel becomes a k x k block; colour [r, g, b]
function draw(buf, W, H, text, x, y, k, color) {
  let cx = x;
  for (const ch of String(text)) {
    const g = G[ch];
    if (g) {
      g.split(' ').forEach((row, ry) => {
        for (let rx = 0; rx < 5; rx++) {
          if (row[rx] !== '1') continue;
          for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
            const px = cx + rx * k + dx, py = y + ry * k + dy;
            if (px < 0 || py < 0 || px >= W || py >= H) continue;
            const o = (py * W + px) * 3;
            buf[o] = color[0]; buf[o + 1] = color[1]; buf[o + 2] = color[2];
          }
        }
      });
    }
    cx += 6 * k;
  }
}

module.exports = { draw };
