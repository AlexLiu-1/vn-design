/** Colour maths for palettes: sRGB hex, mixing, hue shifts and WCAG contrast. */
import { isHex } from "../util/colour.js";

export type Rgb = [number, number, number];

const clamp = (n: number, lo = 0, hi = 255): number => Math.min(hi, Math.max(lo, n));

/** #RRGGBB to [r, g, b] (0-255). */
export function toRgb(hex: string): Rgb {
  if (!isHex(hex)) throw new Error(`not a #RRGGBB colour: ${hex}`);
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

/** [r, g, b] to upper-case #RRGGBB. */
export function toHex(rgb: Rgb): string {
  return `#${rgb
    .map((v) => Math.round(clamp(v)).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

/** `from` moved `t` (0-1) of the way to `to`. */
export function mix(from: string, to: string, t: number): string {
  const a = toRgb(from);
  const b = toRgb(to);
  return toHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}

/** Relative luminance (WCAG), 0 black to 1 white. */
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** [h (0-360), s (0-1), l (0-1)]. */
export function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = toRgb(hex).map((v) => v / 255) as Rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

/** #RRGGBB from hue (degrees), saturation and lightness (0-1). */
export function fromHsl(h: number, s: number, l: number): string {
  const hue = (((h % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t0: number): number => {
    const t = (t0 + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) return toHex([l * 255, l * 255, l * 255]);
  return toHex([channel(hue + 1 / 3) * 255, channel(hue) * 255, channel(hue - 1 / 3) * 255]);
}

/** The colour with its hue turned by `deg`, lightness moved by `dl` and saturation scaled by `ds`. */
export function shift(hex: string, deg: number, dl = 0, ds = 1): string {
  const [h, s, l] = toHsl(hex);
  return fromHsl(h + deg, Math.min(1, s * ds), Math.min(1, Math.max(0, l + dl)));
}
