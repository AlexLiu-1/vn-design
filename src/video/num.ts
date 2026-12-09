/** Small numeric helpers shared by the video readers. */

/** Brightness of an rgb pixel by the BT.601 weights. */
export const luma601 = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b;

/** Mean of the values. */
export function mean(v: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < v.length; i++) m += v[i] as number;
  return m / v.length;
}

/** Population standard deviation of the values. */
export function std(v: ArrayLike<number>): number {
  const m = mean(v);
  let s = 0;
  for (let i = 0; i < v.length; i++) s += ((v[i] as number) - m) ** 2;
  return Math.sqrt(s / v.length);
}

/** Mean absolute difference of two equally long lists of values. */
export function meanAbsDiff(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs((a[i] as number) - (b[i] as number));
  return s / a.length;
}

/** The middle value of the numbers (the upper one when there is an even count). */
export const median = (v: ArrayLike<number>): number =>
  Array.from(v).sort((a, b) => a - b)[Math.floor(v.length / 2)] as number;

/** At most `max` of the items, spread evenly, the first and the last included. */
export const evenSample = <T>(items: T[], max: number): T[] =>
  items.length <= max
    ? items
    : Array.from({ length: max }, (_, k) => items[Math.floor((k * (items.length - 1)) / Math.max(1, max - 1))] as T);

/** How far two colours are apart: the sum of the differences of their three channels. */
export const colourGap = (a: ArrayLike<number>, b: ArrayLike<number>): number =>
  Math.abs((a[0] as number) - (b[0] as number)) +
  Math.abs((a[1] as number) - (b[1] as number)) +
  Math.abs((a[2] as number) - (b[2] as number));

/** A pixel is ink when its colour is at least this far from the background (see `colourGap`). */
export const INK_GAP = 60;
