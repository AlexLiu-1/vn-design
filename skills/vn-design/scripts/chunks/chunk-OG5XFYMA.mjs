// src/svg/audit.ts
var SVG_REASONS = ["undrawable", "steps", "per-frame", "group"];
var MAX_INLINE_SVG_BYTES = 256 * 1024;
var NOT_DRAWN = /* @__PURE__ */ new Set([
  "defs",
  "clippath",
  "mask",
  "pattern",
  "symbol",
  "marker",
  "lineargradient",
  "radialgradient"
]);
var SHAPES = /* @__PURE__ */ new Set(["rect", "circle", "ellipse", "polygon", "polyline", "path", "line"]);
var ANIMATIONS = /* @__PURE__ */ new Set(["animate", "animatetransform", "animatemotion", "set"]);
function attributes(text) {
  const out = {};
  for (const m of text.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[m[1]] = m[3] ?? m[4] ?? "";
  return out;
}
function tags(svg) {
  const out = [];
  const stack = [];
  const body = svg.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  for (const m of body.matchAll(/<(\/?)([A-Za-z][\w:-]*)([^>]*?)(\/?)>/g)) {
    const name = m[2].toLowerCase();
    if (m[1]) {
      const at = stack.lastIndexOf(name);
      if (at >= 0) stack.length = at;
      continue;
    }
    out.push({ name, attrs: attributes(m[3]), hidden: stack.some((s) => NOT_DRAWN.has(s)) });
    if (!m[4]) stack.push(name);
  }
  return out;
}
function prop(t, key) {
  const style = t.attrs.style?.match(new RegExp(`(?:^|;)\\s*${key}\\s*:\\s*([^;]+)`));
  return (style?.[1] ?? t.attrs[key])?.trim();
}
var num = (v, whole) => {
  if (v === void 0 || v === "") return void 0;
  if (v.endsWith("%")) return Number.parseFloat(v) / 100 * whole;
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : void 0;
};
function canvas(root) {
  const vb = root.attrs.viewBox?.trim().split(/[\s,]+/).map(Number);
  if (vb && vb.length === 4 && vb.every(Number.isFinite)) {
    return { x: vb[0], y: vb[1], width: vb[2], height: vb[3] };
  }
  const width = num(root.attrs.width, 0);
  const height = num(root.attrs.height, 0);
  return width && height ? { x: 0, y: 0, width, height } : void 0;
}
var invisible = (t) => {
  const fill = prop(t, "fill")?.toLowerCase();
  return fill === "none" || fill === "transparent" || num(prop(t, "opacity"), 1) === 0 || num(prop(t, "fill-opacity"), 1) === 0;
};
function isBackground(t, c) {
  if (t.name !== "rect" || t.hidden || invisible(t) || t.attrs.transform) return false;
  const x = num(t.attrs.x, c.width) ?? 0;
  const y = num(t.attrs.y, c.height) ?? 0;
  const w = num(t.attrs.width, c.width) ?? 0;
  const h = num(t.attrs.height, c.height) ?? 0;
  return x <= c.x + 1 && y <= c.y + 1 && x + w >= c.x + c.width - 1 && y + h >= c.y + c.height - 1;
}
function auditSvg(svg) {
  const problems = [];
  const warnings = [];
  const all = tags(svg);
  const root = all.find((t) => t.name === "svg");
  if (!root) {
    return { reason: null, problems: [{ rule: "svg.no_root", message: "no <svg> element" }], warnings };
  }
  const reason = root.attrs["data-vn-reason"] ?? null;
  if (reason === null) {
    problems.push({
      rule: "svg.reason_missing",
      message: `no data-vn-reason on the root: say why VN cannot make this element (${SVG_REASONS.join(", ")})`
    });
  } else if (!SVG_REASONS.includes(reason)) {
    problems.push({
      rule: "svg.reason_unknown",
      message: `data-vn-reason "${reason}" is not one of ${SVG_REASONS.join(", ")}`
    });
  }
  const drawn = all.filter((t) => t !== root && !t.hidden);
  const texts = drawn.filter((t) => t.name === "text");
  if (texts.length > 0 && reason !== "per-frame") {
    problems.push({
      rule: "svg.text",
      message: `${texts.length} <text> element(s): a word is a VN text (add_text) or a caption; text in an SVG only when it changes every frame (reason per-frame)`
    });
  }
  const c = canvas(root);
  if (c && drawn.some((t) => isBackground(t, c))) {
    problems.push({
      rule: "svg.background",
      message: "a rectangle fills the whole canvas: a background is a VN colour clip or colour block, not part of an SVG"
    });
  }
  const shapes = drawn.filter((t) => SHAPES.has(t.name));
  const moves = all.some((t) => ANIMATIONS.has(t.name)) || /@keyframes/.test(svg);
  if (shapes.length === 1 && texts.length === 0 && !moves && !drawn.some((t) => t.name === "image")) {
    warnings.push({
      rule: "svg.single_static_shape",
      message: `one ${shapes[0]?.name} that does not move: VN may make it (a shape sticker, a colour block, a mask)`
    });
  }
  if (Buffer.byteLength(svg, "utf8") > MAX_INLINE_SVG_BYTES) {
    warnings.push({
      rule: "svg.size",
      message: `over ${MAX_INLINE_SVG_BYTES / 1024} KB: add_svg and update_svg refuse it; add it as a file with add_overlay, and update_svg cannot edit its parts`
    });
  }
  return { reason, problems, warnings };
}

export {
  MAX_INLINE_SVG_BYTES,
  auditSvg
};
