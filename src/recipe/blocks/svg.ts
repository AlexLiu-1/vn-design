import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { BlockSpec } from "../types.js";
import { checkFrame, colorOf, inRange, item, MAX_SECONDS, MIN_DURATION, oneOf, round3, round5 } from "./shared.js";

/** The canvas of a 16:9 project, in the pixels the radius and the shadow are measured in. */
const DEFAULT_CANVAS = { width: 1920, height: 1080 };
/** The shadow VN draws is as the browser draws it: a blur of B pixels is a standard deviation of B / 2. */
const DEFAULT_SHADOW = { dy: 20, blur: 40, opacity: 0.3, color: "#000000" };
/** The most an svg of add_svg may hold (VN refuses more). */
const MAX_SVG_BYTES = 256 * 1024;

const MODES = ["shadow", "corners"] as const;
type Mode = (typeof MODES)[number];

/** Numbers of an svg, shortest form, at most 2 decimals. */
const num = (v: number) => String(Math.round(v * 100) / 100);

export type Frame = { x: number; y: number; width: number; height: number };
export type Shadow = typeof DEFAULT_SHADOW;
type Canvas = { width: number; height: number };

/** The room a shadow needs around the picture, in pixels: the shadow is dy lower and blur wide. */
export const shadowMargin = (shadow: Shadow) => Math.ceil(shadow.dy + shadow.blur);

/**
 * The rectangle an svg overlay fills for a picture in `frame`: the frame itself, or for a shadow the frame and a margin
 * of `margin` pixels on every side. Its width and height are the box that follow_callouts keyframes.
 */
export function boxFrame(frame: Frame, canvas: Canvas, margin = 0): Frame {
  return {
    x: round5(frame.x - margin / canvas.width),
    y: round5(frame.y - margin / canvas.height),
    width: round5(frame.width + (2 * margin) / canvas.width),
    height: round5(frame.height + (2 * margin) / canvas.height),
  };
}

/** The pixels of a frame on the canvas. */
const pixels = (f: Frame, c: Canvas) => ({
  width: f.width * c.width,
  height: f.height * c.height,
});

/**
 * The svg of a drop shadow of a rounded frame: a white rounded rectangle with feDropShadow, in a canvas that is the frame
 * and a margin on every side wide enough for the shadow.
 */
export function shadowSvg(frame: Frame, canvas: Canvas, radius: number, shadow: Shadow) {
  const margin = shadowMargin(shadow);
  const px = pixels(frame, canvas);
  const w = px.width + 2 * margin;
  const h = px.height + 2 * margin;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${num(w)} ${num(h)}" width="${num(w)}" height="${num(h)}">` +
    `<defs><filter id="shadow_filter" filterUnits="userSpaceOnUse" x="0" y="0" width="${num(w)}" height="${num(h)}">` +
    `<feDropShadow dx="0" dy="${num(shadow.dy)}" stdDeviation="${num(shadow.blur / 2)}" flood-color="${shadow.color}" flood-opacity="${shadow.opacity}"/>` +
    `</filter></defs>` +
    `<rect id="shadow" x="${margin}" y="${margin}" width="${num(px.width)}" height="${num(px.height)}" rx="${num(radius)}" ry="${num(radius)}" fill="#FFFFFF" filter="url(#shadow_filter)"/>` +
    `</svg>`;
  return { svg, frame: boxFrame(frame, canvas, margin) };
}

/**
 * The svg that makes the square corners of a picture look round: the four corners drawn in the colour of what is
 * behind the picture (the area outside a rounded rectangle of the picture's size), on a canvas of the picture's size.
 */
export function cornersSvg(frame: Frame, canvas: Canvas, radius: number, color: string) {
  const px = pixels(frame, canvas);
  const w = num(px.width);
  const h = num(px.height);
  const r = num(radius);
  const outer = `M0 0H${w}V${h}H0Z`;
  const inner = `M${r} 0H${num(px.width - radius)}A${r} ${r} 0 0 1 ${w} ${r}V${num(px.height - radius)}A${r} ${r} 0 0 1 ${num(px.width - radius)} ${h}H${r}A${r} ${r} 0 0 1 0 ${num(px.height - radius)}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<path id="corners" fill="${color}" fill-rule="evenodd" d="${outer} ${inner}"/></svg>`;
  return { svg, frame };
}

export function canvasOf(value: unknown, at: string): Canvas {
  if (value === undefined) return DEFAULT_CANVAS;
  if (!isObject(value)) throw new UsageError(`${at}: must be { "width", "height" } in pixels`);
  for (const k of Object.keys(value)) {
    if (k !== "width" && k !== "height") throw new UsageError(`${at}.${k}: unknown field`);
  }
  for (const k of ["width", "height"] as const) {
    if (!inRange(value[k], 16, 16384)) throw new UsageError(`${at}.${k}: must be a number from 16 to 16384`);
  }
  return { width: value.width as number, height: value.height as number };
}

export function shadowOf(value: unknown, at: string): Shadow {
  if (value === undefined) return DEFAULT_SHADOW;
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (!(k in DEFAULT_SHADOW)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  const out = { ...DEFAULT_SHADOW, ...value } as Shadow;
  if (!inRange(out.dy, 0, 200)) throw new UsageError(`${at}.dy: must be a number from 0 to 200`);
  if (!inRange(out.blur, 0, 200)) throw new UsageError(`${at}.blur: must be a number from 0 to 200`);
  if (!inRange(out.opacity, 0, 1)) throw new UsageError(`${at}.opacity: must be a number from 0 to 1`);
  colorOf(out.color, `${at}.color`);
  return out;
}

/**
 * A rounded look for a frame that moves, drawn as an editable svg overlay (add_svg): a drop shadow below the picture, or
 * the four corners above it in the colour of the page, so that a video that cannot take a mask (a picture with keyframes
 * that move or resize it) still looks like a rounded card. Add the shadow before the picture and the corners after it
 * (a later overlay is drawn on top), then give each the keyframes of the picture with follow_callouts and its `box`.
 */
export const roundedFrameBlock: BlockSpec = {
  name: "rounded_frame",
  kind: "output",
  needsAs: true,
  args: {
    mode: { type: "string", required: true, enum: [...MODES] },
    // The rectangle of the picture, as fractions of the canvas (the frame given to its overlay).
    frame: { type: "object", required: true },
    at: { type: "number", min: 0, max: MAX_SECONDS, required: true },
    duration: { type: "number", min: MIN_DURATION, max: MAX_SECONDS, required: true },
    // The canvas in pixels (default 1920 x 1080), what the radius and the shadow are measured in.
    canvas: { type: "object" },
    radius: { type: "number", min: 0, max: 500 },
    // corners: the colour of the page behind the picture.
    color: { type: "string" },
    // shadow: { dy, blur, opacity, color }, as CSS box-shadow 0 dy blur rgba.
    shadow: { type: "object" },
  },
  run(a, ctx) {
    const at = `${ctx.where} rounded_frame`;
    const mode = a.mode as Mode;
    oneOf(mode, [...MODES], `${at}.mode`);
    checkFrame(a.frame, at);
    const frame = a.frame as Frame;
    const canvas = canvasOf(a.canvas, `${at}.canvas`);
    const radius = (a.radius as number | undefined) ?? 8;
    const px = pixels(frame, canvas);
    if (radius * 2 > Math.min(px.width, px.height)) {
      throw new UsageError(
        `${at}.radius: ${radius} px is more than half of the frame (${num(px.width)} x ${num(px.height)} px)`,
      );
    }
    let built: { svg: string; frame: Frame };
    if (mode === "shadow") {
      if (a.color !== undefined) throw new UsageError(`${at}.color: only for corners`);
      built = shadowSvg(frame, canvas, radius, shadowOf(a.shadow, `${at}.shadow`));
    } else {
      if (a.shadow !== undefined) throw new UsageError(`${at}.shadow: only for shadow`);
      if (a.color === undefined) throw new UsageError(`${at}.color: needed for corners (the colour of the page)`);
      colorOf(a.color, `${at}.color`);
      built = cornersSvg(frame, canvas, radius, a.color as string);
    }
    if (Buffer.byteLength(built.svg) > MAX_SVG_BYTES) throw new UsageError(`${at}: the svg is over 256 KB`);
    ctx.steps.add(
      "add_svg",
      { projectId: PROJECT, svg: built.svg, atSec: round3(a.at as number), durationSec: a.duration },
      { saveAs: ctx.as ?? null, rebase: "bound" },
    );
    // add_svg of this VN refuses a frame given with it (fit is fill or fit): the rectangle is set after.
    const target = item(ctx.as as string, 0);
    ctx.steps.add(
      "update_overlay",
      { projectId: PROJECT, itemId: target, frame: built.frame },
      { targets: [target], rebase: "safe" },
    );
    ctx.notes.push(
      `rounded_frame ${mode}: an svg overlay, drawn ${mode === "shadow" ? "below" : "above"} the picture when it is added ${mode === "shadow" ? "before" : "after"} it; give it the keyframes of the picture with follow_callouts and a box of its own size.`,
    );
  },
};

export const SVG_BLOCKS: BlockSpec[] = [roundedFrameBlock];
