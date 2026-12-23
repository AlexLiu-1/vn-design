import { describe, expect, it } from "vitest";
import { checkVerification } from "../src/pack/check/data.js";
import { checkPack } from "../src/pack/check/index.js";
import { baseManifest, type MakePackOptions, makePack } from "./helpers/pack.js";

const vn = (patch: Record<string, unknown>) => ({ ...(baseManifest().vn as object), ...patch });
const tokens = (t: unknown) => ({ "tokens/tokens.json": JSON.stringify(t) });
const checklist = (n: number) => ({
  "checklist.json": JSON.stringify({ items: Array.from({ length: n }, (_, i) => ({ id: `C${i + 1}`, text: "t" })) }),
});
const inputWith = (constraints: unknown) => ({ inputs: [{ id: "title", role: "title", type: "text", constraints }] });

interface Case {
  rule: string;
  message: string;
  pack: MakePackOptions;
  public?: boolean;
}

const cases: Case[] = [
  {
    rule: "inputs.constraints",
    message: "inputs[0].constraints: minCount is greater than maxCount",
    pack: { manifest: inputWith({ minCount: 12, maxCount: 3 }) },
  },
  {
    rule: "inputs.constraints",
    message: "inputs[0].constraints: minCount must be a positive integer",
    pack: { manifest: inputWith({ minCount: 1.5 }) },
  },
  {
    rule: "inputs.constraints",
    message: "inputs[0].constraints: unknown key maxWords",
    pack: { manifest: inputWith({ maxWords: 3 }) },
  },
  {
    rule: "inputs.constraints",
    message: "inputs[0].constraints: maxChars must be a positive number",
    pack: { manifest: inputWith({ maxChars: 0 }) },
  },
  {
    rule: "inputs.constraints",
    message: "inputs[0].constraints: aspect must look like 9:16",
    pack: { manifest: inputWith({ aspect: "tall" }) },
  },
  {
    rule: "inputs.constraints",
    message: "inputs[0].constraints: minSec is greater than maxSec",
    pack: { manifest: inputWith({ minSec: 20, maxSec: 10 }) },
  },
  {
    rule: "inputs.constraints",
    message: "inputs[0].constraints: formats must be a non-empty list of strings",
    pack: { manifest: inputWith({ formats: [] }) },
  },
  {
    rule: "vn.pro_fallback",
    message: "vn.pro_required[0] needs resource, kind and free_fallback (string or null)",
    pack: { manifest: { vn: vn({ pro_required: [{ resource: "fx_1" }] }) } },
  },
  {
    rule: "vn.pro_fallback",
    message: "vn.pro_required[0] has no free fallback: explain why in note",
    pack: {
      manifest: { vn: vn({ pro_required: [{ resource: "fx_1", kind: "effect", free_fallback: null, note: "" }] }) },
    },
  },
  {
    rule: "tokens.file",
    message: "tokens/tokens.json: missing or not valid JSON",
    pack: { files: { "tokens/tokens.json": "{broken" } },
  },
  {
    rule: "tokens.file",
    message: "tokens/tokens.json: unknown token group shadows",
    pack: { files: tokens({ shadows: {} }) },
  },
  {
    rule: "tokens.source",
    message: "token colors.accent: source must be one of measured, seen, inferred, chosen, unknown",
    pack: { files: tokens({ colors: { accent: { value: "#FFCC00", source: "guess", from: "x" } } }) },
  },
  {
    rule: "tokens.source",
    message: "token fonts.title: needs family",
    pack: { files: tokens({ fonts: { title: { source: "unknown" } } }) },
  },
  {
    rule: "tokens.source",
    message: "token colors.accent: needs from (where it was measured or seen)",
    pack: { files: tokens({ colors: { accent: { value: "#FFCC00", source: "measured" } } }) },
  },
  {
    rule: "tokens.source",
    message: "token aspect: needs value",
    pack: { files: tokens({ aspect: { source: "unknown" } }) },
  },
  {
    rule: "checklist.invalid",
    message: "checklist.json: missing or not valid JSON",
    pack: { files: { "checklist.json": null } },
  },
  { rule: "checklist.invalid", message: "checklist.json: needs 8-12 items, found 7", pack: { files: checklist(7) } },
  { rule: "checklist.invalid", message: "checklist.json: needs 8-12 items, found 13", pack: { files: checklist(13) } },
  {
    rule: "checklist.invalid",
    message: "checklist.json: items[0] needs an id like C1 and text",
    pack: {
      files: {
        "checklist.json": JSON.stringify({
          items: [{ id: "one", text: "t" }, ...Array.from({ length: 7 }, (_, i) => ({ id: `C${i + 2}`, text: "t" }))],
        }),
      },
    },
  },
  {
    rule: "checklist.invalid",
    message: "checklist.json: duplicate id C1",
    pack: {
      files: {
        "checklist.json": JSON.stringify({ items: Array.from({ length: 8 }, () => ({ id: "C1", text: "t" })) }),
      },
    },
  },
  {
    rule: "feasibility.invalid",
    message: "feasibility.json: effects[0] needs id, name and status (supported, approximate, impossible, untested)",
    pack: { files: { "feasibility.json": JSON.stringify({ effects: [{ id: "E1", name: "grid", status: "maybe" }] }) } },
  },
  {
    rule: "feasibility.invalid",
    message: "feasibility.json: duplicate id E1",
    pack: {
      files: {
        "feasibility.json": JSON.stringify({
          effects: [
            { id: "E1", name: "a", status: "supported" },
            { id: "E1", name: "b", status: "untested" },
          ],
        }),
      },
    },
  },
  {
    rule: "unrecovered.invalid",
    message: "unrecovered.json: items[0] needs question and how_to_confirm",
    pack: { files: { "unrecovered.json": JSON.stringify({ items: [{ question: "font?" }] }) } },
  },
  {
    rule: "example.invalid",
    message: "example/inputs.json: missing or not valid JSON",
    pack: { files: { "example/inputs.json": "{broken" } },
  },
  {
    rule: "example.invalid",
    message: "example/inputs.json: unknown input subtitle",
    pack: { files: { "example/inputs.json": JSON.stringify({ title: "a", subtitle: "b" }) } },
  },
  {
    rule: "tokens.card_mismatch",
    message: "style-card.md does not mention token colors.accent (#FFCC00)",
    pack: { files: { "style-card.md": "# Style card\n\nTitles in Inter.\n" } },
  },
  {
    rule: "verification.invalid",
    message:
      "verification.json: runs[0] needs date (YYYY-MM-DD), platform (windows or macos), vn_version, checked, not_checked and result (pass, partial, fail)",
    pack: { files: { "verification.json": JSON.stringify({ runs: [{ date: "yesterday", platform: "linux" }] }) } },
  },
  {
    rule: "verification.invalid",
    message: "verification.json: not valid JSON",
    pack: { files: { "verification.json": "{runs:" } },
  },
];

describe("what a public pack may contain", () => {
  /** The rule and the place of each problem a public check finds, without the explaining text. */
  const problemsOf = async (opts: MakePackOptions) =>
    (await checkPack(await makePack(opts), { public: true })).problems.map(
      (p) => `${p.rule} ${/ in ([^:\s]+:\d+)/.exec(p.message)?.[1] ?? p.message}`,
    );

  it("flags an absolute user path in a text file, only with --public", async () => {
    const opts = { files: { "example/plan.json": `{"path": "${"/Users"}/someone/Movies/pack/a.svg"}` } };
    expect(await problemsOf(opts)).toEqual(["public.user_path example/plan.json:1"]);
    expect((await checkPack(await makePack(opts), { public: false })).problems).toEqual([]);
  });

  it("flags text in another script in a pack that is in English or says nothing, and names the first line", async () => {
    const found = await problemsOf({ files: { "README.md": "# demo\n\nHello\n\u4f60\u597d\n" } });
    expect(found).toEqual(["public.non_english README.md:4"]);
    expect(
      await problemsOf({ files: { "tools/make.py": "# \u0436\u0443\u0440\u043d\u0430\u043b\nprint(1)\n" } }),
    ).toHaveLength(1);
  });

  it("lets Greek letters stand as symbols in English text", async () => {
    const files = { "README.md": "# demo\n\nPulse width 5 \u03bcs, angle \u03c6, area \u03c0r2.\n" };
    expect(await problemsOf({ files })).toEqual([]);
  });

  it("lets a pack that declares another language have its own text", async () => {
    const files = { "README.md": "# demo\n\n\u4f60\u597d\n", "source/source.json": JSON.stringify({ language: "zh" }) };
    expect(await problemsOf({ files })).toEqual([]);
    expect(
      await problemsOf({ files: { ...files, "source/source.json": JSON.stringify({ language: "auto" }) } }),
    ).toEqual([]);
  });

  it("warns about an input type the spec does not know, and accepts colour and json", async () => {
    const input = (type: string) => ({ inputs: [{ id: "x", role: "x", type, count: 1 }] });
    const warn = async (type: string) =>
      (await checkPack(await makePack({ manifest: input(type) }), { public: true })).warnings.map((w) => w.rule);
    expect(await warn("colour")).not.toContain("inputs.type");
    expect(await warn("json")).not.toContain("inputs.type");
    expect(await warn("color")).toContain("inputs.type");
  });
});

describe("pack data files baseline", () => {
  it("valid 2.1 pack passes", async () => {
    expect((await checkPack(await makePack(), { public: true })).problems).toEqual([]);
  });

  it("accepts valid constraints, pro fallbacks and verification runs", async () => {
    const dir = await makePack({
      manifest: {
        ...inputWith({
          maxChars: 12,
          minChars: 1,
          aspect: "9:16",
          minPixels: 1080,
          minSec: 10,
          maxSec: 60,
          formats: ["png"],
        }),
        vn: vn({
          pro_required: [
            { resource: "fx_1", kind: "effect", free_fallback: "fx_2", note: "" },
            { resource: "fx_3", kind: "effect", free_fallback: null, note: "no free look-alike" },
          ],
        }),
      },
      files: {
        "verification.json": JSON.stringify({
          runs: [
            {
              date: "2026-12-05",
              platform: "windows",
              vn_version: "0.6.4.278",
              inputs: "example/inputs.json",
              checked: ["export decoded"],
              not_checked: ["macOS"],
              result: "pass",
              notes: "",
            },
          ],
        }),
      },
    });
    expect((await checkPack(dir, { public: false })).problems).toEqual([]);
  });

  it("tokens_card ignores CRLF and case", async () => {
    const dir = await makePack({ files: { "style-card.md": "# Card\r\n\r\nAccent #ffcc00,\r\ntitles in INTER.\r\n" } });
    expect((await checkPack(dir, { public: false })).problems).toEqual([]);
  });

  it("skips the style-card comparison when style-card.md is missing", async () => {
    const r = await checkPack(await makePack({ files: { "style-card.md": null } }), { public: false });
    expect(r.problems.map((p) => p.rule)).toEqual(["docs.missing"]);
  });

  it("origin and license are not required, with or without --public", async () => {
    const dir = await makePack({
      manifest: { assets: [{ path: "reusable/logo.png", rights: "reusable", for_generation: false }] },
      files: { "reusable/font.ttf": "x", "example/city.jpg": "x" },
    });
    expect((await checkPack(dir, { public: false })).problems).toEqual([]);
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
  });
});

describe.each(cases)("rule $rule", (c) => {
  it(`reports: ${c.message}`, async () => {
    const r = await checkPack(await makePack(c.pack), { public: c.public ?? false });
    expect(r.problems).toContainEqual({ rule: c.rule, message: c.message });
  });
});

describe("verification.json runs", () => {
  const run = (patch: Record<string, unknown> = {}) => ({
    date: "2026-12-05",
    platform: "windows",
    vn_version: "0.7.0.300",
    inputs: "defaults",
    checked: ["built in VN"],
    not_checked: ["a long product name"],
    result: "pass",
    ...patch,
  });
  const messages = (runs: unknown[], variants: string[] = []) =>
    checkVerification(true, { runs }, variants).map((p) => p.message);
  const at = (i: number, d: string) => `verification.json: runs[${i}]${d}`;

  it("accepts runs that name a variant of the pack once each, and a pass with nothing left unchecked", () => {
    expect(messages([run({ variant: "a" }), run({ variant: "b" })], ["a", "b"])).toEqual([]);
    expect(messages([run({ not_checked: [] })])).toEqual([]);
  });

  it.each([
    [
      "a partial run that lists nothing unchecked",
      [run({ result: "partial", not_checked: [] })],
      [],
      [at(0, " is partial: list what it did not check in not_checked")],
    ],
    [
      "a variant the pack does not have",
      [run({ variant: "x" })],
      ["a", "b"],
      [at(0, ".variant: x is not a variant of this pack (a, b)")],
    ],
    [
      "a variant in a pack without variants",
      [run({ variant: "x" })],
      [],
      [at(0, ".variant: x is not a variant of this pack (it has no variants)")],
    ],
    ["a variant that is not a name", [run({ variant: 3 })], ["a"], [at(0, ".variant: must be the id of a variant")]],
    [
      "two runs for one variant",
      [run({ variant: "a" }), run({ variant: "a" })],
      ["a"],
      [at(1, ".variant: a already has a run (runs[0]); keep one run for each variant")],
    ],
  ])("refuses %s", (_name, runs, variants, expected) => {
    expect(messages(runs, variants)).toEqual(expected);
  });
});
