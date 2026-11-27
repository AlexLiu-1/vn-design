/** A rectangle in fractions (0-1) of the canvas or of the picture, origin top left. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Cell {
  index: number;
  row: number;
  col: number;
  /** Where the cell sits on the canvas. */
  frame: Rect;
  /** Which part of the picture it shows. */
  crop: Rect;
}

export type RevealOrder = "row-major" | "column-major" | "spiral";

const round4 = (n: number) => Math.round(n * 10000) / 10000;
const rect = (x: number, y: number, width: number, height: number): Rect => ({
  x: round4(x),
  y: round4(y),
  width: round4(width),
  height: round4(height),
});

/** "9:16" -> 0.5625 (width / height). */
export function aspectValue(aspect: string): number {
  const [w, h] = aspect.split(":").map(Number);
  if (!w || !h) throw new Error(`not an aspect ratio: ${aspect}`);
  return w / h;
}

/**
 * Cut one picture into a rows x cols grid that tiles the canvas. Each cell shows the matching part of the
 * picture's centered region that has the canvas's aspect, so the cells line up into the whole picture.
 */
export function gridCells(opts: {
  rows: number;
  cols: number;
  image: { width: number; height: number };
  aspect: string;
}): Cell[] {
  const { rows, cols, image } = opts;
  const canvas = aspectValue(opts.aspect);
  const picture = image.width / image.height;
  const regionW = picture > canvas ? canvas / picture : 1;
  const regionH = picture > canvas ? 1 : picture / canvas;
  const x0 = (1 - regionW) / 2;
  const y0 = (1 - regionH) / 2;
  const cells: Cell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      cells.push({
        index: row * cols + col,
        row,
        col,
        frame: rect(col / cols, row / rows, 1 / cols, 1 / rows),
        crop: rect(x0 + (col * regionW) / cols, y0 + (row * regionH) / rows, regionW / cols, regionH / rows),
      });
    }
  }
  return cells;
}

/** Cell indexes (row-major numbering) in the order they appear. Spiral runs clockwise from the top left inwards. */
export function revealOrder(rows: number, cols: number, order: RevealOrder): number[] {
  if (order === "row-major") return Array.from({ length: rows * cols }, (_, i) => i);
  if (order === "column-major") {
    const out: number[] = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) out.push(r * cols + c);
    return out;
  }
  const out: number[] = [];
  let top = 0;
  let bottom = rows - 1;
  let left = 0;
  let right = cols - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) out.push(top * cols + c);
    for (let r = top + 1; r <= bottom; r++) out.push(r * cols + right);
    if (top < bottom) for (let c = right - 1; c >= left; c--) out.push(bottom * cols + c);
    if (left < right) for (let r = bottom - 1; r > top; r--) out.push(r * cols + left);
    top++;
    bottom--;
    left++;
    right--;
  }
  return out;
}
