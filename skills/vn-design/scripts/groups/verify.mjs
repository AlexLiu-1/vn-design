import {
  expectOf
} from "../chunks/verify-expect.mjs";
import {
  packAt
} from "../chunks/flows.mjs";
import "../chunks/sequence-facts.mjs";
import "../chunks/recipe-output.mjs";
import "../chunks/svg-files.mjs";
import "../chunks/sequence-invariants.mjs";
import "../chunks/svg-audit.mjs";
import "../chunks/util-spans.mjs";
import "../chunks/pack-load.mjs";
import "../chunks/palette-map.mjs";
import "../chunks/svg-root.mjs";
import "../chunks/text-faces.mjs";
import {
  aspectValue
} from "../chunks/flows-geometry.mjs";
import "../chunks/cli-files.mjs";
import "../chunks/text-chars.mjs";
import {
  findTool
} from "../chunks/media-ffprobe.mjs";
import "../chunks/util-colour.mjs";
import "../chunks/util-round.mjs";
import {
  isObject
} from "../chunks/pack-types.mjs";
import {
  exists,
  isDir,
  readJson
} from "../chunks/pack-files.mjs";
import {
  platformInfo
} from "../chunks/platform.mjs";
import {
  parseCommandArgs
} from "../chunks/cli-args.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/cli-main.mjs";

// src/verify/commands.ts
import path2 from "node:path";

// src/doctor/doctor.ts
import { open, readFile, realpath } from "node:fs/promises";
import path from "node:path";
var MIN_NODE_MAJOR = 22;
var PACKAGE_SEARCH_DEPTH = 6;
async function isVnDesign(file) {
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
      if (pkg !== null) return JSON.parse(pkg).name === "vn-design";
      const up = path.dirname(dir);
      if (up === dir) break;
      dir = up;
    }
    return false;
  } catch {
    return null;
  }
}
async function checkVnd(io) {
  const vnd = await findTool("vnd", io);
  if (!vnd) {
    return {
      id: "vnd",
      status: "info",
      detail: "vnd is not on PATH; the skills run the bundled script, so this is optional"
    };
  }
  const ours = await isVnDesign(vnd);
  if (ours === null) return { id: "vnd", status: "info", detail: `${vnd} is on PATH but could not be read` };
  return ours ? { id: "vnd", status: "ok", detail: vnd } : { id: "vnd", status: "warn", detail: `${vnd} is on PATH but does not look like vn-design` };
}
async function runDoctor(opts, io) {
  const checks = [];
  const version = opts.nodeVersion ?? process.versions.node;
  const major = Number(version.split(".")[0]);
  checks.push(
    major >= MIN_NODE_MAJOR ? { id: "node", status: "ok", detail: `Node ${version}` } : { id: "node", status: "fail", detail: `Node ${version}; vn-design needs ${MIN_NODE_MAJOR} or later` }
  );
  const platform = platformInfo(io);
  checks.push(
    await isDir(platform.packsRoot) ? { id: "packs_root", status: "ok", detail: platform.packsRoot } : { id: "packs_root", status: "warn", detail: `${platform.packsRoot} does not exist yet; pack init creates it` }
  );
  const skill = path.join(io.home, ".claude", "skills", "vn-design", "SKILL.md");
  checks.push(
    await exists(skill) ? { id: "skills", status: "ok", detail: path.dirname(skill) } : {
      id: "skills",
      status: "warn",
      detail: `the vn-design skill was not found in ${path.dirname(path.dirname(skill))}`
    }
  );
  checks.push(await checkVnd(io));
  if (opts.path === "make") {
    const ffmpeg = await findTool("ffmpeg", io);
    checks.push(
      ffmpeg ? { id: "ffmpeg", status: "ok", detail: ffmpeg } : { id: "ffmpeg", status: "warn", detail: `not found; install it yourself: ${platform.ffmpegInstallHint}` }
    );
  }
  checks.push({
    id: "vn",
    status: "info",
    detail: "ask the agent to call get_workspace: it shows whether VN's MCP server answers, sign-in and VN Pro"
  });
  return { ok: !checks.some((c) => c.status === "fail"), checks };
}

// src/verify/export.ts
var DURATION_TOLERANCE_SEC = 0.2;
var ASPECT_TOLERANCE = 0.01;
var NO_PICTURE = "no picture in the spec";
var AUTOMATIC = "not checked: VN's automatic choice";
function verifyExport(opts) {
  const { spec, expect } = opts;
  const picture = spec.width !== void 0 && spec.height !== void 0;
  const size = picture ? `${spec.width}x${spec.height}` : "";
  const wantsAspect = expect.aspect !== void 0 && expect.aspect !== "original";
  const checks = [
    expect.durationSec === void 0 ? { id: "duration", ok: true, detail: "not checked: the pack states no duration" } : {
      id: "duration",
      ok: Math.abs(spec.durationSec - expect.durationSec) <= DURATION_TOLERANCE_SEC,
      detail: `${spec.durationSec} s, expected ${expect.durationSec} s`
    },
    !wantsAspect ? { id: "aspect", ok: true, detail: AUTOMATIC } : !picture ? { id: "aspect", ok: false, detail: NO_PICTURE } : {
      id: "aspect",
      ok: Math.abs(spec.width / spec.height - aspectValue(expect.aspect)) / aspectValue(expect.aspect) <= ASPECT_TOLERANCE,
      detail: `${size}, expected ${expect.aspect}`
    },
    expect.resolution === void 0 ? { id: "resolution", ok: true, detail: AUTOMATIC } : !picture ? { id: "resolution", ok: false, detail: NO_PICTURE } : {
      id: "resolution",
      ok: Math.min(spec.width, spec.height) === expect.resolution,
      detail: `short edge ${Math.min(spec.width, spec.height)}, expected ${expect.resolution}`
    },
    { id: "audio", ok: spec.hasAudio, detail: spec.hasAudio ? "has audio" : "no audio track" }
  ];
  return { status: checks.every((c) => c.ok) ? "pass" : "fail", checks, remainingChecks: expect.checklistIds };
}

// src/verify/commands.ts
function expectations(pack) {
  const e = pack.build ? expectOf(pack, pack.build) : void 0;
  if (!e) throw new UsageError(`pack ${pack.name} has no build.expect`);
  return e;
}
function checkSpec(spec) {
  const num = (k) => isObject(spec) && typeof spec[k] === "number" && Number.isFinite(spec[k]);
  const picture = ["width", "height", "fps"].map((k) => isObject(spec) && spec[k] !== void 0);
  const wholePicture = picture.every(Boolean) ? ["width", "height", "fps"].every(num) : !picture.some(Boolean);
  if (!isObject(spec) || !num("durationSec") || typeof spec.hasAudio !== "boolean" || !wholePicture) {
    throw new UsageError(
      "spec needs durationSec (a number) and hasAudio (true or false); width, height and fps (numbers) all together for a video, none for a sound-only file"
    );
  }
  return spec;
}
var verify = async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    { spec: { type: "string" }, pack: { type: "string" }, variant: { type: "string" } },
    0
  );
  if (typeof values.spec !== "string" || typeof values.pack !== "string") {
    throw new UsageError("--spec <file> and --pack <pack> are required");
  }
  const specFile = path2.resolve(io.cwd, values.spec);
  const spec = checkSpec(await readJson(specFile));
  const pack = await packAt(values.pack, io, { variant: values.variant });
  const expect = expectations(pack);
  const r = verifyExport({ spec, expect });
  const text = [
    `export ${r.status}`,
    ...r.checks.map((c) => `- ${c.ok ? "ok" : "FAIL"} ${c.id}: ${c.detail}`),
    `still to check by eye: ${r.remainingChecks.join(", ")}`
  ].join("\n");
  return { exit: r.status === "pass" ? 0 : 1, result: r, text };
};
var doctor = async (args, io) => {
  const { values } = parseCommandArgs(args, { path: { type: "string", default: "produce" } }, 0);
  if (values.path !== "produce" && values.path !== "make") throw new UsageError("--path must be produce or make");
  const r = await runDoctor({ path: values.path }, io);
  const text = r.checks.map((c) => `${c.status.padEnd(4)} ${c.id}: ${c.detail}`).join("\n");
  return { exit: r.ok ? 0 : 1, result: r, text };
};
registerCommand("verify-export", verify);
registerCommand("doctor", doctor, { defaultFormat: "text" });
export {
  checkSpec,
  expectations
};
