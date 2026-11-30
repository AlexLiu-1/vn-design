import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { ArgSpec, BlockSpec } from "../types.js";
import { VN_MAGNIFIER_SHAPES, VN_MASK_SHAPES, VN_MOSAIC_SHAPES, VN_MOSAIC_STYLES } from "../vn.js";
import { checkFrame, everyClip, exactlyOne, given, group, inRange } from "./shared.js";

const SLIDER = { type: "number", min: -100, max: 100 } as const satisfies ArgSpec;
/** The Adjust panel sliders a recipe may set, with the name VN uses. */
const ADJUST_SLIDERS = ["brightness", "contrast", "saturation", "exposure", "temperature", "vignette"] as const;
const LOOK_FIELDS = [
  "opacity",
  "rotation",
  "flip_horizontal",
  "flip_vertical",
  "border_color",
  "border_width",
  "filter_id",
  ...ADJUST_SLIDERS,
];

/** How each clip looks: opacity, rotation, flips, border, a filter and the Adjust sliders. */
export const clipLookBlock: BlockSpec = {
  name: "clip_look",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    opacity: { type: "number", min: 0, max: 1 },
    rotation: { type: "number", min: -3600, max: 3600 },
    flip_horizontal: { type: "boolean" },
    flip_vertical: { type: "boolean" },
    border_color: { type: "string" },
    border_width: { type: "number", min: 0, max: 50 },
    filter_id: { type: "string", nullable: true },
    filter_intensity: { type: "number", min: 0, max: 1 },
    brightness: SLIDER,
    contrast: SLIDER,
    saturation: SLIDER,
    exposure: SLIDER,
    temperature: SLIDER,
    vignette: SLIDER,
  },
  run(a, ctx) {
    if (a.filter_intensity !== undefined && a.filter_id === undefined) {
      throw new UsageError(`${ctx.where} clip_look.filter_intensity: needs filter_id`);
    }
    // A null filter id means the filter preset is not chosen yet: the rest still applies.
    if (!LOOK_FIELDS.some((k) => a[k] !== undefined && a[k] !== null)) {
      throw new UsageError(`${ctx.where} clip_look: give at least one change`);
    }
    const filter = a.filter_id ? { id: a.filter_id, ...given(a, { filter_intensity: "intensity" }) } : {};
    everyClip(ctx, "set_clip_appearance", a, {
      ...given(a, {
        opacity: "opacity",
        rotation: "rotation",
        flip_horizontal: "flipHorizontal",
        flip_vertical: "flipVertical",
      }),
      ...group("border", given(a, { border_color: "color", border_width: "width" })),
      ...group("filter", filter),
      ...group("adjust", given(a, Object.fromEntries(ADJUST_SLIDERS.map((k) => [k, k])))),
    });
  },
};

const MASK_SHAPE_FIELDS = ["x", "y", "size", "width", "height", "corner_radius", "feather", "invert", "rotation"];

/** The most corners VN takes in a custom outline, and the longest svg. */
const MAX_POINTS = 64;
const MAX_SVG = 100000;
/** What a custom shape does not use: its place and size come from the outline itself. */
const CUSTOM_UNUSED = ["x", "y", "size", "width", "height", "corner_radius"];

/** The corners of a custom outline, as VN takes them ({ x, y } in -0.5 to 1.5 of the picture). */
function outline(value: unknown, where: string): { x: number; y: number }[] {
  if (!Array.isArray(value) || value.length < 3 || value.length > MAX_POINTS) {
    throw new UsageError(`${where} clip_mask.points: needs 3 to ${MAX_POINTS} points`);
  }
  return value.map((raw, i) => {
    const at = `${where} clip_mask.points[${i}]`;
    if (!isObject(raw)) throw new UsageError(`${at}: must be { "x": number, "y": number }`);
    for (const k of Object.keys(raw)) if (k !== "x" && k !== "y") throw new UsageError(`${at}.${k}: unknown field`);
    for (const k of ["x", "y"] as const) {
      if (!inRange(raw[k], -0.5, 1.5)) throw new UsageError(`${at}.${k}: must be a number from -0.5 to 1.5`);
    }
    return { x: raw.x as number, y: raw.y as number };
  });
}

/**
 * A shape mask on each clip (only the picture inside the shape shows); none removes it. The custom shape draws an
 * outline from points or from a straight-edged svg and needs VN Pro (a free account gets pro_required).
 */
export const clipMaskBlock: BlockSpec = {
  name: "clip_mask",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    shape: { type: "string", required: true, enum: VN_MASK_SHAPES },
    x: { type: "number", min: -0.5, max: 1.5 },
    y: { type: "number", min: -0.5, max: 1.5 },
    size: { type: "number", min: 0, max: 2 },
    width: { type: "number", min: 0, max: 2 },
    height: { type: "number", min: 0, max: 2 },
    corner_radius: { type: "number", min: 0, max: 100 },
    feather: { type: "number", min: 0, max: 100 },
    invert: { type: "boolean" },
    rotation: { type: "number", min: -3600, max: 3600 },
    // shape custom only: the outline as 3 to 64 corners, or as a straight-edged svg.
    points: { type: "array" },
    svg: { type: "string" },
  },
  run(a, ctx) {
    if (a.shape !== "custom") {
      for (const k of ["points", "svg"]) {
        if (a[k] !== undefined) throw new UsageError(`${ctx.where} clip_mask.${k}: only for shape custom`);
      }
    }
    let custom: Record<string, unknown> = {};
    if (a.shape === "custom") {
      if (a.points === undefined && a.svg === undefined) {
        throw new UsageError(`${ctx.where} clip_mask: shape custom needs points or svg`);
      }
      if (a.points !== undefined && a.svg !== undefined) {
        throw new UsageError(`${ctx.where} clip_mask: give points or svg, not both`);
      }
      for (const k of CUSTOM_UNUSED) {
        if (a[k] !== undefined) throw new UsageError(`${ctx.where} clip_mask.${k}: not used with shape custom`);
      }
      if (a.svg !== undefined && (typeof a.svg !== "string" || a.svg === "" || a.svg.length > MAX_SVG)) {
        throw new UsageError(`${ctx.where} clip_mask.svg: must be text of 1 to ${MAX_SVG} characters`);
      }
      custom = a.points !== undefined ? { points: outline(a.points, ctx.where) } : { svg: a.svg };
      ctx.notes.push(
        "clip_mask custom needs VN Pro: a free account gets pro_required. Declare it in vn.pro_required with a free fallback.",
      );
    }
    if (a.shape === "none") {
      for (const k of MASK_SHAPE_FIELDS) {
        if (a[k] !== undefined) throw new UsageError(`${ctx.where} clip_mask.${k}: not used with shape none`);
      }
    }
    const rectangle = a.shape === "rectangle";
    for (const k of ["width", "height", "corner_radius"]) {
      if (a[k] !== undefined && !rectangle)
        throw new UsageError(`${ctx.where} clip_mask.${k}: only for shape rectangle`);
    }
    if (a.size !== undefined && rectangle) throw new UsageError(`${ctx.where} clip_mask.size: not for shape rectangle`);
    everyClip(ctx, "set_mask", a, {
      shape: a.shape,
      ...custom,
      ...given(a, {
        x: "x",
        y: "y",
        size: "size",
        width: "width",
        height: "height",
        corner_radius: "cornerRadius",
        feather: "feather",
        invert: "invert",
        rotation: "rotation",
      }),
    });
  },
};

/** The project's cover: the picture at a time of the timeline, or a photo from an input. */
export const coverBlock: BlockSpec = {
  name: "cover",
  kind: "output",
  args: {
    at: { type: "number", min: 0 },
    path: { type: "string", fromInput: true },
  },
  run(a, ctx) {
    exactlyOne(ctx, "cover", a, "at", "path");
    ctx.steps.add("set_cover", { projectId: PROJECT, ...(a.at !== undefined ? { atSec: a.at } : { path: a.path }) });
  },
};

const FRAME_ARG = { type: "object" } as const satisfies ArgSpec;

/** The arguments shared by the patches that sit over the picture: when, how long and where. */
function patchArgs(a: Record<string, unknown>, where: string, block: string): Record<string, unknown> {
  if (a.frame !== undefined) checkFrame(a.frame, `${where} ${block}`);
  return {
    atSec: a.at,
    ...(a.duration !== undefined ? { durationSec: a.duration } : {}),
    ...(a.frame !== undefined ? { frame: a.frame } : {}),
  };
}

/** VN's mosaic: a patch over the picture that pixelates, blurs or frosts what is under it. */
export const mosaicBlock: BlockSpec = {
  name: "mosaic",
  kind: "output",
  needsAs: true,
  args: {
    at: { type: "number", required: true, min: 0 },
    duration: { type: "number", min: 0.1 },
    frame: FRAME_ARG,
    style: { type: "string", enum: VN_MOSAIC_STYLES },
    shape: { type: "string", enum: VN_MOSAIC_SHAPES },
    strength: { type: "integer", min: 0, max: 100 },
  },
  run(a, ctx) {
    ctx.steps.add(
      "add_mosaic",
      {
        projectId: PROJECT,
        ...patchArgs(a, ctx.where, "mosaic"),
        ...given(a, { style: "style", shape: "shape", strength: "strength" }),
      },
      { saveAs: ctx.as ?? null, rebase: "bound" },
    );
  },
};

/** VN's magnifier: a lens over the picture that enlarges what is under it. */
export const magnifierBlock: BlockSpec = {
  name: "magnifier",
  kind: "output",
  needsAs: true,
  args: {
    at: { type: "number", required: true, min: 0 },
    duration: { type: "number", min: 0.1 },
    frame: FRAME_ARG,
    shape: { type: "string", enum: VN_MAGNIFIER_SHAPES },
    zoom: { type: "number", min: 1, max: 5 },
    border_width: { type: "number", min: 0, max: 200 },
    border_color: { type: "string" },
  },
  run(a, ctx) {
    ctx.steps.add(
      "add_magnifier",
      {
        projectId: PROJECT,
        ...patchArgs(a, ctx.where, "magnifier"),
        ...given(a, { shape: "shape", zoom: "zoom" }),
        ...group("border", given(a, { border_width: "width", border_color: "color" })),
      },
      { saveAs: ctx.as ?? null, rebase: "bound" },
    );
  },
};

export const LOOK_BLOCKS: BlockSpec[] = [clipLookBlock, clipMaskBlock, coverBlock, mosaicBlock, magnifierBlock];
