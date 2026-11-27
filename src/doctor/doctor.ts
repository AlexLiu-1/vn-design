import path from "node:path";
import type { Io } from "../cli/io.js";
import { findTool } from "../media/ffprobe.js";
import { exists, isDir } from "../pack/files.js";
import { platformInfo } from "../platform/index.js";

export interface DoctorCheck {
  id: string;
  status: "ok" | "warn" | "fail" | "info";
  detail: string;
}

const MIN_NODE_MAJOR = 22;

/**
 * Local readiness for one of the two paths: "produce" (make videos from packs: Node and VN only) or "make"
 * (build packs: ffmpeg recommended). VN itself is checked by the agent with get_workspace.
 */
export async function runDoctor(
  opts: { path: "produce" | "make"; nodeVersion?: string },
  io: Io,
): Promise<{ ok: boolean; checks: DoctorCheck[] }> {
  const checks: DoctorCheck[] = [];
  const version = opts.nodeVersion ?? process.versions.node;
  const major = Number(version.split(".")[0]);
  checks.push(
    major >= MIN_NODE_MAJOR
      ? { id: "node", status: "ok", detail: `Node ${version}` }
      : { id: "node", status: "fail", detail: `Node ${version}; vn-design needs ${MIN_NODE_MAJOR} or later` },
  );

  const platform = platformInfo(io);
  checks.push(
    (await isDir(platform.packsRoot))
      ? { id: "packs_root", status: "ok", detail: platform.packsRoot }
      : { id: "packs_root", status: "warn", detail: `${platform.packsRoot} does not exist yet; pack init creates it` },
  );

  const skill = path.join(io.home, ".claude", "skills", "vn-design", "SKILL.md");
  checks.push(
    (await exists(skill))
      ? { id: "skills", status: "ok", detail: path.dirname(skill) }
      : { id: "skills", status: "warn", detail: `vn-design skills not found in ${path.dirname(path.dirname(skill))}` },
  );

  if (opts.path === "make") {
    const ffmpeg = await findTool("ffmpeg", io);
    checks.push(
      ffmpeg
        ? { id: "ffmpeg", status: "ok", detail: ffmpeg }
        : { id: "ffmpeg", status: "warn", detail: `not found; install it yourself: ${platform.ffmpegInstallHint}` },
    );
  }

  checks.push({
    id: "vn",
    status: "info",
    detail: "ask the agent to call get_workspace: it shows whether VN's MCP server answers, sign-in and VN Pro",
  });
  return { ok: !checks.some((c) => c.status === "fail"), checks };
}
