import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSequence } from "../../../../src/flows/index.js";
import { snapshotProblems } from "../../../../src/flows/snapshot.js";
import { checkPack } from "../../../../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../../../../src/pack/load.js";
import { planProduction } from "../../../../src/plan/plan.js";
import type { Facts, Sequence } from "../../../../src/sequence/types.js";

const VARIANTS = ["chat-gpt", "claude-chat", "v0", "claude-code", "opencode", "terminal-arcade", "agent-run"];
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
type Args = Record<string, unknown>;

const inputs = () => ({ prompt: "Make a sunset over a calm ocean", greeting: "What's on your mind today?" });
const factsOf = async (name: string): Promise<Facts> =>
  JSON.parse(await readFile(path.join(dir, "example", name), "utf8")) as Facts;
const stepsOf = (seq: Sequence, tool: string) => seq.steps.filter((s) => s.tool === tool).map((s) => s.args as Args);

describe("the effects pack ai", () => {
  it("passes pack check --public", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
  });

  it("lists every scene of the library's AI category in feasibility.json, with a status each", async () => {
    const f = JSON.parse(await readFile(path.join(dir, "feasibility.json"), "utf8")) as {
      effects: { id: string; status: string }[];
    };
    const ids = f.effects.map((e) => e.id);
    // one entry for each component of the library's AI category, under the library's own name, plus the pack's own
    for (const id of ["claude-chat", "chat-gpt", "v0", "claude-code", "opencode", "agent-run", "terminal-arcade"]) {
      expect(ids, id).toContain(id);
    }
    const variants = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8")).variants.map(
      (v: { id: string }) => v.id,
    );
    for (const e of f.effects.filter((x) => x.status !== "untested")) expect(variants, e.id).toContain(e.id);
    for (const e of f.effects) expect(["supported", "approximate", "impossible", "untested"], e.id).toContain(e.status);
  });

  it("is an effects pack whose every scene spends no credits and uploads nothing", async () => {
    for (const v of VARIANTS) {
      const pack = await loadPack(dir, v);
      expect(pack.kinds, v).toEqual(["effects"]);
      const plan = await planProduction({ pack, inputs: inputs() });
      expect(plan.inputProblems, v).toEqual([]);
      expect(plan.quoteSteps, v).toEqual([]);
      expect(plan.uploadSteps, v).toEqual([]);
    }
  });

  it("needs no VN Pro: no recipe uses the custom mask shape, and vn.pro_required stays empty", async () => {
    const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8"));
    expect(manifest.vn.pro_required).toEqual([]);
    for (const v of VARIANTS) {
      const recipe = await readFile(path.join(dir, "builds", `${v}.json`), "utf8");
      expect(recipe, v).not.toMatch(/"shape":\s*"custom"/);
    }
  });

  it("keeps words out of its SVG files, except the counting timer whose text changes every frame", async () => {
    const svgDir = path.join(dir, "reusable", "svg");
    for (const name of await readdir(svgDir)) {
      const svg = await readFile(path.join(svgDir, name), "utf8");
      expect(svg, name).toMatch(/data-vn-reason="(undrawable|per-frame|group)"/);
      if (svg.includes("<text")) {
        expect(name).toBe("ar-timer.svg");
        expect(svg, name).toContain('data-vn-reason="per-frame"');
      }
    }
  });
});

describe("the variant chat-gpt", () => {
  let pack: LoadedPack;
  let rough: Sequence;
  let style: Sequence;
  beforeAll(async () => {
    pack = await loadPack(dir, "chat-gpt");
    rough = buildSequence({ pack, inputs: inputs(), facts: await factsOf("facts.rough.json"), stage: "rough" });
    style = buildSequence({ pack, inputs: inputs(), facts: await factsOf("facts.style.json"), stage: "style" });
  });

  it("keeps the committed example sequences in step with what build generates", async () => {
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("is a 16:9 project whose page is one light colour clip as long as the scene", () => {
    const setup = buildSequence({ pack, inputs: inputs(), facts: {}, stage: "setup" });
    expect(stepsOf(setup, "create_project")[0]?.aspectRatio).toBe("16:9");
    const clips = stepsOf(rough, "add_clips")[0]?.clips as Args[];
    expect(clips).toEqual([{ color: "#FFFFFF", durationSec: 5.5 }]);
  });

  it("types the user's prompt with typewriter-cursor from 1.4 s for 2 s", () => {
    const prompt = stepsOf(rough, "add_text").find((a) => a.content === inputs().prompt);
    expect(prompt?.atSec).toBe(1.4);
    const anim = stepsOf(style, "set_animation")[0]?.textAnimation;
    expect(anim).toEqual({ id: "typewriter-cursor", durationSec: 2 });
  });

  it("adds its buttons as the pack's own SVG files, with no inline SVG", () => {
    expect(stepsOf(rough, "add_svg")).toEqual([]);
    const files = stepsOf(rough, "add_overlay")
      .flatMap((a) => (a.overlays as Args[]).map((o) => String(o.path ?? "")))
      .filter(Boolean);
    expect(files.map((f) => path.basename(f))).toEqual(["voice-button.svg", "send-button.svg"]);
  });

  it("turns the wave button into the send button with scale keyframes and a two-point custom curve", () => {
    const frames = stepsOf(style, "set_keyframes")
      .map((a) => a.keyframes as Args[])
      .find((k) => k.some((f) => f.easing === "custom"));
    expect(frames?.map((f) => f.scale)).toEqual([0.6, 1]);
    expect((frames?.[1]?.curve as { points: unknown[] } | undefined)?.points).toHaveLength(2);
    expect(frames?.some((f) => "width" in f || "height" in f)).toBe(false);
  });

  it("colours the send button with the accent input, and falls back to the default blue", async () => {
    const facts = await factsOf("facts.style.json");
    const recolour = (accent?: string) =>
      stepsOf(
        buildSequence({ pack, inputs: { ...inputs(), ...(accent ? { accent } : {}) }, facts, stage: "style" }),
        "update_overlay",
      )[0]?.svgColors;
    expect(recolour("#D97757")).toEqual([{ original: "#2563EB", color: "#D97757" }]);
    expect(recolour()).toEqual([{ original: "#2563EB", color: "#2563EB" }]);
  });

  it("masks every pill and chip as a full pill and sets the masks before any keyframes on them", () => {
    const masks = stepsOf(style, "set_mask");
    expect(masks).toHaveLength(5);
    for (const m of masks) expect(m).toMatchObject({ shape: "rectangle", cornerRadius: 100 });
    const firstMask = style.steps.findIndex((s) => s.tool === "set_mask");
    const firstKeyframes = style.steps.findIndex((s) => s.tool === "set_keyframes");
    expect(firstMask).toBeLessThan(firstKeyframes);
  });
});

describe("the variant claude-chat", () => {
  let pack: LoadedPack;
  const warm = () => ({ ...inputs(), model_name: "Standard", accent: "#D97757" });
  const seq = async (stage: "rough" | "style", input: Record<string, string> = warm()) =>
    buildSequence({
      pack,
      inputs: input,
      facts: await JSON.parse(await readFile(path.join(dir, "example", "claude-chat", `facts.${stage}.json`), "utf8")),
      stage,
    });
  beforeAll(async () => {
    pack = await loadPack(dir, "claude-chat");
  });

  it("keeps the committed example sequences in step with what build generates", async () => {
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("uses a serif greeting on a warm page and types the prompt from 1.4 s", async () => {
    const rough = await seq("rough");
    const texts = stepsOf(rough, "add_text");
    expect(texts[0]).toMatchObject({ font: "PlayfairDisplay-Regular", content: inputs().greeting });
    expect(stepsOf(rough, "add_clips")[0]?.clips).toEqual([{ color: "#F5F4EF", durationSec: 5.5 }]);
    expect(texts.find((a) => a.content === inputs().prompt)?.atSec).toBe(1.4);
  });

  it("shows the model name only when the user gives one", async () => {
    const withModel = stepsOf(await seq("rough"), "add_text").map((a) => a.content);
    const without = stepsOf(await seq("rough", { ...inputs() }), "add_text").map((a) => a.content);
    expect(withModel).toContain("Standard");
    expect(without).not.toContain("Standard");
  });

  it("recolours the send button to the warm accent by default", async () => {
    const style = await seq("style", { ...inputs() });
    expect(stepsOf(style, "update_overlay")[0]?.svgColors).toEqual([{ original: "#2563EB", color: "#D97757" }]);
  });
});

describe("the terminal variants", () => {
  const stage = async (variant: string, st: "rough" | "style") => {
    const pack = await loadPack(dir, variant);
    const read = (f: string) => readFile(path.join(dir, "example", variant, f), "utf8");
    return {
      pack,
      seq: buildSequence({
        pack,
        inputs: JSON.parse(await read("inputs.json")),
        facts: JSON.parse(await read(`facts.${st}.json`)) as Facts,
        stage: st,
      }),
    };
  };

  it("keep their committed example sequences in step with what build generates", async () => {
    for (const v of ["claude-code", "terminal-arcade"]) {
      expect(await snapshotProblems(await loadPack(dir, v)), v).toEqual([]);
    }
  });

  it("set every text in one monospaced face: JetBrains Mono, or Press Start 2P for the arcade", async () => {
    for (const [v, font] of [
      ["claude-code", "JetBrainsMono-Regular"],
      ["terminal-arcade", "PressStart2P-Regular"],
    ] as const) {
      const fonts = new Set(stepsOf((await stage(v, "rough")).seq, "add_text").map((a) => a.font));
      expect([...fonts], v).toEqual([font]);
    }
  });

  it("put the blinking block right after the typed text, from the end of the typing to the end of the scene", async () => {
    const { seq } = await stage("claude-code", "rough");
    const typed = stepsOf(seq, "add_text").find((a) => String(a.content).startsWith("build a 15 s intro"));
    const idle = seq.steps.find((s) => s.saveAs === "idle")?.args as Args | undefined;
    const block = (idle?.overlays as Args[] | undefined)?.[0];
    const chars = String(typed?.content).length;
    // the library types 18 letters a second from frame 48; the block sits 2 px after the text, which starts after "> "
    expect(block?.atSec).toBeCloseTo(1.6 + chars / 18, 5);
    expect((block?.frame as { x: number } | undefined)?.x).toBeCloseTo(
      (118 + 2 * 10.24 + 2) / 1280 + chars * 5 * 0.0016,
      3,
    );
  });

  it("type the prompt with typewriter-cursor: 18 letters a second in claude-code, 2.4 s in the arcade", async () => {
    const code = stepsOf((await stage("claude-code", "style")).seq, "set_animation")[0]?.textAnimation as Args;
    expect(code.id).toBe("typewriter-cursor");
    expect(code.durationSec).toBeCloseTo("build a 15 s intro from ~/clips in the city-grid-beat look".length / 18, 5);
    const arcade = stepsOf((await stage("terminal-arcade", "style")).seq, "set_animation")[0]?.textAnimation;
    expect(arcade).toEqual({ id: "typewriter-cursor", durationSec: 2.4 });
  });

  it("claude-code draws the library's window: a bar with three lights, a dashed panel, the mascot in the accent", async () => {
    const rough = (await stage("claude-code", "rough")).seq;
    const colours = stepsOf(rough, "add_overlay").flatMap((a) => (a.overlays as Args[]).map((o) => o.color));
    expect(colours).toEqual(expect.arrayContaining(["#3A3633", "#1B1A18", "#FF5F57", "#FEBC2E", "#28C840"]));
    const files = stepsOf(rough, "add_overlay").flatMap((a) =>
      (a.overlays as Args[]).map((o) => path.basename(String(o.path ?? ""))),
    );
    expect(files).toEqual(expect.arrayContaining(["dashed-panel.svg", "dashed-rule.svg", "claude-code-mascot.svg"]));
    const style = (await stage("claude-code", "style")).seq;
    const mascot = style.steps.find(
      (s) => s.tool === "update_overlay" && (s.args as Args).itemId && JSON.stringify(s.args).includes("mascot"),
    );
    expect((mascot?.args as Args | undefined)?.svgColors).toEqual([{ original: "#D97757", color: "#D97757" }]);
  });
});

/**
 * VN puts a new overlay (and a text on the overlay track) in the first layer that is free at its start, and refuses it when
 * it would run into a later item of that layer. Replays that rule over a rough sequence; returns the refused steps.
 */
function refusedByLanes(seq: Sequence): string[] {
  const lanes: [number, number][][] = [];
  const refused: string[] = [];
  const place = (name: string, at: number, end: number) => {
    let lane = lanes.find((l) => l.every(([a, b]) => at >= b - 1e-6 || at < a - 1e-6));
    if (!lane) {
      lane = [];
      lanes.push(lane);
    }
    if (lane.some(([a]) => a > at + 1e-6 && a < end - 1e-6)) refused.push(name);
    lane.push([at, end]);
  };
  for (const step of seq.steps) {
    const a = step.args as Args;
    if (step.tool === "add_overlay") {
      for (const o of a.overlays as Args[])
        place(String(step.saveAs), o.atSec as number, (o.atSec as number) + (o.durationSec as number));
    }
    if (step.tool === "add_text" && a.track === "overlay") {
      place(String(step.saveAs), a.atSec as number, (a.atSec as number) + (a.durationSec as number));
    }
  }
  return refused;
}

describe("every scene", () => {
  const variants = VARIANTS;
  const exampleDir = (v: string, name: string) => path.join(dir, "example", v, name);
  const read = async (v: string, name: string) => {
    const file = exampleDir(v, name);
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch {
      return JSON.parse(await readFile(path.join(dir, "example", name), "utf8"));
    }
  };

  it("keeps the overlay rows well under the ~66 at which VN for Windows refused new full-length overlays in a run (cause not confirmed)", async () => {
    for (const v of variants) {
      const pack = await loadPack(dir, v);
      const input = await read(v, "inputs.json");
      const rough = buildSequence({ pack, inputs: input, facts: await read(v, "facts.rough.json"), stage: "rough" });
      const layers = rough.steps.reduce((n, step) => {
        const a = step.args as Args;
        if (step.tool === "add_overlay") return n + (a.overlays as Args[]).length;
        return step.tool === "add_text" && a.track === "overlay" ? n + 1 : n;
      }, 0);
      expect(layers, v).toBeLessThanOrEqual(60);
    }
  });

  it("adds no overlay that VN would put in a layer where it runs into a later item", async () => {
    for (const v of variants) {
      const pack = await loadPack(dir, v);
      const input = await read(v, "inputs.json");
      const rough = buildSequence({ pack, inputs: input, facts: await read(v, "facts.rough.json"), stage: "rough" });
      expect(refusedByLanes(rough), v).toEqual([]);
    }
  });

  it("starts no keyframe of an item before the item starts (VN refuses it)", async () => {
    for (const v of variants) {
      const pack = await loadPack(dir, v);
      const input = await read(v, "inputs.json");
      const rough = buildSequence({ pack, inputs: input, facts: await read(v, "facts.rough.json"), stage: "rough" });
      const style = buildSequence({ pack, inputs: input, facts: await read(v, "facts.style.json"), stage: "style" });
      const starts = new Map<string, number[]>();
      for (const step of rough.steps) {
        if (!step.saveAs) continue;
        const list = starts.get(step.saveAs) ?? [];
        const args = step.args as Args;
        if (step.tool === "add_text") list.push(args.atSec as number);
        if (step.tool === "add_overlay") for (const o of args.overlays as Args[]) list.push(o.atSec as number);
        starts.set(step.saveAs, list);
      }
      for (const step of style.steps.filter((x) => x.tool === "set_keyframes")) {
        const target = (step.args as Args).itemId as { $ref: string; index: number };
        const first = ((step.args as Args).keyframes as { atSec: number }[])[0]?.atSec ?? 0;
        const start = starts.get(target.$ref)?.[target.index];
        expect(start, `${v} ${target.$ref}[${target.index}] has a start`).toBeDefined();
        expect(first, `${v} ${target.$ref}[${target.index}]`).toBeGreaterThanOrEqual(start as number);
      }
    }
  });
});

describe("the variant agent-run", () => {
  let pack: LoadedPack;
  const run = async (stage: "rough" | "style") =>
    buildSequence({
      pack,
      inputs: JSON.parse(await readFile(path.join(dir, "example", "agent-run", "inputs.json"), "utf8")),
      facts: JSON.parse(await readFile(path.join(dir, "example", "agent-run", `facts.${stage}.json`), "utf8")) as Facts,
      stage,
    });
  beforeAll(async () => {
    pack = await loadPack(dir, "agent-run");
  });

  it("keeps the committed example sequences in step with what build generates", async () => {
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  const overlaysOf = async (file: string) =>
    (await run("rough")).steps
      .filter((x) => x.tool === "add_overlay")
      .flatMap((x) => (x.args as Args).overlays as Args[])
      .filter((o) => String(o.path ?? "").endsWith(file));

  it("runs the four tool rows at the library's frames: a spinner from each start to its end, then a check", async () => {
    const ends = [
      [2.433, 2.9],
      [3.067, 3.833],
      [4, 4.4],
      [4.567, 5.633],
    ];
    for (const [i, [t0, t1]] of ends.entries()) {
      const [row] = await overlaysOf(`ar-status-${i + 1}.svg`);
      expect(row?.atSec).toBe(0);
      const svg = await readFile(path.join(dir, "reusable", "svg", `ar-status-${i + 1}.svg`), "utf8");
      // the spinner shows from t0 for t1 - t0, the check from t1
      expect(svg).toContain(`begin="${t0}s" dur="${((t1 as number) - (t0 as number)).toFixed(3)}s"`);
      expect(svg).toContain(`begin="${t1}s" dur="1000s"`);
    }
  });

  it("counts the header clock from the first status frame, one value a frame, up to 27.7s", async () => {
    const [timer] = await overlaysOf("ar-timer.svg");
    expect(timer?.atSec).toBe(0);
    const svg = await readFile(path.join(dir, "reusable", "svg", "ar-timer.svg"), "utf8");
    // the first value shows at frame 16 of the run
    expect(svg).toContain('>0.0s<set attributeName="visibility" to="visible" begin="0.533s"');
    expect(svg).toContain('data-vn-reason="per-frame"');
    expect(svg.match(/<text /g)).toHaveLength(279);
    expect(svg).toContain(">27.7s<");
  });

  it("shows the answer only after the last tool row has finished, and scrolls it up 279 px under the header", async () => {
    const style = await run("style");
    const answer = /^(heading|para|bullet_|code|fix_)/;
    const kf = stepsOf(style, "set_keyframes").filter((a) => answer.test((a.itemId as { $ref: string }).$ref));
    expect(kf.length).toBeGreaterThan(7);
    for (const a of kf) {
      const frames = a.keyframes as { atSec: number; opacity: number; y?: number }[];
      expect(frames.find((k) => k.opacity > 0)?.atSec ?? 0).toBeGreaterThan(5.633);
    }
    const heading = kf.find((a) => (a.itemId as { $ref: string }).$ref === "heading")?.keyframes as { y: number }[];
    const ys = heading.map((k) => k.y);
    expect((ys[0] as number) - (ys.at(-1) as number)).toBeCloseTo(279 / 720, 3);
  });

  it("keeps its texts on the text track and fades a scrolling text out before it reaches the header", async () => {
    const rough = await run("rough");
    expect(stepsOf(rough, "add_text").filter((t) => t.track === "overlay")).toEqual([]);
    const order = rough.steps.map((x) => x.saveAs);
    expect(order.indexOf("cover_head")).toBeGreaterThan(order.indexOf("code_box"));
    // the bubble scrolls out of the panel during the answer: it is gone before its centre passes the header (y 99/720)
    const bubble = stepsOf(await run("style"), "set_keyframes").find(
      (a) => (a.itemId as { $ref: string }).$ref === "bubble_text",
    )?.keyframes as { opacity: number; y: number }[];
    for (const k of bubble) if (k.y < 99 / 720) expect(k.opacity).toBe(0);
  });
});

describe("limits the review found", () => {
  const build = async (v: string, stage: "rough" | "style", extra: Record<string, string> = {}) => {
    const pack = await loadPack(dir, v);
    const read = async (name: string) => {
      try {
        return JSON.parse(await readFile(path.join(dir, "example", v, name), "utf8"));
      } catch {
        return JSON.parse(await readFile(path.join(dir, "example", name), "utf8"));
      }
    };
    return buildSequence({
      pack,
      inputs: { ...(await read("inputs.json")), ...extra },
      facts: await read(`facts.${stage}.json`),
      stage,
    });
  };
  const longPrompt = "a".repeat(30).split("").join(" ").padEnd(119, "x");

  it("refuses a prompt longer than each scene's box holds", async () => {
    for (const v of VARIANTS) {
      await expect(build(v, "rough", { prompt: longPrompt }), v).rejects.toThrow(/prompt/);
    }
  });

  it("refuses a greeting wider than the terminal's left column", async () => {
    await expect(build("claude-code", "rough", { greeting: "x".repeat(40) })).rejects.toThrow(/greeting/);
  });

  it("uses the accent input for the citation chip and the terminal title", async () => {
    const cite = (await build("agent-run", "rough", { accent: "#D97757" })).steps.find((x) => x.saveAs === "cite_1");
    expect((cite?.args as Args | undefined)?.color).toBe("#D97757");
    const title = stepsOf(await build("claude-code", "rough", { accent: "#3FB950" }), "add_text")[0];
    expect(title?.color).toBe("#3FB950");
  });
});

describe("the variants v0 and opencode", () => {
  it("keep their committed example sequences in step with what build generates", async () => {
    for (const v of ["v0", "opencode"]) expect(await snapshotProblems(await loadPack(dir, v)), v).toEqual([]);
  });

  it("v0 turns the microphone into the white send button and lets the accent replace its white", async () => {
    const pack = await loadPack(dir, "v0");
    const facts = JSON.parse(await readFile(path.join(dir, "example", "v0", "facts.style.json"), "utf8")) as Facts;
    const recolour = (extra: Record<string, string>) =>
      stepsOf(buildSequence({ pack, inputs: { ...inputs(), ...extra }, facts, stage: "style" }), "update_overlay")[0]
        ?.svgColors;
    expect(recolour({})).toEqual([{ original: "#FFFFFF", color: "#FFFFFF" }]);
    expect(recolour({ accent: "#3FB950" })).toEqual([{ original: "#FFFFFF", color: "#3FB950" }]);
    const rough = buildSequence({ pack, inputs: inputs(), facts: { projectId: "p" }, stage: "rough" });
    const files = stepsOf(rough, "add_overlay")
      .flatMap((a) => (a.overlays as Args[]).map((o) => path.basename(String(o.path ?? ""))))
      .filter(Boolean);
    expect(files.filter((f) => f !== "chevron-down.svg")).toEqual(["mic-button.svg", "send-square.svg"]);
    // the arrow after the project name always shows; the one after the model name only with a model name
    expect(files.filter((f) => f === "chevron-down.svg")).toHaveLength(1);
    const withModel = buildSequence({
      pack,
      inputs: { ...inputs(), model_name: "VN Design" },
      facts: { projectId: "p" },
      stage: "rough",
    });
    const arrows = stepsOf(withModel, "add_overlay")
      .flatMap((a) => a.overlays as Args[])
      .filter((o) => String(o.path ?? "").endsWith("chevron-down.svg"));
    expect(arrows).toHaveLength(2);
  });

  it("opencode shows the library's block wordmark and types the query after the placeholder", async () => {
    const pack = await loadPack(dir, "opencode");
    const rough = buildSequence({ pack, inputs: inputs(), facts: { projectId: "p" }, stage: "rough" });
    const files = stepsOf(rough, "add_overlay").flatMap((a) =>
      (a.overlays as Args[]).map((o) => path.basename(String(o.path ?? ""))),
    );
    expect(files).toContain("opencode-wordmark.svg");
    expect(stepsOf(rough, "add_text").some((a) => a.font === "PressStart2P-Regular")).toBe(false);
    const idle = rough.steps.find((s) => s.saveAs === "idle")?.args as Args | undefined;
    const frame = ((idle?.overlays as Args[] | undefined)?.[0]?.frame ?? {}) as { x: number };
    // the query starts after the 16 letters of "Ask anything... ", 32 px into the box at x 140
    const queryX = (172 + 16 * 6 * 2.048) / 1280;
    expect(frame.x).toBeCloseTo(queryX + 2 / 1280 + (inputs().prompt.length * 6 * 2.048) / 1280, 3);
  });
});

describe("the optional logo input", () => {
  const logo = path.join(dir, "reusable", "svg", "idle-block.svg");
  const rough = async (v: string, extra: Record<string, string> = {}) => {
    const pack = await loadPack(dir, v);
    const input = JSON.parse(await readFile(path.join(dir, "example", v, "inputs.json"), "utf8"));
    return buildSequence({ pack, inputs: { ...input, ...extra }, facts: { projectId: "p" }, stage: "rough" });
  };
  const logoOverlays = (seq: Sequence) =>
    seq.steps.filter((s) => s.saveAs === "logo").flatMap((s) => (s.args as Args).overlays as Args[]);

  it("adds no picture of the user's when they give no logo", async () => {
    for (const v of ["v0", "claude-code", "opencode"]) expect(logoOverlays(await rough(v)), v).toEqual([]);
    const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8"));
    expect(manifest.inputs.find((i: { id: string }) => i.id === "logo")).toMatchObject({
      type: "image",
      optional: true,
    });
  });

  it("places the user's logo where the library shows a mark, and makes room for it", async () => {
    for (const v of ["v0", "claude-code", "opencode"]) {
      const overlays = logoOverlays(await rough(v, { logo }));
      expect(overlays, v).toHaveLength(1);
      expect(path.normalize(String(overlays[0]?.path)), v).toBe(path.normalize(logo));
    }
    const model = (seq: Sequence) => stepsOf(seq, "add_text").find((a) => a.content === "VN Design")?.x as number;
    expect(model(await rough("v0", { logo }))).toBeGreaterThan(model(await rough("v0")));
    // the user's logo takes the place of the mark the pack copies from the library
    const saved = (seq: Sequence) => seq.steps.map((x) => x.saveAs);
    expect(saved(await rough("claude-code"))).toContain("mascot");
    expect(saved(await rough("claude-code", { logo }))).not.toContain("mascot");
    expect(saved(await rough("opencode"))).toContain("wordmark");
    expect(saved(await rough("opencode", { logo }))).not.toContain("wordmark");
  });
});
