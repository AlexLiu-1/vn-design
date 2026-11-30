import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import type { ArgSpec, BlockSpec } from "../types.js";
import {
  VN_BORDERLESS_MAGNIFIERS,
  VN_COLORS,
  VN_MAGNIFIER_BORDER_WIDTH,
  VN_MAGNIFIER_SHAPES,
  VN_MAGNIFIER_ZOOM,
  VN_MASK_SHAPES,
  VN_MOSAIC_SHAPES,
  VN_MOSAIC_STRENGTH,
  VN_MOSAIC_STYLES,
} from "../vn.js";
import {
  ADJUST_FIELDS,
  checkFrame,
  eachItem,
  everyClip,
  exactlyOne,
  given,
  group,
  hslOf,
  isHex,
  outline,
  range,
  requireItems,
} from "./shared.js";

const SLIDER = { type: "number", min: -100, max: 100 } as const satisfies ArgSpec;
const PERCENT = { type: "number", min: 0, max: 100 } as const satisfies ArgSpec;
/** The adjust sliders a recipe may set: the argument name and the name VN uses. */
const ADJUST_SLIDERS: Record<string, string> = Object.fromEntries(
  Object.entries(ADJUST_FIELDS).map(([k, v]) => [k, v.field]),
);
const BLUR_TYPES = ["none", "gaussian", "horizontal", "vertical", "radial"];
/** Blend modes of an overlay (none is normal). */
const BLEND_MODES = [
  "none",
  "darken",
  "multiply",
  "color-burn",
  "lighten",
  "screen",
  "color-dodge",
  "overlay",
  "soft-light",
  "hard-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
];
const LOOK_FIELDS = [
  "opacity",
  "rotation",
  "flip_horizontal",
  "flip_vertical",
  "border_color",
  "border_width",
  "filter_id",
  "blur_type",
  "blend_mode",
  "chroma_color",
  "color",
  "hsl",
  ...Object.keys(ADJUST_SLIDERS),
];

/** Check the arguments of clip_look against VN's rules (throws on the first problem; `at` names the block). */
function checkLook(a: Record<string, unknown>, at: string): void {
  if (a.filter_intensity !== undefined && a.filter_id === undefined) {
    throw new UsageError(`${at}.filter_intensity: needs filter_id`);
  }
  for (const k of ["blur_strength", "blur_x", "blur_y"]) {
    if (a[k] !== undefined && a.blur_type === undefined) throw new UsageError(`${at}.${k}: needs blur_type`);
    if (a[k] !== undefined && a.blur_type === "none") throw new UsageError(`${at}.${k}: not used with blur_type none`);
  }
  for (const k of ["blur_x", "blur_y"]) {
    if (a[k] !== undefined && a.blur_type !== "radial") throw new UsageError(`${at}.${k}: only for blur_type radial`);
  }
  for (const k of ["chroma_intensity", "chroma_spill"]) {
    if (a[k] !== undefined && a.chroma_color === undefined) throw new UsageError(`${at}.${k}: needs chroma_color`);
  }
  if (a.chroma_color !== undefined && a.chroma_color !== "none" && !isHex(a.chroma_color)) {
    throw new UsageError(`${at}.chroma_color: must be #RRGGBB or none`);
  }
  if (a.color !== undefined) {
    const name = a.color as string;
    if (!isHex(name) && !(name !== "clear" && VN_COLORS.includes(name))) {
      throw new UsageError(
        `${at}.color: must be a VN colour name (${VN_COLORS.filter((c) => c !== "clear").join(", ")}) or #RRGGBB`,
      );
    }
  }
  if (a.border_color !== undefined && !isHex(a.border_color, true)) {
    throw new UsageError(`${at}.border_color: must be #RRGGBB or #RRGGBBAA`);
  }
  if (a.apply_to_all === true) {
    if (a.color !== undefined) throw new UsageError(`${at}.color: not with apply_to_all`);
    if (a.border_color === undefined && a.border_width === undefined && a.blend_mode === undefined) {
      throw new UsageError(`${at}.apply_to_all: goes with border_color, border_width or blend_mode`);
    }
  }
  // A null filter id means the filter preset is not chosen yet: the rest still applies.
  if (!LOOK_FIELDS.some((k) => a[k] !== undefined && a[k] !== null)) {
    throw new UsageError(`${at}: give at least one change`);
  }
}

/** The set_clip_appearance fields for the arguments of clip_look; `at` names the block in messages. */
function lookFields(a: Record<string, unknown>, at: string): Record<string, unknown> {
  const hsl = a.hsl === undefined ? undefined : hslOf(a.hsl, `${at}.hsl`);
  const filter = a.filter_id ? { id: a.filter_id, ...given(a, { filter_intensity: "intensity" }) } : {};
  const chroma = given(a, { chroma_color: "color", chroma_intensity: "intensity", chroma_spill: "spill" });
  return {
    ...given(a, {
      opacity: "opacity",
      rotation: "rotation",
      flip_horizontal: "flipHorizontal",
      flip_vertical: "flipVertical",
      blend_mode: "blendMode",
      color: "color",
    }),
    ...(a.apply_to_all === true ? { applyToAll: true } : {}),
    ...group("border", given(a, { border_color: "color", border_width: "width" })),
    ...group("filter", filter),
    ...group("adjust", {
      ...given(a, ADJUST_SLIDERS),
      ...(hsl ? { hsl } : {}),
    }),
    ...group("blur", given(a, { blur_type: "type", blur_strength: "strength", blur_x: "x", blur_y: "y" })),
    ...group("chromaKey", chroma),
  };
}

/**
 * How each clip looks: opacity, rotation, flips, border, a filter, the Adjust sliders and HSL, a blur, and for overlays
 * a blend mode and a chroma key. A colour block can change its colour.
 */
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
    hue: SLIDER,
    vibrance: SLIDER,
    highlight: PERCENT,
    shadow: PERCENT,
    sharpness: PERCENT,
    noise_reduction: PERCENT,
    hsl: { type: "object" },
    blur_type: { type: "string", enum: BLUR_TYPES },
    blur_strength: PERCENT,
    blur_x: { type: "number", min: 0, max: 1 },
    blur_y: { type: "number", min: 0, max: 1 },
    // Overlays only.
    blend_mode: { type: "string", enum: BLEND_MODES },
    chroma_color: { type: "string" },
    chroma_intensity: PERCENT,
    chroma_spill: PERCENT,
    // Gives this call's border and blend mode to every other clip of the same kind.
    apply_to_all: { type: "boolean" },
    // A colour block only: its new colour.
    color: { type: "string" },
  },
  run(a, ctx) {
    const at = `${ctx.where} clip_look`;
    checkLook(a, at);
    const fields = lookFields(a, at);
    // apply_to_all gives the border and blend mode to every clip of the kind from one call: send it on the first clip
    // only, and give the others what is left.
    requireItems(ctx, a.ref as string, a.count as number);
    for (const k of range(a.count as number)) {
      if (k === 0 || a.apply_to_all !== true) {
        eachItem(ctx, "set_clip_appearance", a.ref as string, [k], fields);
        continue;
      }
      const { applyToAll: _all, border: _border, blendMode: _blend, ...rest } = fields;
      if (Object.keys(rest).length > 0) eachItem(ctx, "set_clip_appearance", a.ref as string, [k], rest);
    }
  },
};

const MASK_SHAPE_FIELDS = ["x", "y", "size", "width", "height", "corner_radius", "feather", "invert", "rotation"];

/** The longest svg VN takes in a custom outline. */
const MAX_SVG = 100000;
/** What a custom shape does not use: its place and size come from the outline itself. */
const CUSTOM_UNUSED = ["x", "y", "size", "width", "height", "corner_radius"];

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
      custom = a.points !== undefined ? { points: outline(a.points, `${ctx.where} clip_mask.points`) } : { svg: a.svg };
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
    strength: { type: "integer", ...VN_MOSAIC_STRENGTH },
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
    zoom: { type: "number", ...VN_MAGNIFIER_ZOOM },
    border_width: { type: "number", ...VN_MAGNIFIER_BORDER_WIDTH },
    border_color: { type: "string" },
  },
  run(a, ctx) {
    const at = `${ctx.where} magnifier`;
    if (a.border_color !== undefined && !isHex(a.border_color)) {
      throw new UsageError(`${at}.border_color: must be #RRGGBB`);
    }
    if (
      VN_BORDERLESS_MAGNIFIERS.includes(a.shape as string) &&
      (a.border_width !== undefined || a.border_color !== undefined)
    ) {
      throw new UsageError(`${at}.border: not for style-1 and style-2`);
    }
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
