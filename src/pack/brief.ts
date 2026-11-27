import type { LoadedPack } from "./load.js";
import { isObject, type Json } from "./types.js";

const TOKEN_GROUPS = ["colors", "fonts", "type_scale", "spacing"];

function tokenLines(tokens: Json): string[] {
  const lines: string[] = [];
  for (const group of TOKEN_GROUPS) {
    const body = tokens[group];
    if (!isObject(body)) continue;
    for (const [name, leaf] of Object.entries(body)) {
      if (!isObject(leaf)) continue;
      const value = group === "fonts" ? leaf.family : leaf.value;
      const vnFont = group === "fonts" && leaf.vn_font_id ? `, VN font ${String(leaf.vn_font_id)}` : "";
      lines.push(`- ${group}.${name}: ${String(value)} (${String(leaf.source)}${vnFont})`);
    }
  }
  if (isObject(tokens.aspect)) lines.push(`- aspect: ${String(tokens.aspect.value)}`);
  return lines;
}

function listOrNone(v: unknown): string {
  return Array.isArray(v) && v.length
    ? v.map((x) => (isObject(x) ? String(x.resource ?? JSON.stringify(x)) : String(x))).join(", ")
    : "none";
}

/**
 * The short, deterministic production summary an agent reads instead of the whole style card.
 * Built only from the pack's data files, so the same pack always yields the same text (prompt-cache friendly).
 */
export function packBrief(pack: LoadedPack): string {
  const out: string[] = [`# Pack ${pack.name} ${pack.version} (${pack.kinds.join(", ")})`];
  if (pack.summary) out.push(pack.summary);

  out.push("", "## Tokens", ...tokenLines(pack.tokens));

  out.push("", "## Inputs");
  for (const i of pack.inputs) {
    const c = i.constraints && Object.keys(i.constraints).length ? ` ${JSON.stringify(i.constraints)}` : "";
    out.push(`- ${i.id} (${i.type}): ${i.role}${c}`);
  }

  out.push("", "## How VN makes it");
  for (const e of pack.feasibility) {
    const how = isObject(e.vn) ? ` via ${String(e.vn.tool ?? "")}` : "";
    const alt = e.alternative ? `; instead: ${String(e.alternative)}` : "";
    out.push(`- ${String(e.id)} ${String(e.name)}: ${String(e.status)}${how}${alt}`);
  }

  const vn = pack.vn;
  out.push(
    "",
    "## Cost and privacy",
    `- VN ${String(vn.min_version ?? "?")} or later`,
    `- Pro resources: ${listOrNone(vn.pro_required)}`,
    `- Credit steps (quote first): ${listOrNone(vn.credit_steps)}`,
    `- Uploads user media (ask first): ${listOrNone(vn.uploads_user_media)}`,
    `- CawCut: ${pack.cawcut ? "on (optional, quote first)" : "off"}`,
  );

  out.push("", "## Acceptance", ...pack.checklist.map((c) => `- ${c.id}: ${c.text}`));

  if (pack.unrecovered.length) {
    out.push("", "## Open questions", ...pack.unrecovered.map((u) => `- ${String(u.question)}`));
  }

  if (pack.build) {
    out.push("", "## Build", `- flow: ${pack.build.flow}`);
    for (const [k, v] of Object.entries(pack.build.params)) out.push(`- ${k}: ${String(v)}`);
  }
  return `${out.join("\n")}\n`;
}
