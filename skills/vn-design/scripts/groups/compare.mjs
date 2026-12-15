import {
  colorShare,
  contentRows,
  edgeDetail,
  imageSize,
  parseHexColor,
  regionAverage
} from "../chunks/chunk-KKB5HCUM.mjs";
import "../chunks/chunk-TYOALUQW.mjs";
import {
  isHex
} from "../chunks/chunk-5SB5JUZ4.mjs";
import {
  round3
} from "../chunks/chunk-NEIM264E.mjs";
import "../chunks/chunk-7AK6HYRQ.mjs";
import {
  numberFlag
} from "../chunks/chunk-TANB5NLP.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/chunk-5XCWF63A.mjs";

// src/compare/commands.ts
import path from "node:path";

// src/compare/compare.ts
var DEFAULT_TOLERANCES = { brightnessTol: 0.1, detailTol: 0.35, heightTol: 0.1, accentTol: 0.35 };
var ACCENT_DISTANCE = 40;
var luma = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
function within(reference, output, tol) {
  return reference < 0.01 ? Math.abs(output - reference) <= tol : Math.abs(output - reference) / reference <= tol;
}
var check = (reference, output, ok) => ({
  reference: round3(reference),
  output: round3(output),
  ok
});
function parseHex(hex) {
  const rgb = hex.startsWith("#") ? parseHexColor(hex) : null;
  if (!rgb) throw new Error(`not a #RRGGBB color: ${hex}`);
  return rgb;
}
async function comparePairs(pairs, opts, io) {
  const accent = opts.accent === void 0 ? void 0 : parseHex(opts.accent);
  const results = [];
  for (const [index, p] of pairs.entries()) {
    const whole = async (file) => {
      const { width, height } = await imageSize(file, io);
      return luma(await regionAverage(file, { x: 0, y: 0, width, height }, io));
    };
    const [rb, ob] = [await whole(p.reference), await whole(p.output)];
    const [rd, od] = [await edgeDetail(p.reference, io), await edgeDetail(p.output, io)];
    let accentCheck = null;
    if (accent) {
      const [ra, oa] = [
        await colorShare(p.reference, accent, ACCENT_DISTANCE, io),
        await colorShare(p.output, accent, ACCENT_DISTANCE, io)
      ];
      accentCheck = check(ra, oa, oa >= ra * (1 - opts.accentTol));
    }
    let heightCheck = null;
    if (opts.region) {
      const [rh, oh] = [await contentRows(p.reference, opts.region, io), await contentRows(p.output, opts.region, io)];
      heightCheck = check(rh, oh, within(rh, oh, opts.heightTol));
    }
    results.push({
      index,
      brightness: check(rb, ob, within(rb, ob, opts.brightnessTol)),
      detail: check(rd, od, within(rd, od, opts.detailTol)),
      accent: accentCheck,
      regionHeight: heightCheck
    });
  }
  return results;
}
function allOk(results) {
  return results.every((r) => [r.brightness, r.detail, r.accent, r.regionHeight].every((c) => c === null || c.ok));
}

// src/compare/commands.ts
var MAX_PAIRS = 4;
var SINGLE = ["accent", "region", "brightness-tol", "detail-tol", "height-tol", "accent-tol"];
var LISTS = ["reference", "output"];
function parse(args) {
  const lists = {};
  const single = {};
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (!token.startsWith("--")) throw new UsageError(`unexpected argument: ${token}`);
    const name = token.slice(2);
    if (LISTS.includes(name)) {
      const values = [];
      while (i + 1 < args.length && !args[i + 1].startsWith("--")) values.push(args[++i]);
      lists[name] = values;
    } else if (SINGLE.includes(name)) {
      const value = args[++i];
      if (value === void 0) throw new UsageError(`--${name} needs a value`);
      single[name] = value;
    } else throw new UsageError(`unknown option: ${token}`);
  }
  return { lists, single };
}
var tolerance = (single, flag, fallback) => numberFlag(single, flag) ?? fallback;
var compare = async (args, io) => {
  const { lists, single } = parse(args);
  const refs = lists.reference ?? [];
  const outs = lists.output ?? [];
  if (refs.length === 0 || outs.length === 0)
    throw new UsageError("give --reference <pictures> and --output <pictures>");
  if (refs.length > MAX_PAIRS) throw new UsageError(`compare takes at most ${MAX_PAIRS} pairs, got ${refs.length}`);
  if (refs.length !== outs.length) throw new UsageError("give as many --output as --reference pictures");
  if (single.accent !== void 0 && !isHex(single.accent)) {
    throw new UsageError(`--accent must look like #RRGGBB: ${single.accent}`);
  }
  let region;
  if (single.region !== void 0) {
    const n = single.region.split(",").map(Number);
    if (n.length !== 4 || n.some((v) => !Number.isInteger(v)))
      throw new UsageError("--region must look like x,y,width,height");
    region = { x: n[0], y: n[1], width: n[2], height: n[3] };
  }
  const opts = {
    accent: single.accent,
    region,
    brightnessTol: tolerance(single, "brightness-tol", DEFAULT_TOLERANCES.brightnessTol),
    detailTol: tolerance(single, "detail-tol", DEFAULT_TOLERANCES.detailTol),
    heightTol: tolerance(single, "height-tol", DEFAULT_TOLERANCES.heightTol),
    accentTol: tolerance(single, "accent-tol", DEFAULT_TOLERANCES.accentTol)
  };
  const pairs = refs.map((r, i) => ({
    reference: path.resolve(io.cwd, r),
    output: path.resolve(io.cwd, outs[i])
  }));
  const results = await comparePairs(pairs, opts, io);
  const ok = allOk(results);
  const word = (c) => c === null ? "-" : c.ok ? "ok" : "off";
  const text = results.map(
    (r) => `pair ${r.index + 1}: brightness ${word(r.brightness)}, detail ${word(r.detail)}, accent ${word(r.accent)}, region height ${word(r.regionHeight)}`
  ).join("\n");
  return { exit: ok ? 0 : 1, result: { ok, pairs: results }, text };
};
registerCommand("compare", compare);
