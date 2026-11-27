import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { main, registerCommand } from "../src/cli/main.js";
import { memoryIo } from "./helpers/io.js";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };

registerCommand("test ok", async () => ({ exit: 0, result: { ok: true }, text: "OK" }));
registerCommand("test boom", async () => {
  throw new Error("boom");
});

describe("cli main", () => {
  it("prints version", async () => {
    const io = memoryIo();
    expect(await main(["--version"], io)).toBe(0);
    expect(JSON.parse(io.out.join(""))).toEqual({ version: pkg.version });
  });

  it("unknown command exits 2", async () => {
    const io = memoryIo();
    expect(await main(["nope"], io)).toBe(2);
    expect(JSON.parse(io.err.join(""))).toEqual({ error: { code: "usage", message: "unknown command: nope" } });
  });

  it("text format", async () => {
    const io = memoryIo();
    expect(await main(["test", "ok", "--format", "text"], io)).toBe(0);
    expect(io.out.join("")).toBe("OK\n");
  });

  it("json format is the default", async () => {
    const io = memoryIo();
    expect(await main(["test", "ok"], io)).toBe(0);
    expect(JSON.parse(io.out.join(""))).toEqual({ ok: true });
  });

  it("unexpected error exits 2 with code internal", async () => {
    const io = memoryIo();
    expect(await main(["test", "boom"], io)).toBe(2);
    const err = JSON.parse(io.err.join("")) as { error: { code: string; message: string } };
    expect(err.error.code).toBe("internal");
    expect(err.error.message).toBe("boom");
  });
});
