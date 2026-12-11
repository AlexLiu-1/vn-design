/**
 * How editable a VN project is, from its dump (`vn-design.project-dump/1`): which scenes are made of SVG rather than VN
 * items, which SVG files lack a reason or break the SVG rules, how many overlay layers are on screen at once, and which
 * groups of still colour blocks could be one SVG (`steps`). It reads the dump and the SVG files it names; it judges
 * nothing VN-side and changes nothing.
 */

import { readText } from "../pack/files.js";
import { stillGroups } from "../pack/still-groups.js";
import { auditSvg } from "../svg/audit.js";
import { round3 as round } from "../util/round.js";
import { type Span, spansOverlap } from "../util/spans.js";
import { type ProjectDump, parseDump } from "./dump.js";

export interface ProjectAudit {
  ok: boolean;
  /** Each main-track clip: how many VN items (texts, colour blocks, library stickers) and SVG overlays show during it. */
  scenes: { index: number; startSec: number; endSec: number; vnItems: number; svgOverlays: number; svgOnly: boolean }[];
  /** Each SVG file the project uses: its reason and the problems svg audit finds. */
  svgs: { source: string; file: string; reason: string | null; problems: string[] }[];
  /** The most overlay layers (overlays and texts) on screen at one time. */
  peakLayers: { count: number; atSec: number };
  /** Groups of still colour blocks with the same time: candidates for one SVG with `steps` (a choice, not a rule). */
  mergeable: { atSec: number; durationSec: number; overlays: number[] }[];
  problems: string[];
  notes: string[];
}

/** Audit a project dump; `read` reads an SVG file (injected for tests). */
export async function auditProject(
  raw: unknown,
  read: (file: string) => Promise<string | undefined> = readText,
): Promise<ProjectAudit> {
  const d: ProjectDump = parseDump(raw);
  const list = d.overlays ?? [];
  const overlays = list.map((o) => ({ o, startSec: o.atSec, endSec: o.atSec + o.durationSec }));
  const texts: Span[] = (d.texts ?? []).map((t) => ({ startSec: t.atSec, endSec: t.atSec + t.durationSec }));
  const problems: string[] = [];
  const notes: string[] = [];

  const scenes = d.main.map((c, index) => {
    const here = overlays.filter((x) => spansOverlap(x, c));
    const svgOverlays = here.filter((x) => x.o.type === "svg").length;
    const vnItems =
      here.filter((x) => x.o.type === "color" || x.o.type === "sticker").length +
      texts.filter((t) => spansOverlap(t, c)).length;
    const svgOnly = svgOverlays > 0 && vnItems === 0;
    if (svgOnly) {
      problems.push(
        `scene ${index + 1} (${round(c.startSec)}-${round(c.endSec)} s) shows only SVG overlays: build its parts from VN items`,
      );
    }
    return { index: index + 1, startSec: c.startSec, endSec: c.endSec, vnItems, svgOverlays, svgOnly };
  });

  const sources = [...new Set(overlays.filter((x) => x.o.type === "svg" && x.o.source).map((x) => String(x.o.source)))];
  const svgs = await Promise.all(
    sources.map(async (source) => {
      const file = d.assets?.[source] ?? "";
      const text = file ? await read(file) : undefined;
      if (text === undefined) return { source, file, reason: null, problems: ["the SVG file cannot be read"] };
      const audit = auditSvg(text);
      return { source, file, reason: audit.reason, problems: audit.problems.map((p) => `${p.message} [${p.rule}]`) };
    }),
  );
  for (const s of svgs) for (const p of s.problems) problems.push(`SVG ${s.source} (${s.file}): ${p}`);

  // the most layers at once: a sweep over the start and end of every overlay and text
  const edges = [...overlays, ...texts].flatMap((x) => [
    { at: x.startSec, step: 1 },
    { at: x.endSec, step: -1 },
  ]);
  edges.sort((a, b) => a.at - b.at || a.step - b.step);
  let count = 0;
  const peakLayers = { count: 0, atSec: 0 };
  for (const e of edges) {
    count += e.step;
    if (count > peakLayers.count) Object.assign(peakLayers, { count, atSec: round(e.at) });
  }

  const mergeable = stillGroups(list);
  for (const m of mergeable) {
    notes.push(
      `${m.overlays.length} still colour blocks share ${m.atSec}-${round(m.atSec + m.durationSec)} s ` +
        `(overlays ${m.overlays.join(", ")}): one SVG with steps would save layers, if the user will not edit them one by one`,
    );
  }
  return { ok: problems.length === 0, scenes, svgs, peakLayers, mergeable, problems, notes };
}

/** The audit as lines for a person. */
export function projectAuditText(a: ProjectAudit): string {
  const lines = [
    `scenes: ${a.scenes.length}, SVG-only: ${a.scenes.filter((s) => s.svgOnly).length}`,
    `SVG files: ${a.svgs.length} (${a.svgs.map((s) => `${s.source}: ${s.reason ?? "no reason"}`).join(", ") || "none"})`,
    `most layers at once: ${a.peakLayers.count} at ${a.peakLayers.atSec} s`,
  ];
  if (a.problems.length) lines.push("PROBLEMS:", ...a.problems.map((p) => `- ${p}`));
  if (a.notes.length) lines.push("NOTES:", ...a.notes.map((n) => `- ${n}`));
  if (!a.problems.length) lines.push("OK");
  return lines.join("\n");
}
