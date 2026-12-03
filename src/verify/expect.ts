import { UsageError } from "../cli/errors.js";
import type { LoadedPack } from "../pack/load.js";
import { resolveValue } from "../recipe/refs.js";
import type { BuildRecipe } from "../recipe/types.js";
import type { Step } from "../sequence/types.js";
import type { ExportExpectation } from "./export.js";

const EXPECT_KEYS = ["duration_sec", "aspect", "resolution"];

/** A ratio such as 9:16 or 1.85:1, with both parts above 0. */
function isRatio(v: string): boolean {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(v);
  return m !== null && Number(m[1]) > 0 && Number(m[2]) > 0;
}

/**
 * What the export should be, from the recipe's expect block (its values may refer to the recipe's params). Every field is
 * optional: what the pack does not state is not checked, because VN chooses it.
 */
export function expectOf(pack: LoadedPack, recipe: BuildRecipe): ExportExpectation | undefined {
  if (recipe.expect === undefined) return undefined;
  const refs = {
    params: recipe.params,
    inputs: {},
    inputIds: new Set<string>(),
    facts: {},
    vars: new Map<string, unknown>(),
    tokens: pack.tokens,
    presets: pack.presets,
  };
  const e = resolveValue(recipe.expect, refs, "build.expect") as Record<string, unknown>;
  // Every field is optional, so a misspelt key would silently turn its check off.
  for (const k of Object.keys(e)) {
    if (!EXPECT_KEYS.includes(k)) {
      throw new UsageError(`build.expect.${k}: unknown field (known: ${EXPECT_KEYS.join(", ")})`);
    }
  }
  if (e.duration_sec !== undefined && typeof e.duration_sec !== "number") {
    throw new UsageError("build.expect.duration_sec: must be a number");
  }
  if (e.aspect !== undefined && (typeof e.aspect !== "string" || !(e.aspect === "original" || isRatio(e.aspect)))) {
    throw new UsageError("build.expect.aspect: must be original or a ratio like 9:16");
  }
  if (e.resolution !== undefined && typeof e.resolution !== "number") {
    throw new UsageError("build.expect.resolution: must be a number");
  }
  return {
    ...(e.duration_sec !== undefined ? { durationSec: e.duration_sec as number } : {}),
    ...(e.aspect !== undefined ? { aspect: e.aspect as string } : {}),
    ...(e.resolution !== undefined ? { resolution: e.resolution as number } : {}),
    // a style of the pack has only its own acceptance items and the ones for every style
    checklistIds: pack.checklist
      .filter((c) => !pack.variant || !c.variant || c.variant === pack.variant)
      .map((c) => c.id),
  };
}

/** What the recipe's steps say about the canvas and the export: the last of each wins. */
function recipeCanvas(steps: Step[]): { aspect: string | undefined } {
  let aspect: string | undefined;
  for (const s of steps) {
    if (s.tool === "create_project") {
      aspect = typeof s.args.aspectRatio === "string" ? s.args.aspectRatio : undefined;
    }
    if (s.tool === "set_aspect_ratio" && typeof s.args.aspectRatio === "string") aspect = s.args.aspectRatio;
  }
  return { aspect };
}

/**
 * Problems between the expectation and the recipe it is meant for: a stated resolution or aspect the recipe does not
 * set (VN would choose, and a correct export could fail), a picture check for a sound-only export, and a fixed duration
 * for a recipe whose AI transitions add a length VN decides.
 */
export function expectProblems(expect: ExportExpectation, steps: Step[]): string[] {
  const out: string[] = [];
  const exports = steps.filter((s) => s.tool === "export_project");
  const exported = exports[exports.length - 1];
  const soundOnly = exported?.args.audioOnly === true;
  const canvas = recipeCanvas(steps);

  if (expect.resolution !== undefined) {
    if (soundOnly) {
      out.push("build.expect.resolution: not used when the recipe exports sound only (audio_only)");
    } else if (!exported) {
      out.push("build.expect.resolution: the recipe has no export_video step to set it");
    } else {
      const set = exported.args.resolution;
      if (set === undefined) {
        out.push(
          "build.expect.resolution: export_video leaves the resolution to VN: give resolution there or leave expect.resolution out",
        );
      } else if (set !== expect.resolution) {
        out.push(`build.expect.resolution: export_video exports ${String(set)}, not ${expect.resolution}`);
      }
    }
  }
  if (expect.aspect !== undefined) {
    if (soundOnly) {
      out.push("build.expect.aspect: not used when the recipe exports sound only (audio_only)");
    } else if (expect.aspect !== "original") {
      if (canvas.aspect === undefined || canvas.aspect === "original") {
        out.push(
          "build.expect.aspect: the project's shape is left to VN: give aspect to create_project (or aspect_ratio) or leave expect.aspect out",
        );
      } else if (canvas.aspect !== expect.aspect) {
        out.push(`build.expect.aspect: the project is ${canvas.aspect}, not ${expect.aspect}`);
      }
    }
  }
  const aiTransition = steps.some(
    (s) => s.tool === "set_transition" && typeof s.args.type === "string" && s.args.type.startsWith("ai:"),
  );
  if (expect.durationSec !== undefined && aiTransition) {
    out.push(
      "build.expect.duration_sec: an AI transition makes the project longer by what VN generates: leave duration_sec out",
    );
  }
  return out;
}
