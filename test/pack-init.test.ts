import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { UsageError } from "../src/cli/errors.js";
import { findTool } from "../src/media/ffprobe.js";
import { checkPack } from "../src/pack/check/index.js";
import { initPack } from "../src/pack/init.js";
import { memoryIo } from "./helpers/io.js";

async function tmp(): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), "vnd-init-"));
}

const base = { kinds: ["video-style" as const], cawcut: false, language: "en", noCopy: false };

describe("initPack", () => {
  it("init creates 2.1 skeleton under packsRoot", async () => {
    const root = await tmp();
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: root } });
    const r = await initPack({ ...base, name: "demo" }, io);
    expect(r.pack).toBe(path.join(root, "demo"));
    for (const d of [
      "00-style-board",
      "source",
      "tokens",
      "reusable",
      "01-keyframes",
      "02-opening/frames",
      "09-camera-lighting",
    ]) {
      expect(existsSync(path.join(r.pack, d)), d).toBe(true);
    }
    for (const f of [
      "README.md",
      "manifest.json",
      "source/source.json",
      "tokens/tokens.json",
      "checklist.json",
      "feasibility.json",
      "unrecovered.json",
      "example/inputs.json",
    ]) {
      expect(existsSync(path.join(r.pack, f)), f).toBe(true);
    }
    const m = JSON.parse(await readFile(path.join(r.pack, "manifest.json"), "utf8"));
    expect(m.spec_version).toBe("2.1");
    expect(m.kind).toEqual(["video-style"]);
    expect(m.cawcut).toEqual({ enabled: false, references: [] });
    expect(m.created).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(existsSync(path.join(r.pack, "cawcut"))).toBe(false);
  });

  it("kind folders and the cawcut layer follow the options", async () => {
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: await tmp() } });
    const r = await initPack({ ...base, name: "multi", kinds: ["courseware", "clip-slicing"], cawcut: true }, io);
    for (const d of ["pages", "selection", "cawcut"]) expect(existsSync(path.join(r.pack, d)), d).toBe(true);
    expect(existsSync(path.join(r.pack, "01-keyframes"))).toBe(false);
    const m = JSON.parse(await readFile(path.join(r.pack, "manifest.json"), "utf8"));
    expect(m.docs.cawcut).toBe("cawcut/README.md");
    expect(m.cawcut.enabled).toBe(true);
  });

  it("an effects pack gets a builds folder and none of the other kind folders", async () => {
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: await tmp() } });
    const r = await initPack({ ...base, name: "fx", kinds: ["effects"] }, io);
    expect(existsSync(path.join(r.pack, "builds"))).toBe(true);
    for (const d of ["pages", "selection", "01-keyframes"]) expect(existsSync(path.join(r.pack, d)), d).toBe(false);
    const m = JSON.parse(await readFile(path.join(r.pack, "manifest.json"), "utf8"));
    expect(m.kind).toEqual(["effects"]);
  });

  it("a cover pack gets a layouts folder and none of the other kind folders", async () => {
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: await tmp() } });
    const r = await initPack({ ...base, name: "thumbs", kinds: ["cover"] }, io);
    expect(existsSync(path.join(r.pack, "layouts"))).toBe(true);
    for (const d of ["pages", "selection", "builds", "01-keyframes"])
      expect(existsSync(path.join(r.pack, d)), d).toBe(false);
    const m = JSON.parse(await readFile(path.join(r.pack, "manifest.json"), "utf8"));
    expect(m.kind).toEqual(["cover"]);
  });

  it("init refuses existing pack", async () => {
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: await tmp() } });
    await initPack({ ...base, name: "demo" }, io);
    await expect(initPack({ ...base, name: "demo" }, io)).rejects.toBeInstanceOf(UsageError);
  });

  it("rejects names that are not a single folder name", async () => {
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: await tmp() } });
    for (const name of ["", "..", "a/b", "a\\b"]) {
      await expect(initPack({ ...base, name }, io), name).rejects.toBeInstanceOf(UsageError);
    }
  });

  it("init then check reports exactly the expected gaps", async () => {
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: await tmp() } });
    const r = await initPack({ ...base, name: "demo" }, io);
    const manifest = JSON.parse(await readFile(path.join(r.pack, "manifest.json"), "utf8"));
    expect(manifest.vn.min_version).toEqual({ windows: "0.6.4.282", macos: "1.7.0 (917)" });
    const c = await checkPack(r.pack, { public: false });
    expect(c.problems).toEqual([
      { rule: "docs.missing", message: "missing doc: style-card.md" },
      { rule: "docs.missing", message: "missing doc: prompts.md" },
      { rule: "checklist.invalid", message: "checklist.json: needs 8-12 items, found 0" },
    ]);
  });

  it("macos copies source to inbox, windows does not", async () => {
    const home = await tmp();
    const src = path.join(home, "Reference.MP4");
    await writeFile(src, "video");
    const mac = memoryIo({ platform: "darwin", home, env: { STYLE_PACKS_ROOT: path.join(home, "packs") } });
    const r = await initPack({ ...base, name: "demo", source: src }, mac);
    const copy = path.join(home, "Movies", "VN", "MCP", "inbox", "demo.mp4");
    expect(r.vnInboxCopy).toBe(copy);
    expect(await readFile(copy, "utf8")).toBe("video");

    const win = memoryIo({ platform: "win32", home, env: { STYLE_PACKS_ROOT: path.join(home, "packs") } });
    const w = await initPack({ ...base, name: "demo2", source: src }, win);
    expect(w.vnInboxCopy).toBeNull();
    const source = JSON.parse(await readFile(path.join(w.pack, "source", "source.json"), "utf8"));
    expect(source.original_file).toBe(path.basename(src));
    expect(source.rights).toMatch(/^Third-party creator's work\. Reference only/);
  });

  it("missing source is a usage error", async () => {
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: await tmp() } });
    await expect(
      initPack({ ...base, name: "demo", source: path.join(await tmp(), "none.mp4") }, io),
    ).rejects.toBeInstanceOf(UsageError);
  });

  it("probe missing returns specs null with warning", async () => {
    const root = await tmp();
    const src = path.join(root, "ref.mp4");
    await writeFile(src, "video");
    const io = memoryIo({ platform: "win32", env: { STYLE_PACKS_ROOT: root, PATH: "" } });
    const r = await initPack({ ...base, name: "demo", source: src }, io);
    expect(r.specs).toBeNull();
    expect(r.warnings).toEqual([
      "ffprobe not found, reference specs not recorded. Install it: winget install Gyan.FFmpeg",
    ]);
  });

  it("init and check a pack whose name has spaces and CJK", async () => {
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: path.join(await tmp(), "my packs") } });
    const name = "city grid \u4e5d\u5bab\u683c";
    const r = await initPack({ ...base, name }, io);
    expect(path.basename(r.pack)).toBe(name);
    const c = await checkPack(r.pack, { public: false });
    expect(c.problems.map((p) => p.rule)).toEqual(["docs.missing", "docs.missing", "checklist.invalid"]);
  });
});

const realFfprobe = await findTool("ffprobe", memoryIo({ env: process.env }));

describe.skipIf(!realFfprobe)("probe with a real ffprobe", () => {
  it("records reference specs", async () => {
    const root = await tmp();
    const src = path.join(root, "ref.mp4");
    const ffmpeg = await findTool("ffmpeg", memoryIo({ env: process.env }));
    execFileSync(ffmpeg as string, [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=320x240:d=1:r=25",
      "-pix_fmt",
      "yuv420p",
      src,
    ]);
    const io = memoryIo({ env: { ...process.env, STYLE_PACKS_ROOT: root } });
    const r = await initPack({ ...base, name: "demo", source: src }, io);
    expect(r.specs).toMatchObject({ width: 320, height: 240, fps: 25, has_audio: false });
    expect(r.warnings).toEqual([]);
  });
});

describe("findTool", () => {
  it("only vnd may be a .cmd shim: an ffmpeg.cmd is not run (it would need a shell)", async () => {
    const bin = await mkdtemp(path.join(os.tmpdir(), "vnd-ft-"));
    await writeFile(path.join(bin, "ffmpeg.cmd"), "@echo x");
    await writeFile(path.join(bin, "vnd.cmd"), "@echo x");
    const io = { env: { PATH: bin }, platform: "win32" as const };
    expect(await findTool("ffmpeg", io)).toBeNull();
    expect(await findTool("vnd", io)).toBe(path.join(bin, "vnd.cmd"));
  });
});
