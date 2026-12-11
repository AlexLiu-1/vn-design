import { open, readFile, realpath } from "node:fs/promises";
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

/** How far up from a linked program to look for its package.json. */
const PACKAGE_SEARCH_DEPTH = 6;

/**
 * Whether a vnd found on PATH is this program: its first kilobytes name vn-design (the Windows npm shim does), or, for a
 * link into an installed package (macOS and Linux), the nearest package.json above the real file names vn-design.
 * null when the file cannot be read.
 */
async function isVnDesign(file: string): Promise<boolean | null> {
  try {
    const handle = await open(file, "r");
    try {
      const buf = Buffer.alloc(4096);
      const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
      if (buf.subarray(0, bytesRead).toString("utf8").includes("vn-design")) return true;
    } finally {
      await handle.close();
    }
    let dir = path.dirname(await realpath(file));
    for (let i = 0; i < PACKAGE_SEARCH_DEPTH; i++) {
      const pkg = await readFile(path.join(dir, "package.json"), "utf8").catch(() => null);
      if (pkg !== null) return (JSON.parse(pkg) as { name?: unknown }).name === "vn-design";
      const up = path.dirname(dir);
      if (up === dir) break;
      dir = up;
    }
    return false;
  } catch {
    return null;
  }
}

/** The skills run the bundled script, so a vnd on PATH is a convenience; one that is not ours would confuse the commands. */
async function checkVnd(io: Pick<Io, "env" | "platform">): Promise<DoctorCheck> {
  const vnd = await findTool("vnd", io);
  if (!vnd) {
    return {
      id: "vnd",
      status: "info",
      detail: "vnd is not on PATH; the skills run the bundled script, so this is optional",
    };
  }
  const ours = await isVnDesign(vnd);
  if (ours === null) return { id: "vnd", status: "info", detail: `${vnd} is on PATH but could not be read` };
  return ours
    ? { id: "vnd", status: "ok", detail: vnd }
    : { id: "vnd", status: "warn", detail: `${vnd} is on PATH but does not look like vn-design` };
}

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
      : {
          id: "skills",
          status: "warn",
          detail: `the vn-design skill was not found in ${path.dirname(path.dirname(skill))}`,
        },
  );

  checks.push(await checkVnd(io));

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
