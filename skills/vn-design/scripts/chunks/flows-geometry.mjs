import {
  round4
} from "./util-round.mjs";

// src/flows/geometry.ts
var rect = (x, y, width, height) => ({
  x: round4(x),
  y: round4(y),
  width: round4(width),
  height: round4(height)
});
function aspectValue(aspect) {
  const [w, h] = aspect.split(":").map(Number);
  if (!w || !h) throw new Error(`not an aspect ratio: ${aspect}`);
  return w / h;
}
function gridCells(opts) {
  const { rows, cols, image } = opts;
  const canvas = aspectValue(opts.aspect);
  const picture = image.width / image.height;
  const regionW = picture > canvas ? canvas / picture : 1;
  const regionH = picture > canvas ? 1 : picture / canvas;
  const x0 = (1 - regionW) / 2;
  const y0 = (1 - regionH) / 2;
  const cells = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      cells.push({
        index: row * cols + col,
        row,
        col,
        frame: rect(col / cols, row / rows, 1 / cols, 1 / rows),
        crop: rect(x0 + col * regionW / cols, y0 + row * regionH / rows, regionW / cols, regionH / rows)
      });
    }
  }
  return cells;
}
function revealOrder(rows, cols, order) {
  if (order === "row-major") return Array.from({ length: rows * cols }, (_, i) => i);
  if (order === "column-major") {
    const out2 = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) out2.push(r * cols + c);
    return out2;
  }
  const out = [];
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

export {
  aspectValue,
  gridCells,
  revealOrder
};
