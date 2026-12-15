import {
  VN_PLATFORMS,
  includes,
  isObject,
  nonEmpty
} from "./chunk-3KI3ZWQ5.mjs";
import {
  UsageError
} from "./chunk-5XCWF63A.mjs";

// src/pack/version.ts
var PLATFORM_LABEL = { windows: "Windows", macos: "macOS" };
var DEFAULT_MIN_VERSION = { windows: "0.6.4.282", macos: "1.7.0 (917)" };
var normalize = (v) => v.trim().replace(/^(\d+(?:\.\d+)*)\s*\((\d+)\)$/, "$1.$2");
var isVersion = (text) => /^\d+(\.\d+)*$/.test(normalize(text));
function compareVersions(a, b) {
  const parts = (v) => normalize(v).split(".").map((p) => /^\d+$/.test(p) ? Number(p) : -1);
  const pa = parts(a);
  const pb = parts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
function readWorkspaceLine(text) {
  const raw = /\bVN (\d+(?:\.\d+)+(?:\s*\(\d+\))?)/.exec(text)?.[1];
  const version = raw === void 0 ? void 0 : normalize(raw);
  const platform = /\bon (windows|macos)\b/i.exec(text)?.[1]?.toLowerCase();
  return { ...version ? { version } : {}, ...platform ? { platform } : {} };
}
function checkPlatformFlag(value) {
  if (value !== void 0 && !includes(VN_PLATFORMS, value)) {
    throw new UsageError(`--platform must be ${VN_PLATFORMS.join(" or ")}`);
  }
  return value;
}
function parseVnRuntime(versionOrLine, platform, hostOs) {
  const line = readWorkspaceLine(versionOrLine);
  const version = isVersion(versionOrLine) ? normalize(versionOrLine) : line.version;
  if (!version) {
    throw new UsageError("--vn-version must be a version like 0.7.1.304 or the first line of get_workspace");
  }
  const chosen = checkPlatformFlag(platform) ?? line.platform ?? (includes(VN_PLATFORMS, hostOs) ? hostOs : void 0);
  if (!chosen) throw new UsageError("give --platform windows or macos (VN does not run on this computer's system)");
  return { version, platform: chosen };
}
function minVersionFor(min, platform) {
  const text = isObject(min) ? min[platform] : min;
  return nonEmpty(text) ? text.trim() : void 0;
}
function minVersionText(min) {
  if (nonEmpty(min)) return min.trim();
  const parts = VN_PLATFORMS.flatMap(
    (p) => isObject(min) && nonEmpty(min[p]) ? [`${PLATFORM_LABEL[p]} ${min[p].trim()}`] : []
  );
  return parts.length ? parts.join(", ") : "?";
}
function vnVersionWarning(minVersion, run) {
  const min = minVersionFor(minVersion, run.platform);
  if (min === void 0) {
    return `the pack names no oldest VN for ${run.platform}: VN ${run.version} is not compared`;
  }
  if (!isVersion(run.version) || !isVersion(min)) {
    return `VN ${run.version} cannot be compared with the pack's oldest VN for ${run.platform} (${min})`;
  }
  return compareVersions(run.version, min) < 0 ? `VN ${run.version} is older than the oldest this pack is meant for on ${run.platform} (${min}): some steps may fail or look different; update VN or check each step with preview_frames` : null;
}

export {
  DEFAULT_MIN_VERSION,
  compareVersions,
  readWorkspaceLine,
  checkPlatformFlag,
  parseVnRuntime,
  minVersionText,
  vnVersionWarning
};
