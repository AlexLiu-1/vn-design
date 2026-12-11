/**
 * The VN calls that give a built project new colours: one colour for another, item by item, from the project's dump
 * (with item ids). Each kind of item has its own tool, and VN refuses some on an item with keyframes:
 * - a text: `update_text` (its colours); a text with keyframes refuses that, so its keyframes get the new colours
 *   (`set_keyframes`), every keyframe, because a keyframe that does not set a colour shows the text's own;
 * - a colour block or a colour clip: `set_clip_appearance` `color` (VN's Replace, which keeps its keyframes);
 * - an SVG overlay or a library sticker: `update_overlay` `svgColors`, from the colours its file has (or the dump lists).
 * Nothing is run here: the result is the list of calls, in order.
 */
import { UsageError } from "../cli/errors.js";
import { StepList } from "../flows/steps.js";
import { readText } from "../pack/files.js";
import { isObject, type Json } from "../pack/types.js";
import type { Step } from "../sequence/types.js";
import { isHex } from "../util/colour.js";
import { type DumpText, type Overlay, parseDump } from "./dump.js";

export const RECOLOR_FORMAT = "vn-design.recolor/1";
const TEXT_COLOURS = ["color", "strokeColor", "backgroundColor", "shadowColor"] as const;

export interface Recolor {
  format: typeof RECOLOR_FORMAT;
  /** The calls in order, as the steps of a sequence (each with a note on what it changes). */
  steps: Step[];
  /** Items that would change colour but cannot be reached (no item id, a colour VN does not list). */
  skipped: { what: string; why: string }[];
}

/** A colour map (`{ "#F24D1F": "#2F6BFF" }`), keys and values checked and in capitals. */
export function colourMap(raw: unknown): Map<string, string> {
  if (!isObject(raw)) throw new UsageError("a colour map is an object of #RRGGBB to #RRGGBB");
  const map = new Map<string, string>();
  for (const [from, to] of Object.entries(raw)) {
    const a = from.toUpperCase();
    const b = typeof to === "string" ? to.toUpperCase() : "";
    if (!isHex(a, true) || !isHex(b, true))
      throw new UsageError(`colour map: ${from} -> ${String(to)} is not #RRGGBB -> #RRGGBB`);
    map.set(a, b);
  }
  return map;
}

/** The colour map from a pack's colour roles to one of its themes. */
export function themeMap(tokens: Json, themed: Json): Map<string, string> {
  const from = isObject(tokens.colors) ? tokens.colors : {};
  const to = isObject(themed.colors) ? themed.colors : {};
  const map = new Map<string, string>();
  for (const [role, leaf] of Object.entries(from)) {
    const a = isObject(leaf) ? leaf.value : undefined;
    const b = isObject(to[role]) ? (to[role] as Json).value : undefined;
    if (typeof a === "string" && typeof b === "string" && a.toUpperCase() !== b.toUpperCase()) {
      map.set(a.toUpperCase(), b.toUpperCase());
    }
  }
  return map;
}

/** The new colour for a colour (an alpha byte is kept when only #RRGGBB is mapped), or undefined. */
function swap(map: Map<string, string>, value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.toUpperCase();
  const whole = map.get(v);
  if (whole) return whole;
  const base = v.length === 9 ? map.get(v.slice(0, 7)) : undefined;
  return base ? base.slice(0, 7) + v.slice(7) : undefined;
}

const HEX_IN_TEXT = /#[0-9a-fA-F]{6}\b/g;

/** The calls that recolour the project of `raw` (a dump with item ids) by `map`; `read` reads its SVG files. */
export async function recolor(
  raw: unknown,
  map: Map<string, string>,
  projectId: string,
  read: (file: string) => Promise<string | undefined> = readText,
): Promise<Recolor> {
  const d = parseDump(raw);
  const list = new StepList();
  const skipped: Recolor["skipped"] = [];
  const add = (tool: string, args: Json, note: string) => list.add(tool, { projectId, ...args }, { note });
  /** The item's id, or a note that it cannot be reached. */
  const reach = (itemId: string | undefined, what: string): itemId is string => {
    if (!itemId) skipped.push({ what, why: "the dump gives no itemId" });
    return Boolean(itemId);
  };

  // each SVG file once, read together: the colours it has
  const overlays = d.overlays ?? [];
  const sources = [...new Set(overlays.flatMap((o) => (o.type === "svg" && o.source ? [o.source] : [])))];
  const fileColours = new Map(
    await Promise.all(
      sources.map(async (source): Promise<[string, string[]]> => {
        const file = d.assets?.[source];
        const text = file ? await read(file) : undefined;
        return [source, [...new Set((text?.match(HEX_IN_TEXT) ?? []).map((h) => h.toUpperCase()))]];
      }),
    ),
  );

  d.main.forEach((c, i) => {
    const colour = c.type === "color" ? swap(map, c.color) : undefined;
    if (colour && reach(c.itemId, `main clip ${i}`)) {
      add("set_clip_appearance", { itemId: c.itemId, color: colour }, `main clip ${i}: the new colour`);
    }
  });

  overlays.forEach((o, i) => {
    const what = `overlay ${i}`;
    if (o.type === "color") {
      const colour = swap(map, o.color);
      if (colour && reach(o.itemId, what))
        add("set_clip_appearance", { itemId: o.itemId, color: colour }, `${what}: the new colour`);
    } else if (o.type === "svg" || o.type === "sticker") {
      const svgColors = svgSwaps(o, map, o.source ? (fileColours.get(o.source) ?? []) : []);
      if (svgColors.length) {
        if (reach(o.itemId, what)) add("update_overlay", { itemId: o.itemId, svgColors }, `${what}: its colours`);
      } else if (o.type === "sticker" && !o.svgColors?.length && map.size) {
        skipped.push({ what, why: "a library sticker's own colours are not in the dump: recolour it in VN" });
      }
    }
  });

  for (const [i, t] of (d.texts ?? []).entries()) {
    const what = `text ${i}`;
    if (t.keyframes?.length) {
      // every keyframe gets each colour, its own or the text's, mapped: a keyframe without one shows the text's own
      let changed = false;
      const keyframes = t.keyframes.map((k) => ({
        atSec: k.atSec,
        ...Object.fromEntries(
          TEXT_COLOURS.flatMap((f) => {
            const v = k[f] ?? t[f];
            const to = swap(map, v);
            if (to) changed = true;
            return v === undefined ? [] : [[f, to ?? v]];
          }),
        ),
      }));
      if (changed && reach(t.itemId, what)) {
        add(
          "set_keyframes",
          { itemId: t.itemId, keyframes },
          `${what}: new colours at every keyframe (it has keyframes)`,
        );
      }
    } else {
      const look = textSwaps(t, map);
      if (Object.keys(look).length && reach(t.itemId, what))
        add("update_text", { itemId: t.itemId, ...look }, `${what}: its colours`);
    }
  }
  return { format: RECOLOR_FORMAT, steps: list.steps, skipped };
}

function textSwaps(t: DumpText, map: Map<string, string>): Json {
  return Object.fromEntries(
    TEXT_COLOURS.flatMap((f) => {
      const v = swap(map, t[f]);
      return v ? [[f, v]] : [];
    }),
  );
}

/** The svgColors to send: each colour of the file (or the dump's list) whose shown colour the map changes. */
function svgSwaps(o: Overlay, map: Map<string, string>, inFile: string[]): { original: string; color: string }[] {
  const shown = new Map((o.svgColors ?? []).map((c) => [c.original.toUpperCase(), c.color.toUpperCase()]));
  return [...new Set([...shown.keys(), ...inFile])].flatMap((original) => {
    const color = swap(map, shown.get(original) ?? original);
    return color ? [{ original, color }] : [];
  });
}
