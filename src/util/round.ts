/** A number rounded to tenths. */
export const round1 = (n: number) => Math.round(n * 10) / 10;

/** A number rounded to hundredths. */
export const round2 = (n: number) => Math.round(n * 100) / 100;

/** A number rounded to thousandths (times and lengths in seconds). */
export const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** A number rounded to ten-thousandths. */
export const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

/** A number rounded to hundred-thousandths (fractions of a canvas, which is about a hundredth of a pixel). */
export const round5 = (n: number) => Math.round(n * 1e5) / 1e5;
