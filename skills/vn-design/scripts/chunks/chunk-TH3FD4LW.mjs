import {
  aspectValue
} from "./chunk-HBDIOAIS.mjs";
import {
  svgRoot
} from "./chunk-REMNKCFQ.mjs";
import {
  round3
} from "./chunk-NEIM264E.mjs";
import {
  isObject
} from "./chunk-3KI3ZWQ5.mjs";
import {
  UsageError
} from "./chunk-5XCWF63A.mjs";

// src/project/dump.ts
var DUMP_FORMAT = "vn-design.project-dump/1";
function parseDump(d) {
  if (!isObject(d) || d.format !== DUMP_FORMAT) throw new UsageError(`not a ${DUMP_FORMAT} file`);
  if (typeof d.durationSec !== "number" || !Array.isArray(d.main) || d.main.length === 0) {
    throw new UsageError("a project dump needs durationSec and at least one main-track clip");
  }
  return d;
}

// src/pack/still-groups.ts
var MERGE_AT_LEAST = 4;
var FILLS = 0.9;
var isStill = (o) => o.type === "color" && typeof o.color === "string" && o.frame !== void 0 && !(o.frame.width >= FILLS && o.frame.height >= FILLS) && !o.keyframes?.length && !o.animation && !o.mask && !o.fx && !o.chromaKey && !o.blendMode;
function stillGroups(overlays) {
  const byTime = /* @__PURE__ */ new Map();
  overlays.forEach((o, i) => {
    if (!isStill(o)) return;
    const key = `${round3(o.atSec)}:${round3(o.durationSec)}`;
    const group = byTime.get(key) ?? { atSec: round3(o.atSec), durationSec: round3(o.durationSec), overlays: [] };
    group.overlays.push(i);
    byTime.set(key, group);
  });
  return [...byTime.values()].filter((g) => g.overlays.length >= MERGE_AT_LEAST);
}
function aspectCanvas(aspect) {
  let ratio = 9 / 16;
  try {
    if (aspect) ratio = aspectValue(aspect);
  } catch {
  }
  return ratio <= 1 ? { width: 1080, height: Math.round(1080 / ratio) } : { width: Math.round(1080 * ratio), height: 1080 };
}
function svgOfGroup(blocks, aspect) {
  const { width: w, height: h } = aspectCanvas(aspect);
  const rects = blocks.map((o) => {
    const f = o.frame;
    const x = round3(f.x * w);
    const y = round3(f.y * h);
    const rw = round3(f.width * w);
    const rh = round3(f.height * h);
    const turn = o.rotation ? ` transform="rotate(${o.rotation} ${round3(x + rw / 2)} ${round3(y + rh / 2)})"` : "";
    const alpha = o.opacity !== void 0 && o.opacity < 1 ? ` opacity="${o.opacity}"` : "";
    return `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" fill="${o.color}"${alpha}${turn}/>`;
  });
  return svgRoot(w, h, "steps", rects.join(""));
}

export {
  parseDump,
  stillGroups,
  svgOfGroup
};
