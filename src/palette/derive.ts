/**
 * The standard colour slots every style pack can map its own colour roles to. A palette gives two colours (background,
 * accent); the other slots are derived from them, in one of two modes (dark or light background), and a palette may hand-pick
 * any slot (`overrides`) where the formula looks wrong. The derivation also checks contrast and reports what falls short.
 */
import { contrast, luminance, mix, shift } from "./colour.js";

export const SLOT_NAMES = [
  "bg",
  "bg_deep",
  "surface",
  "panel",
  "line",
  "track",
  "text",
  "muted",
  "dim",
  "paper",
  "ink",
  "accent",
  "accent_soft",
  "accent_dark",
  "accent_on",
  "secondary",
  "secondary_light",
  "tertiary",
  "tertiary_deep",
  "warm_tint",
  "warm_ground",
] as const;

export type SlotName = (typeof SLOT_NAMES)[number];
export type Slots = Record<SlotName, string>;

export interface PaletteInput {
  id: string;
  name: string;
  bg: string;
  accent: string;
  overrides?: Partial<Record<SlotName, string>>;
}

export interface DerivedPalette {
  id: string;
  name: string;
  mode: "dark" | "light";
  slots: Slots;
  /** What falls short of the contrast the slots are meant to give (empty when all is fine). */
  warnings: string[];
}

const WHITE = "#FFFFFF";
const BLACK = "#000000";

/** `color` moved towards `target` in small steps until it has `min` contrast on `on`. */
function reach(color: string, on: string, min: number, target: string): string {
  let c = color;
  for (let i = 0; i < 25 && contrast(c, on) < min; i++) c = mix(c, target, 0.08);
  return c;
}

/** Whether a background is light enough to need dark text. */
export const isLight = (bg: string): boolean => luminance(bg) > 0.4;

export function derive(p: PaletteInput): DerivedPalette {
  const light = isLight(p.bg);
  const { bg, accent } = p;
  const to = light ? BLACK : WHITE;
  const text = reach(light ? mix(BLACK, bg, 0.1) : mix(WHITE, accent, 0.04), bg, 7, to);
  const secondary = shift(accent, 16, light ? -0.02 : 0.04, 0.95);
  const slots: Slots = {
    bg,
    bg_deep: mix(bg, BLACK, light ? 0.05 : 0.42),
    surface: light ? mix(bg, WHITE, 0.5) : mix(bg, WHITE, 0.06),
    panel: mix(bg, light ? BLACK : WHITE, light ? 0.06 : 0.12),
    line: mix(bg, light ? BLACK : WHITE, light ? 0.14 : 0.2),
    track: mix(bg, light ? BLACK : WHITE, light ? 0.1 : 0.26),
    text,
    muted: reach(mix(text, bg, 0.38), bg, 4.5, text),
    dim: reach(mix(text, bg, 0.5), bg, 3, text),
    paper: light ? mix(bg, WHITE, 0.6) : text,
    ink: light ? text : mix(bg, BLACK, 0.42),
    accent,
    accent_soft: mix(accent, bg, 0.3),
    accent_dark: mix(bg, accent, light ? 0.12 : 0.18),
    accent_on: contrast(accent, BLACK) >= contrast(accent, WHITE) ? mix(BLACK, bg, 0.12) : WHITE,
    secondary,
    secondary_light: light ? mix(secondary, bg, 0.55) : mix(secondary, WHITE, 0.5),
    tertiary: light ? mix(accent, bg, 0.7) : mix(accent, WHITE, 0.62),
    tertiary_deep: light ? mix(accent, BLACK, 0.25) : mix(accent, bg, 0.3),
    warm_tint: mix(bg, accent, light ? 0.15 : 0.28),
    warm_ground: mix(bg, BLACK, light ? 0.08 : 0.55),
  };
  for (const [slot, value] of Object.entries(p.overrides ?? {})) {
    if ((SLOT_NAMES as readonly string[]).includes(slot) && typeof value === "string")
      slots[slot as SlotName] = value.toUpperCase();
  }
  const warnings: string[] = [];
  const need = (a: SlotName, b: SlotName, min: number, what: string) => {
    const c = contrast(slots[a], slots[b]);
    if (c < min)
      warnings.push(`${what}: ${a} ${slots[a]} on ${b} ${slots[b]} has contrast ${c.toFixed(1)}, below ${min}`);
  };
  need("text", "bg", 4.5, "text");
  need("muted", "bg", 4.5, "secondary text");
  need("accent", "bg", 3, "accent");
  need("accent_on", "accent", 4.5, "text on the accent");
  need("text", "panel", 4.5, "text on a panel");
  need("accent", "panel", 3, "accent on a panel");
  return { id: p.id, name: p.name, mode: light ? "light" : "dark", slots, warnings };
}
