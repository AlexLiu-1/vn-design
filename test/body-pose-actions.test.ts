import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { readInputs } from "../src/flows/commands.js";
import { checkPack } from "../src/pack/check/index.js";
import { readJson } from "../src/pack/files.js";
import { type LoadedPack, loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import { samplePackDir } from "./helpers/pack.js";

/**
 * The sample pack body-pose-actions is script-driven: its own Python engine draws a figure from angle tables and writes
 * plans for VN. These tests check what vn-design can see without running that engine: the pack passes the public
 * check, it loads without a recipe, and every action only names poses the pack has.
 */
const dir = samplePackDir("video-style", "body-pose-actions");
/** A JSON file of the pack, read as the shape the caller says it has (the tests below check the values). */
const json = async <T>(rel: string): Promise<T> => (await readJson(path.join(dir, rel))) as T;
let pack: LoadedPack;

type Poses = { side?: Record<string, unknown>; front?: Record<string, unknown> };
type Action = { view: string; keys?: Array<string | [string, number]> };
/** The folders that hold actions and poses: the general library and one for each scenario. */
const LIBRARIES = [
  { path: "reusable", actions: 19 },
  { path: "scenarios/autoshow", actions: 10 },
  { path: "scenarios/parkour", actions: 5 },
  { path: "scenarios/sore-throat-care", actions: 3 },
  { path: "scenarios/office-desk", actions: 8 },
];

/** Whether a pose table (the scenario ones may have no front view) holds the pose, in either view. */
const hasPose = (table: Poses, pose: string) => pose in (table.side ?? {}) || pose in (table.front ?? {});

/** The actions and the poses of each library, read once. */
const libs: Array<{ path: string; count: number; actions: Record<string, Action>; poses: Poses }> = [];

beforeAll(async () => {
  pack = await loadPack(dir);
  for (const lib of LIBRARIES) {
    const { actions } = await json<{ actions: Record<string, Action> }>(`${lib.path}/actions.json`);
    libs.push({ path: lib.path, count: lib.actions, actions, poses: await json<Poses>(`${lib.path}/poses.json`) });
  }
});

describe("the sample pack body-pose-actions", () => {
  it("passes pack check --public: spec 2.1, English, no private paths", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
  });

  it("is a script-driven pack with three optional inputs", () => {
    expect(pack.name).toBe("body-pose-actions");
    expect(pack.build).toBeFalsy();
    expect(pack.inputs.map((i) => `${i.id}:${i.type}`)).toEqual([
      "timeline:json",
      "character:image",
      "background:colour",
    ]);
    expect(pack.inputs.every((i) => i.optional === true)).toBe(true);
  });

  it("follows the vn-design layout: the data files, the reusable library and the example", async () => {
    for (const f of ["checklist.json", "feasibility.json", "unrecovered.json", "rules.json", "verification.json"]) {
      expect(await readFile(path.join(dir, f), "utf8"), f).toContain("{");
    }
    const inputs = await readInputs(path.join(dir, "example", "inputs.json"), pack);
    expect(Object.keys(inputs).sort()).toEqual(["background", "timeline"]);
    // its sample inputs plan cleanly, and nothing is spent or uploaded
    const plan = await planProduction({ pack, inputs });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
    expect(await readdir(path.join(dir, "reusable"))).toEqual(["actions.json", "cast.json", "poses.json", "rig.json"]);
  });

  it("has 45 actions: 19 in the library, 10 for the car show, 5 for parkour, 3 for the sore-throat story and 8 for the office desk", () => {
    for (const lib of libs) expect(Object.keys(lib.actions), lib.path).toHaveLength(lib.count);
  });

  it("names, in every action, only poses that the pose tables of its library or the general library hold, whatever the view", () => {
    const general = libs[0]?.poses as Poses;
    for (const lib of libs) {
      for (const [name, a] of Object.entries(lib.actions)) {
        for (const key of a.keys ?? []) {
          const pose = Array.isArray(key) ? key[0] : key;
          const known = [lib.poses, general].some((table) => hasPose(table, pose));
          expect(known, `${lib.path}: ${name} uses pose ${pose}`).toBe(true);
        }
      }
    }
  });

  it("keeps the palette of the bust-face-expressions pack in the tokens", async () => {
    const tokens = await json<{ colors: { background: { value: string }; skin: { value: string } } }>(
      "tokens/tokens.json",
    );
    expect(tokens.colors.background.value).toBe("#1B2644");
    expect(tokens.colors.skin.value).toBe("#F2C4A3");
  });

  it("has four render styles, each with its palette in the engine tokens and a style board", async () => {
    const tokens = await json<{
      outline: { colors: Record<string, string> };
      skeleton: { colors: Record<string, string> };
      tube: { colors: Record<string, string> };
    }>("engine/tokens.json");
    expect(tokens.outline.colors.background).toBe("#FFFFFF");
    expect(tokens.skeleton.colors.background).toBe("#000000");
    expect(tokens.tube.colors.background).toBeTruthy();
    expect(Object.keys(tokens.outline)).toEqual(expect.arrayContaining(["colors", "ink", "shape"]));
    const board = await readdir(path.join(dir, "00-style-board"));
    expect(board).toEqual(
      expect.arrayContaining(["style-board.jpg", "style-board-outline.jpg", "style-board-tube.jpg"]),
    );
  });

  it("ships the sheets for the general actions as pictures", async () => {
    const sheets = await readdir(path.join(dir, "example", "sheets"));
    expect(sheets.filter((f) => f.endsWith(".png")).length).toBeGreaterThanOrEqual(13);
  });
});
