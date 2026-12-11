import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readFacts, readInputs } from "../src/flows/commands.js";
import type { LoadedPack } from "../src/pack/load.js";

const pack = { inputs: [{ id: "photo", role: "photo", type: "image", count: 1 }] } as unknown as LoadedPack;

async function file(name: string, text: string): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "vnd-json-"));
  const f = path.join(dir, name);
  await writeFile(f, text);
  return f;
}

describe("reading inputs.json and facts.json", () => {
  it("says a missing file is missing", async () => {
    const missing = path.join(tmpdir(), "vnd-none", "facts.json");
    await expect(readFacts(missing)).rejects.toThrow(`facts file not found: ${missing}`);
    await expect(readInputs(missing, pack)).rejects.toThrow(`inputs file not found: ${missing}`);
  });

  it("says invalid JSON is invalid and hints at Windows paths", async () => {
    const bad = await file("facts.json", '{ "image": { "path": "C:\\Users\\<you>\\a.png" } }');
    await expect(readFacts(bad)).rejects.toThrow(/facts file is not valid JSON: .*forward slashes/);
    const badInputs = await file("inputs.json", '{ "photo": "C:\\Users\\<you>\\a.png" }');
    await expect(readInputs(badInputs, pack)).rejects.toThrow(/inputs file is not valid JSON: .*forward slashes/);
  });

  it("still insists on a JSON object for inputs", async () => {
    const list = await file("inputs.json", "[1, 2]");
    await expect(readInputs(list, pack)).rejects.toThrow(`inputs file must contain a JSON object: ${list}`);
  });

  it("reads a good file", async () => {
    const good = await file("inputs.json", '{ "photo": "C:/Users/<you>/a.png" }');
    expect(await readInputs(good, pack)).toEqual({ photo: path.resolve("C:/Users/<you>/a.png") });
  });
});
