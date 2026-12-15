import {
  resolveValue
} from "./chunk-HNPYNMLX.mjs";
import {
  UsageError
} from "./chunk-5XCWF63A.mjs";

// src/verify/expect.ts
var EXPECT_KEYS = ["duration_sec", "aspect", "resolution"];
function isRatio(v) {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(v);
  return m !== null && Number(m[1]) > 0 && Number(m[2]) > 0;
}
function expectOf(pack, recipe) {
  if (recipe.expect === void 0) return void 0;
  const refs = {
    params: recipe.params,
    inputs: {},
    inputIds: /* @__PURE__ */ new Set(),
    facts: {},
    vars: /* @__PURE__ */ new Map(),
    tokens: pack.tokens,
    presets: pack.presets
  };
  const e = resolveValue(recipe.expect, refs, "build.expect");
  for (const k of Object.keys(e)) {
    if (!EXPECT_KEYS.includes(k)) {
      throw new UsageError(`build.expect.${k}: unknown field (known: ${EXPECT_KEYS.join(", ")})`);
    }
  }
  if (e.duration_sec !== void 0 && typeof e.duration_sec !== "number") {
    throw new UsageError("build.expect.duration_sec: must be a number");
  }
  if (e.aspect !== void 0 && (typeof e.aspect !== "string" || !(e.aspect === "original" || isRatio(e.aspect)))) {
    throw new UsageError("build.expect.aspect: must be original or a ratio like 9:16");
  }
  if (e.resolution !== void 0 && typeof e.resolution !== "number") {
    throw new UsageError("build.expect.resolution: must be a number");
  }
  return {
    ...e.duration_sec !== void 0 ? { durationSec: e.duration_sec } : {},
    ...e.aspect !== void 0 ? { aspect: e.aspect } : {},
    ...e.resolution !== void 0 ? { resolution: e.resolution } : {},
    // a style of the pack has only its own acceptance items and the ones for every style
    checklistIds: pack.checklist.filter((c) => !pack.variant || !c.variant || c.variant === pack.variant).map((c) => c.id)
  };
}
function recipeCanvas(steps) {
  let aspect;
  for (const s of steps) {
    if (s.tool === "create_project") {
      aspect = typeof s.args.aspectRatio === "string" ? s.args.aspectRatio : void 0;
    }
    if (s.tool === "set_aspect_ratio" && typeof s.args.aspectRatio === "string") aspect = s.args.aspectRatio;
  }
  return { aspect };
}
function expectProblems(expect, steps) {
  const out = [];
  const exports = steps.filter((s) => s.tool === "export_project");
  const exported = exports[exports.length - 1];
  const soundOnly = exported?.args.audioOnly === true;
  const canvas = recipeCanvas(steps);
  if (expect.resolution !== void 0) {
    if (soundOnly) {
      out.push("build.expect.resolution: not used when the recipe exports sound only (audio_only)");
    } else if (!exported) {
      out.push("build.expect.resolution: the recipe has no export_video step to set it");
    } else {
      const set = exported.args.resolution;
      if (set === void 0) {
        out.push(
          "build.expect.resolution: export_video leaves the resolution to VN: give resolution there or leave expect.resolution out"
        );
      } else if (set !== expect.resolution) {
        out.push(`build.expect.resolution: export_video exports ${String(set)}, not ${expect.resolution}`);
      }
    }
  }
  if (expect.aspect !== void 0) {
    if (soundOnly) {
      out.push("build.expect.aspect: not used when the recipe exports sound only (audio_only)");
    } else if (expect.aspect !== "original") {
      if (canvas.aspect === void 0 || canvas.aspect === "original") {
        out.push(
          "build.expect.aspect: the project's shape is left to VN: give aspect to create_project (or aspect_ratio) or leave expect.aspect out"
        );
      } else if (canvas.aspect !== expect.aspect) {
        out.push(`build.expect.aspect: the project is ${canvas.aspect}, not ${expect.aspect}`);
      }
    }
  }
  const aiTransition = steps.some(
    (s) => s.tool === "set_transition" && typeof s.args.type === "string" && s.args.type.startsWith("ai:")
  );
  if (expect.durationSec !== void 0 && aiTransition) {
    out.push(
      "build.expect.duration_sec: an AI transition makes the project longer by what VN generates: leave duration_sec out"
    );
  }
  return out;
}

export {
  expectOf,
  expectProblems
};
