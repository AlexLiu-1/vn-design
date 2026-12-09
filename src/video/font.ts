/** A 5 by 7 pixel font for what a time label needs: digits, a point, a colon, a minus, and the letters of "s" and "n". */
const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  s: ["00000", "00000", "01111", "10000", "01110", "00001", "11110"],
};

const GLYPH_W = 5;
export const GLYPH_H = 7;

/** Width in pixels of a text drawn at `scale`. */
export const textWidth = (text: string, scale: number): number => text.length * (GLYPH_W + 1) * scale;

/** Draw `text` into rgb24 pixels at (x, y), each font pixel `scale` pixels wide; characters the font does not have are left blank. */
export function drawText(
  rgb: Uint8Array,
  width: number,
  text: string,
  x: number,
  y: number,
  scale: number,
  color: [number, number, number],
): void {
  const height = rgb.length / 3 / width;
  [...text].forEach((ch, i) => {
    const g = GLYPHS[ch];
    if (!g) return;
    for (let gy = 0; gy < GLYPH_H; gy++) {
      for (let gx = 0; gx < GLYPH_W; gx++) {
        if (g[gy]?.[gx] !== "1") continue;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const px = x + (i * (GLYPH_W + 1) + gx) * scale + dx;
            const py = y + gy * scale + dy;
            if (px < 0 || py < 0 || px >= width || py >= height) continue;
            const k = (py * width + px) * 3;
            rgb[k] = color[0];
            rgb[k + 1] = color[1];
            rgb[k + 2] = color[2];
          }
        }
      }
    }
  });
}
