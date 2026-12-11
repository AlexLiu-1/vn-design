/**
 * The colours of a drafted recipe as roles: every #RRGGBB the recipe paints with becomes a named colour token, and the
 * recipe refers to it with `$token`, so a theme (or the author) changes one value instead of every item that uses it.
 * A colour that the pack's tokens already name keeps that name; the others get a name from what they paint (`scene-1`,
 * `text-2`, `block-1`, `shape-1`) for the author to rename. A colour with an alpha byte stays as it is: a token holds one
 * value and the alpha belongs to the item.
 */
import { isHex } from "../util/colour.js";
import { isObject, type Json } from "./types.js";

/**
 * The block arguments that paint with a colour, and those that hold a list of colours. An SVG's `original` colours are
 * the file's and a chroma key's colour is the footage's, so they stay.
 */
const COLOUR_KEYS = new Set([
  "color",
  "stroke_color",
  "background_color",
  "shadow_color",
  "border_color",
  "active_color",
  "active_word_color",
]);
const COLOUR_LISTS = new Set(["gradient_colors"]);

type Use = "scene" | "text" | "block" | "shape";

/** What a colour paints, from the block that gives it. */
function useOf(block: Json): Use {
  const name = String(block.block);
  if (name === "color_clip" || name === "background") return "scene";
  if (name === "title_text") return "text";
  if (name === "overlay_edit") return "shape";
  if (name === "keyframes" && typeof block.ref === "string" && block.ref.startsWith("text")) return "text";
  return "block";
}

export interface ColourRoles {
  /** The recipe with `$token` references in place of the colours. */
  build: Json;
  /** tokens.json with the colour roles added (the pack's own tokens kept). */
  tokens: Json;
  /** One line per new role for the style card, which must mention every colour token. */
  card: string[];
}

/** Turn the colours of `build` into roles of `tokens` (the pack's tokens.json, or nothing). */
export function colourRoles(build: Json, tokens: Json = {}): ColourRoles {
  const named = new Map<string, string>();
  const known = isObject(tokens.colors) ? tokens.colors : {};
  for (const [name, leaf] of Object.entries(known)) {
    if (isObject(leaf) && typeof leaf.value === "string") named.set(leaf.value.toUpperCase(), name);
  }
  // count where each colour is used, so new roles are named by their main use and numbered by how often they occur
  const uses = new Map<string, Map<Use, number>>();
  /** The value with every colour it paints with replaced by `to`. */
  const replace = (value: unknown, to: (hex: string) => unknown): unknown => {
    if (Array.isArray(value)) return value.map((v) => replace(v, to));
    if (!isObject(value)) return value;
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => {
        if (COLOUR_KEYS.has(k) && isHex(v)) return [k, to(v.toUpperCase())];
        if (COLOUR_LISTS.has(k) && Array.isArray(v)) return [k, v.map((c) => (isHex(c) ? to(c.toUpperCase()) : c))];
        return [k, replace(v, to)];
      }),
    );
  };
  const stages = isObject(build.stages) ? build.stages : {};
  const eachBlock = (fn: (block: Json) => Json) =>
    Object.fromEntries(
      Object.entries(stages).map(([stage, body]) => [
        stage,
        isObject(body) && Array.isArray(body.blocks)
          ? { ...body, blocks: body.blocks.map((b) => (isObject(b) ? fn(b) : b)) }
          : body,
      ]),
    );
  // first pass: count the colours (replacing each by itself), so the second pass can name them
  eachBlock((b) => {
    const use = useOf(b);
    replace(b, (hex) => {
      const count = uses.get(hex) ?? new Map<Use, number>();
      count.set(use, (count.get(use) ?? 0) + 1);
      uses.set(hex, count);
      return hex;
    });
    return b;
  });

  const colors: Json = { ...known };
  const card: string[] = [];
  const counter = new Map<Use, number>();
  const byFrequency = [...uses].sort((a, b) => total(b[1]) - total(a[1]));
  for (const [hex, count] of byFrequency) {
    if (named.has(hex)) continue;
    const main = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "block";
    const n = (counter.get(main) ?? 0) + 1;
    counter.set(main, n);
    let name = `${main}-${n}`;
    while (Object.hasOwn(colors, name)) name = `${name}x`;
    named.set(hex, name);
    const where = [...count].map(([use, k]) => `${k} ${use}`).join(", ");
    colors[name] = { value: hex, source: "measured", from: `the VN project the recipe was made from: ${where}` };
    card.push(`- \`${name}\` ${hex}: ${where} (rename the role by what it does)`);
  }
  const ref = (hex: string): Json => ({ $token: `colors.${named.get(hex)}.value` });
  return {
    build: { ...build, stages: eachBlock((b) => replace(b, ref) as Json) },
    tokens: { ...tokens, colors },
    card,
  };
}

const total = (count: Map<Use, number>) => [...count.values()].reduce((a, b) => a + b, 0);
