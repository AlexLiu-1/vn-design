import { readdir } from "node:fs/promises";
import type { ToolInfo } from "./mcp.js";

/** What the public repository may know about VN's tools: names and parameter names, no descriptions. */
export interface Capabilities {
  platform: string;
  vnVersion: string;
  tools: { name: string; params: string[]; revision: boolean; maxCredits: boolean }[];
}

export interface CapabilityDiff {
  added: string[];
  removed: string[];
  changed: { tool: string; addedParams: string[]; removedParams: string[] }[];
}

export function capabilitiesOf(tools: ToolInfo[], platform: string, vnVersion: string): Capabilities {
  return {
    platform,
    vnVersion,
    tools: tools
      .map((t) => {
        const params = Object.keys(t.inputSchema?.properties ?? {}).sort();
        return {
          name: t.name,
          params,
          revision: params.includes("expectedRevision"),
          maxCredits: params.includes("maxCredits"),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export function diffCapabilities(before: Capabilities, after: Capabilities): CapabilityDiff {
  const was = new Map(before.tools.map((t) => [t.name, t.params]));
  const now = new Map(after.tools.map((t) => [t.name, t.params]));
  const changed: CapabilityDiff["changed"] = [];
  for (const [tool, params] of now) {
    const old = was.get(tool);
    if (!old) continue;
    const addedParams = params.filter((p) => !old.includes(p));
    const removedParams = old.filter((p) => !params.includes(p));
    if (addedParams.length || removedParams.length) changed.push({ tool, addedParams, removedParams });
  }
  return {
    added: [...now.keys()].filter((n) => !was.has(n)).sort(),
    removed: [...was.keys()].filter((n) => !now.has(n)).sort(),
    changed,
  };
}

/** Compare dotted versions number by number; a part that is not a number sorts first. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : -1));
  const pb = b.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : -1));
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** The newest capability file of a platform in a folder, other than `exclude`, as a file name; null when there is none. */
export async function latestCapabilityFile(dir: string, platform: string, exclude: string): Promise<string | null> {
  const names = (await readdir(dir).catch(() => [])).filter(
    (n) => n.startsWith(`${platform}-`) && n.endsWith(".json") && n !== exclude,
  );
  const version = (n: string) => n.slice(platform.length + 1, -".json".length);
  names.sort((a, b) => compareVersions(version(b), version(a)));
  return names[0] ?? null;
}
