// src/platform/index.ts
import path from "node:path";
function platformInfo(io) {
  const override = io.env.STYLE_PACKS_ROOT;
  const root = (fallback) => override ? override : fallback;
  switch (io.platform) {
    case "win32":
      return {
        os: "windows",
        packsRoot: root(path.join(io.home, "Videos", "StylePacks")),
        vnInboxDir: null,
        ffmpegInstallHint: "winget install Gyan.FFmpeg",
        videoCutout: true
      };
    case "darwin":
      return {
        os: "macos",
        packsRoot: root(path.join(io.home, "Movies", "StylePacks")),
        vnInboxDir: path.join(io.home, "Movies", "VN", "MCP", "inbox"),
        ffmpegInstallHint: "brew install ffmpeg",
        videoCutout: true
      };
    default:
      return {
        os: "linux",
        packsRoot: root(path.join(io.home, "StylePacks")),
        vnInboxDir: null,
        ffmpegInstallHint: "Install ffmpeg with your package manager",
        videoCutout: false
      };
  }
}

export {
  platformInfo
};
