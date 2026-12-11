/** Whether v is a finite number from min to max. */
export const inRange = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

/** The longest length or latest time VN takes (seconds). */
export const MAX_SECONDS = 360000;
