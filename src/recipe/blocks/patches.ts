import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { ArgSpec, BlockSpec } from "../types.js";
import {
  VN_BORDERLESS_MAGNIFIERS,
  VN_MAGNIFIER_BORDER_WIDTH,
  VN_MAGNIFIER_SHAPES,
  VN_MAGNIFIER_ZOOM,
  VN_MOSAIC_SHAPES,
  VN_MOSAIC_STRENGTH,
  VN_MOSAIC_STYLES,
} from "../vn.js";
import { checkFrame, given, group, inRange, isHex, oneOf } from "./shared.js";

// Patches over the picture: VN's mosaic and magnifier. The blocks add them (add_mosaic, add_magnifier); overlay_edit
// changes their look later (update_overlay), with the same ranges and rules, checked by mosaicOf and magnifierOf.

/** The look of a mosaic overlay, checked. */
export function mosaicOf(value: unknown, at: string): Record<string, unknown> {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (!["style", "shape", "strength"].includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (value.style !== undefined) oneOf(value.style, VN_MOSAIC_STYLES, `${at}.style`);
  if (value.shape !== undefined) oneOf(value.shape, VN_MOSAIC_SHAPES, `${at}.shape`);
  if (
    value.strength !== undefined &&
    (!inRange(value.strength, VN_MOSAIC_STRENGTH.min, VN_MOSAIC_STRENGTH.max) || !Number.isInteger(value.strength))
  ) {
    throw new UsageError(
      `${at}.strength: must be an integer from ${VN_MOSAIC_STRENGTH.min} to ${VN_MOSAIC_STRENGTH.max}`,
    );
  }
  if (Object.keys(value).length === 0) throw new UsageError(`${at}: give at least one of style, shape, strength`);
  return value;
}

/** The look of a magnifier overlay, checked. */
export function magnifierOf(value: unknown, at: string): Record<string, unknown> {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (!["shape", "zoom", "border"].includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (value.shape !== undefined) oneOf(value.shape, VN_MAGNIFIER_SHAPES, `${at}.shape`);
  if (value.zoom !== undefined && !inRange(value.zoom, VN_MAGNIFIER_ZOOM.min, VN_MAGNIFIER_ZOOM.max)) {
    throw new UsageError(`${at}.zoom: must be a number from ${VN_MAGNIFIER_ZOOM.min} to ${VN_MAGNIFIER_ZOOM.max}`);
  }
  if (value.border !== undefined) {
    const border = value.border;
    if (!isObject(border)) throw new UsageError(`${at}.border: must be an object`);
    for (const k of Object.keys(border)) {
      if (k !== "width" && k !== "color") throw new UsageError(`${at}.border.${k}: unknown field`);
    }
    if (Object.keys(border).length === 0) throw new UsageError(`${at}.border: give at least one of width, color`);
    if (
      border.width !== undefined &&
      !inRange(border.width, VN_MAGNIFIER_BORDER_WIDTH.min, VN_MAGNIFIER_BORDER_WIDTH.max)
    ) {
      throw new UsageError(
        `${at}.border.width: must be a number from ${VN_MAGNIFIER_BORDER_WIDTH.min} to ${VN_MAGNIFIER_BORDER_WIDTH.max}`,
      );
    }
    if (border.color !== undefined && !isHex(border.color)) {
      throw new UsageError(`${at}.border.color: must be #RRGGBB`);
    }
    if (VN_BORDERLESS_MAGNIFIERS.includes(value.shape as string)) {
      throw new UsageError(`${at}.border: not for style-1 and style-2`);
    }
  }
  if (Object.keys(value).length === 0) throw new UsageError(`${at}: give at least one of shape, zoom, border`);
  return value;
}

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

export const PATCH_BLOCKS: BlockSpec[] = [mosaicBlock, magnifierBlock];
