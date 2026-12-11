import { round3 } from "../util/round.js";

/** Connected groups of marked cells of a `gw` by `gh` grid, as lists of cell indices; `diagonal` joins cells that touch at a corner. */
export function components(mask: Uint8Array, gw: number, gh: number, diagonal: boolean): number[][] {
  const seen = new Uint8Array(mask.length);
  const out: number[][] = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue;
    const stack = [s];
    seen[s] = 1;
    const cells: number[] = [];
    while (stack.length) {
      const k = stack.pop() as number;
      cells.push(k);
      const x = k % gw;
      const y = Math.floor(k / gw);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!diagonal && dx !== 0 && dy !== 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const nk = ny * gw + nx;
          if (mask[nk] && !seen[nk]) {
            seen[nk] = 1;
            stack.push(nk);
          }
        }
      }
    }
    out.push(cells);
  }
  return out;
}

/** The box a group of cells covers as [x, y, width, height], shares of a `w` by `h` picture made of square cells of `cell` pixels. */
export function boxOf(
  group: number[],
  gw: number,
  cell: number,
  w: number,
  h: number,
): [number, number, number, number] {
  const xs = group.map((c) => c % gw);
  const ys = group.map((c) => Math.floor(c / gw));
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  return [
    round3((x0 * cell) / w),
    round3((y0 * cell) / h),
    round3(((Math.max(...xs) - x0 + 1) * cell) / w),
    round3(((Math.max(...ys) - y0 + 1) * cell) / h),
  ];
}
