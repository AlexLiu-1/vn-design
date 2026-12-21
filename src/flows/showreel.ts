import { UsageError } from "../cli/errors.js";
import type { LoadedPack } from "../pack/load.js";
import { isObject } from "../pack/types.js";
import { SEQUENCE_FORMAT, type Sequence, type Stage, type Step } from "../sequence/types.js";
import { exampleSequences } from "./snapshot.js";

/** Where one variant plays in the reel. */
export interface ShowreelScene {
  variant: string;
  startSec: number;
  lengthSec: number;
}

/** A step of a showreel: a step of one variant's sequence, with the variant it came from. */
export type ShowreelStep = Step & { scene?: string };

/** One project that plays several variants of a pack one after another: a sequence, and where each variant sits in it. */
export interface Showreel extends Omit<Sequence, "steps"> {
  steps: ShowreelStep[];
  scenes: ShowreelScene[];
  totalSec: number;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
const PACK = "<pack>/";

/** Tools whose steps are not part of a reel: the project is made once, and the previews and the export are the agent's. */
const LEFT_OUT = new Set(["create_project", "preview_frames", "export_project"]);

/** The value with every time that a step carries moved later by `dt` seconds (start of an item, of an overlay, of a keyframe). */
function shifted(args: Record<string, unknown>, dt: number): Record<string, unknown> {
  const out = structuredClone(args);
  if (typeof out.atSec === "number") out.atSec = round6(out.atSec + dt);
  for (const key of ["overlays", "keyframes"]) {
    const list = out[key];
    if (Array.isArray(list)) {
      for (const entry of list) {
        if (isObject(entry) && typeof entry.atSec === "number") entry.atSec = round6(entry.atSec + dt);
      }
    }
  }
  if (Array.isArray(out.remove)) out.remove = out.remove.map((t) => (typeof t === "number" ? round6(t + dt) : t));
  return out;
}

/**
 * The value moved into the reel: a reference to an item of one variant gets a name of its own (two variants may save items under
 * the same name), a reference to the main-track cards of a variant points into the one list of cards of the reel, and a path
 * written as <pack>/... becomes a path in the pack's folder.
 */
export function renamed(
  value: unknown,
  scene: string,
  dir: string,
  cards: ReadonlyMap<string, number> = new Map(),
): unknown {
  if (typeof value === "string") {
    return value.startsWith(PACK) ? `${dir.replace(/\\/g, "/").replace(/\/$/, "")}/${value.slice(PACK.length)}` : value;
  }
  if (Array.isArray(value)) return value.map((v) => renamed(v, scene, dir, cards));
  if (!isObject(value)) return value;
  const out: Record<string, unknown> = {};
  const offset = typeof value.$ref === "string" ? cards.get(value.$ref) : undefined;
  for (const [k, v] of Object.entries(value)) {
    if (k === "$ref" && typeof v === "string" && v !== "project")
      out[k] = offset === undefined ? `${scene}:${v}` : "pages";
    else if (k === "index" && offset !== undefined) out[k] = offset + (typeof v === "number" ? v : 0);
    else out[k] = renamed(v, scene, dir, cards);
  }
  if (offset !== undefined && !("index" in out)) out.index = offset;
  return out;
}

/**
 * Several variants of one pack in one project, one after another. Each variant is built from its own example inputs and facts
 * (rough and style stages), its items are moved to its place in the reel, and the colour cards of all of them go on the main
 * track first (an overlay must start inside the main track). A variant's length is the length of its main-track cards, so
 * every card needs a `durationSec` (a colour card or a picture with a length).
 */
export async function buildShowreel(opts: {
  packs: LoadedPack[];
  title: string;
  aspect?: string;
  stages?: Stage[];
}): Promise<Showreel> {
  if (opts.packs.length === 0) throw new UsageError("showreel: give at least one variant");
  const stages = opts.stages ?? ["rough", "style"];
  const cards: unknown[] = [];
  const scenes: ShowreelScene[] = [];
  const body: ShowreelStep[] = [];
  let start = 0;
  const names = opts.packs.map((p) => p.variant ?? p.name);
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice !== undefined) throw new UsageError(`showreel: ${twice} is listed twice`);
  for (const pack of opts.packs) {
    const variant = pack.variant ?? pack.name;
    // the names the cards of this variant were saved under, and where its first card sits in the reel's one list of cards
    const cardNames = new Map<string, number>();
    const sequences = await exampleSequences(pack);
    let length = 0;
    for (const stage of stages) {
      const seq = sequences[stage];
      if (!seq) continue;
      for (const step of seq.steps) {
        if (LEFT_OUT.has(step.tool)) continue;
        if (step.tool === "add_clips") {
          if (step.saveAs !== null) cardNames.set(step.saveAs, cards.length);
          const list = Array.isArray(step.args.clips) ? step.args.clips : [];
          for (const card of list) {
            const seconds = isObject(card) ? card.durationSec : undefined;
            if (typeof seconds !== "number") {
              throw new UsageError(
                `showreel: ${variant} has a main-track clip without durationSec: only cards of a length fit a reel`,
              );
            }
            length += seconds;
            cards.push(renamed(card, variant, pack.dir, cardNames));
          }
          continue;
        }
        body.push({
          ...step,
          scene: variant,
          args: renamed(shifted(step.args, start), variant, pack.dir, cardNames) as Record<string, unknown>,
          saveAs: step.saveAs === null ? null : `${variant}:${step.saveAs}`,
          targets: renamed(step.targets, variant, pack.dir, cardNames) as Step["targets"],
        });
      }
    }
    length = round6(length);
    if (length <= 0) {
      throw new UsageError(`showreel: ${variant} has no main-track card with a length, so it has no place in a reel`);
    }
    scenes.push({ variant, startSec: round6(start), lengthSec: length });
    start = round6(start + length);
  }
  const first = opts.packs[0] as LoadedPack;
  const make = (tool: string, args: Record<string, unknown>, saveAs: string, revision: boolean): ShowreelStep => ({
    id: "",
    tool,
    args,
    saveAs,
    targets: [],
    rebase: "bound",
    checkpoint: null,
    quote: false,
    upload: false,
    revision,
  });
  const steps = [
    make("create_project", { title: opts.title, aspectRatio: opts.aspect ?? "16:9" }, "project", false),
    ...(cards.length ? [make("add_clips", { projectId: { $ref: "project" }, clips: cards }, "pages", true)] : []),
    ...body,
  ].map((s, i) => ({ ...s, id: `s${String(i + 1).padStart(2, "0")}` }));
  return {
    format: SEQUENCE_FORMAT,
    pack: first.name,
    packVersion: first.version,
    flow: "showreel",
    stage: "rough",
    steps,
    needsFacts: [],
    notes: [
      `showreel of ${scenes.map((s) => s.variant).join(", ")}: ${round6(start)} s in one project`,
      "The previews and the export are not in the reel: look at the result with preview_frames, then export once.",
      "Run one VN call at a time, in order: an overlay added in parallel with other edits can be refused (editor_busy).",
    ],
    scenes,
    totalSec: round6(start),
  };
}
