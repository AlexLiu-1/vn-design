import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { type Command, registerCommand } from "../cli/main.js";
import { allOk, type CompareOptions, comparePairs, DEFAULT_TOLERANCES } from "./compare.js";

const MAX_PAIRS = 4;
const SINGLE = ["accent", "region", "brightness-tol", "detail-tol", "height-tol", "accent-tol"];
const LISTS = ["reference", "output"];

/** `--reference a b --output x y --accent #RRGGBB`: list flags take every value up to the next flag. */
function parse(args: string[]): { lists: Record<string, string[]>; single: Record<string, string> } {
  const lists: Record<string, string[]> = {};
  const single: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    const token = args[i] as string;
    if (!token.startsWith("--")) throw new UsageError(`unexpected argument: ${token}`);
    const name = token.slice(2);
    if (LISTS.includes(name)) {
      const values: string[] = [];
      while (i + 1 < args.length && !(args[i + 1] as string).startsWith("--")) values.push(args[++i] as string);
      lists[name] = values;
    } else if (SINGLE.includes(name)) {
      const value = args[++i];
      if (value === undefined) throw new UsageError(`--${name} needs a value`);
      single[name] = value;
    } else throw new UsageError(`unknown option: ${token}`);
  }
  return { lists, single };
}

function tolerance(single: Record<string, string>, flag: string, fallback: number): number {
  const v = single[flag];
  if (v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new UsageError(`--${flag} must be a number of 0 or more`);
  return n;
}

const compare: Command = async (args, io) => {
  const { lists, single } = parse(args);
  const refs = lists.reference ?? [];
  const outs = lists.output ?? [];
  if (refs.length === 0 || outs.length === 0)
    throw new UsageError("give --reference <pictures> and --output <pictures>");
  if (refs.length > MAX_PAIRS) throw new UsageError(`compare takes at most ${MAX_PAIRS} pairs, got ${refs.length}`);
  if (refs.length !== outs.length) throw new UsageError("give as many --output as --reference pictures");
  if (single.accent !== undefined && !/^#[0-9a-fA-F]{6}$/.test(single.accent)) {
    throw new UsageError(`--accent must look like #RRGGBB: ${single.accent}`);
  }
  let region: CompareOptions["region"];
  if (single.region !== undefined) {
    const n = single.region.split(",").map(Number);
    if (n.length !== 4 || n.some((v) => !Number.isInteger(v)))
      throw new UsageError("--region must look like x,y,width,height");
    region = { x: n[0] as number, y: n[1] as number, width: n[2] as number, height: n[3] as number };
  }
  const opts: CompareOptions = {
    accent: single.accent,
    region,
    brightnessTol: tolerance(single, "brightness-tol", DEFAULT_TOLERANCES.brightnessTol),
    detailTol: tolerance(single, "detail-tol", DEFAULT_TOLERANCES.detailTol),
    heightTol: tolerance(single, "height-tol", DEFAULT_TOLERANCES.heightTol),
    accentTol: tolerance(single, "accent-tol", DEFAULT_TOLERANCES.accentTol),
  };
  const pairs = refs.map((r, i) => ({
    reference: path.resolve(io.cwd, r),
    output: path.resolve(io.cwd, outs[i] as string),
  }));
  const results = await comparePairs(pairs, opts, io);
  const ok = allOk(results);
  const word = (c: { ok: boolean } | null) => (c === null ? "-" : c.ok ? "ok" : "off");
  const text = results
    .map(
      (r) =>
        `pair ${r.index + 1}: brightness ${word(r.brightness)}, detail ${word(r.detail)}, accent ${word(r.accent)}, region height ${word(r.regionHeight)}`,
    )
    .join("\n");
  return { exit: ok ? 0 : 1, result: { ok, pairs: results }, text };
};

registerCommand("compare", compare);
