import type { SvgReason } from "./audit.js";

/** The root element of an SVG the code draws for VN, with the reason it is an SVG and not a VN item (see audit.ts). */
export function svgRoot(width: number | string, height: number | string, reason: SvgReason, inner: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" data-vn-reason="${reason}">${inner}</svg>`;
}
