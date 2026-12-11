import path from "node:path";
import type { Io } from "../cli/io.js";

export type OsKind = "windows" | "macos" | "linux";

/** Every platform difference lives here; other modules never test the platform themselves. */
export interface PlatformInfo {
  os: OsKind;
  /** Where style packs live; STYLE_PACKS_ROOT overrides it. */
  packsRoot: string;
  /** VN's MCP inbox that reference media must be copied into, or null when VN reads any user path. */
  vnInboxDir: string | null;
  ffmpegInstallHint: string;
  /** Whether VN can cut out a person from video on this platform. */
  videoCutout: boolean;
}

/** Paths and hints for the platform the CLI runs on. */
export function platformInfo(io: Pick<Io, "platform" | "env" | "home">): PlatformInfo {
  const override = io.env.STYLE_PACKS_ROOT;
  const root = (fallback: string) => (override ? override : fallback);
  switch (io.platform) {
    case "win32":
      return {
        os: "windows",
        packsRoot: root(path.join(io.home, "Videos", "StylePacks")),
        vnInboxDir: null,
        ffmpegInstallHint: "winget install Gyan.FFmpeg",
        videoCutout: true,
      };
    case "darwin":
      return {
        os: "macos",
        packsRoot: root(path.join(io.home, "Movies", "StylePacks")),
        vnInboxDir: path.join(io.home, "Movies", "VN", "MCP", "inbox"),
        ffmpegInstallHint: "brew install ffmpeg",
        videoCutout: true,
      };
    default:
      return {
        os: "linux",
        packsRoot: root(path.join(io.home, "StylePacks")),
        vnInboxDir: null,
        ffmpegInstallHint: "Install ffmpeg with your package manager",
        videoCutout: false,
      };
  }
}
