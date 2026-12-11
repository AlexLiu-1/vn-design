import path from "node:path";
import { describe, expect, it } from "vitest";
import { platformInfo } from "../src/platform/index.js";

const home = path.resolve("/home-for-test");

describe("platformInfo", () => {
  it("windows defaults", () => {
    const p = platformInfo({ platform: "win32", env: {}, home });
    expect(p).toEqual({
      os: "windows",
      packsRoot: path.join(home, "Videos", "StylePacks"),
      vnInboxDir: null,
      ffmpegInstallHint: "winget install Gyan.FFmpeg",
      videoCutout: true,
    });
  });

  it("macos defaults", () => {
    const p = platformInfo({ platform: "darwin", env: {}, home });
    expect(p).toEqual({
      os: "macos",
      packsRoot: path.join(home, "Movies", "StylePacks"),
      vnInboxDir: path.join(home, "Movies", "VN", "MCP", "inbox"),
      ffmpegInstallHint: "brew install ffmpeg",
      videoCutout: true,
    });
  });

  it("STYLE_PACKS_ROOT overrides root on both", () => {
    const root = path.resolve("/custom/packs");
    for (const platform of ["win32", "darwin"] as const) {
      expect(platformInfo({ platform, env: { STYLE_PACKS_ROOT: root }, home }).packsRoot).toBe(root);
    }
  });

  it("empty STYLE_PACKS_ROOT is ignored", () => {
    expect(platformInfo({ platform: "win32", env: { STYLE_PACKS_ROOT: "" }, home }).packsRoot).toBe(
      path.join(home, "Videos", "StylePacks"),
    );
  });

  it("linux is reported but not special-cased", () => {
    const p = platformInfo({ platform: "linux", env: {}, home });
    expect(p.os).toBe("linux");
    expect(p.packsRoot).toBe(path.join(home, "StylePacks"));
    expect(p.vnInboxDir).toBeNull();
    expect(p.ffmpegInstallHint).toBe("Install ffmpeg with your package manager");
  });
});
