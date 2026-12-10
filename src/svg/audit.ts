/**
 * Checks an SVG meant for a VN project against the "VN first" rule (skills/vn-design/references/vn-native.md): an SVG is
 * one element VN cannot make itself, with its reason written on the root, never a flat background or a word that a VN
 * text could be.
 */

/** Why an element is an SVG and not a VN item; written on the root element as `data-vn-reason`. */
const SVG_REASONS = ["undrawable", "steps", "per-frame", "group"] as const;
export type SvgReason = (typeof SVG_REASONS)[number];

export interface SvgFinding {
  rule: string;
  message: string;
}

export interface SvgAudit {
  reason: string | null;
  problems: SvgFinding[];
  warnings: SvgFinding[];
}

/** add_svg and update_svg take at most this much SVG text (an overlay file may be larger). */
export const MAX_INLINE_SVG_BYTES = 256 * 1024;

interface Tag {
  name: string;
  attrs: Record<string, string>;
  /** Inside one of NOT_DRAWN: not drawn by itself. */
  hidden: boolean;
}

const NOT_DRAWN = new Set([
  "defs",
  "clippath",
  "mask",
  "pattern",
  "symbol",
  "marker",
  "lineargradient",
  "radialgradient",
]);
const SHAPES = new Set(["rect", "circle", "ellipse", "polygon", "polyline", "path", "line"]);
const ANIMATIONS = new Set(["animate", "animatetransform", "animatemotion", "set"]);

function attributes(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of text.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[m[1] as string] = m[3] ?? m[4] ?? "";
  return out;
}

/** The opening tags of an SVG in document order, each marked hidden when it sits in a part that is not drawn. */
function tags(svg: string): Tag[] {
  const out: Tag[] = [];
  const stack: string[] = [];
  const body = svg.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  for (const m of body.matchAll(/<(\/?)([A-Za-z][\w:-]*)([^>]*?)(\/?)>/g)) {
    const name = (m[2] as string).toLowerCase();
    if (m[1]) {
      const at = stack.lastIndexOf(name);
      if (at >= 0) stack.length = at;
      continue;
    }
    out.push({ name, attrs: attributes(m[3] as string), hidden: stack.some((s) => NOT_DRAWN.has(s)) });
    if (!m[4]) stack.push(name);
  }
  return out;
}

/** The value of a presentation attribute, or of the same property in the element's style attribute. */
function prop(t: Tag, key: string): string | undefined {
  const style = t.attrs.style?.match(new RegExp(`(?:^|;)\\s*${key}\\s*:\\s*([^;]+)`));
  return (style?.[1] ?? t.attrs[key])?.trim();
}

const num = (v: string | undefined, whole: number): number | undefined => {
  if (v === undefined || v === "") return undefined;
  if (v.endsWith("%")) return (Number.parseFloat(v) / 100) * whole;
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : undefined;
};

/** The canvas of the root: its viewBox, else its width and height. */
function canvas(root: Tag): { x: number; y: number; width: number; height: number } | undefined {
  const vb = root.attrs.viewBox
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (vb && vb.length === 4 && vb.every(Number.isFinite)) {
    return { x: vb[0] as number, y: vb[1] as number, width: vb[2] as number, height: vb[3] as number };
  }
  const width = num(root.attrs.width, 0);
  const height = num(root.attrs.height, 0);
  return width && height ? { x: 0, y: 0, width, height } : undefined;
}

const invisible = (t: Tag) => {
  const fill = prop(t, "fill")?.toLowerCase();
  return (
    fill === "none" ||
    fill === "transparent" ||
    num(prop(t, "opacity"), 1) === 0 ||
    num(prop(t, "fill-opacity"), 1) === 0
  );
};

/** A rectangle drawn over the whole canvas: a background, which a VN colour clip or colour block should be. */
function isBackground(t: Tag, c: NonNullable<ReturnType<typeof canvas>>): boolean {
  if (t.name !== "rect" || t.hidden || invisible(t) || t.attrs.transform) return false;
  const x = num(t.attrs.x, c.width) ?? 0;
  const y = num(t.attrs.y, c.height) ?? 0;
  const w = num(t.attrs.width, c.width) ?? 0;
  const h = num(t.attrs.height, c.height) ?? 0;
  return x <= c.x + 1 && y <= c.y + 1 && x + w >= c.x + c.width - 1 && y + h >= c.y + c.height - 1;
}

/** Audit the text of one SVG. */
export function auditSvg(svg: string): SvgAudit {
  const problems: SvgFinding[] = [];
  const warnings: SvgFinding[] = [];
  const all = tags(svg);
  const root = all.find((t) => t.name === "svg");
  if (!root) {
    return { reason: null, problems: [{ rule: "svg.no_root", message: "no <svg> element" }], warnings };
  }
  const reason = root.attrs["data-vn-reason"] ?? null;
  if (reason === null) {
    problems.push({
      rule: "svg.reason_missing",
      message: `no data-vn-reason on the root: say why VN cannot make this element (${SVG_REASONS.join(", ")})`,
    });
  } else if (!(SVG_REASONS as readonly string[]).includes(reason)) {
    problems.push({
      rule: "svg.reason_unknown",
      message: `data-vn-reason "${reason}" is not one of ${SVG_REASONS.join(", ")}`,
    });
  }

  const drawn = all.filter((t) => t !== root && !t.hidden);
  const texts = drawn.filter((t) => t.name === "text");
  if (texts.length > 0 && reason !== "per-frame") {
    problems.push({
      rule: "svg.text",
      message: `${texts.length} <text> element(s): a word is a VN text (add_text) or a caption; text in an SVG only when it changes every frame (reason per-frame)`,
    });
  }
  const c = canvas(root);
  if (c && drawn.some((t) => isBackground(t, c))) {
    problems.push({
      rule: "svg.background",
      message:
        "a rectangle fills the whole canvas: a background is a VN colour clip or colour block, not part of an SVG",
    });
  }
  const shapes = drawn.filter((t) => SHAPES.has(t.name));
  const moves = all.some((t) => ANIMATIONS.has(t.name)) || /@keyframes/.test(svg);
  if (shapes.length === 1 && texts.length === 0 && !moves && !drawn.some((t) => t.name === "image")) {
    warnings.push({
      rule: "svg.single_static_shape",
      message: `one ${shapes[0]?.name} that does not move: VN may make it (a shape sticker, a colour block, a mask)`,
    });
  }
  if (Buffer.byteLength(svg, "utf8") > MAX_INLINE_SVG_BYTES) {
    warnings.push({
      rule: "svg.size",
      message: `over ${MAX_INLINE_SVG_BYTES / 1024} KB: add_svg and update_svg refuse it; add it as a file with add_overlay, and update_svg cannot edit its parts`,
    });
  }
  return { reason, problems, warnings };
}
