import {
  parseDump,
  stillGroups
} from "../chunks/pack-still-groups.mjs";
import {
  StepList
} from "../chunks/sequence-invariants.mjs";
import {
  auditSvg
} from "../chunks/svg-audit.mjs";
import {
  spansOverlap
} from "../chunks/util-spans.mjs";
import {
  readManifest,
  themedTokens
} from "../chunks/pack-load.mjs";
import {
  themeArg
} from "../chunks/palette-map.mjs";
import "../chunks/svg-root.mjs";
import "../chunks/flows-geometry.mjs";
import {
  folderArg,
  readJsonInput,
  writeOut
} from "../chunks/cli-files.mjs";
import {
  isHex
} from "../chunks/util-colour.mjs";
import {
  round3
} from "../chunks/util-round.mjs";
import {
  isObject
} from "../chunks/pack-types.mjs";
import {
  readJson,
  readText
} from "../chunks/pack-files.mjs";
import {
  parseCommandArgs
} from "../chunks/cli-args.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/cli-main.mjs";

// src/project/commands.ts
import path from "node:path";

// src/project/audit.ts
async function auditProject(raw, read = readText) {
  const d = parseDump(raw);
  const list = d.overlays ?? [];
  const overlays = list.map((o) => ({ o, startSec: o.atSec, endSec: o.atSec + o.durationSec }));
  const texts = (d.texts ?? []).map((t) => ({ startSec: t.atSec, endSec: t.atSec + t.durationSec }));
  const problems = [];
  const notes = [];
  const scenes = d.main.map((c, index) => {
    const here = overlays.filter((x) => spansOverlap(x, c));
    const svgOverlays = here.filter((x) => x.o.type === "svg").length;
    const vnItems = here.filter((x) => x.o.type === "color" || x.o.type === "sticker").length + texts.filter((t) => spansOverlap(t, c)).length;
    const svgOnly = svgOverlays > 0 && vnItems === 0;
    if (svgOnly) {
      problems.push(
        `scene ${index + 1} (${round3(c.startSec)}-${round3(c.endSec)} s) shows only SVG overlays: build its parts from VN items`
      );
    }
    return { index: index + 1, startSec: c.startSec, endSec: c.endSec, vnItems, svgOverlays, svgOnly };
  });
  const sources = [...new Set(overlays.filter((x) => x.o.type === "svg" && x.o.source).map((x) => String(x.o.source)))];
  const svgs = await Promise.all(
    sources.map(async (source) => {
      const file = d.assets?.[source] ?? "";
      const text = file ? await read(file) : void 0;
      if (text === void 0) return { source, file, reason: null, problems: ["the SVG file cannot be read"] };
      const audit = auditSvg(text);
      return { source, file, reason: audit.reason, problems: audit.problems.map((p) => `${p.message} [${p.rule}]`) };
    })
  );
  for (const s of svgs) for (const p of s.problems) problems.push(`SVG ${s.source} (${s.file}): ${p}`);
  const edges = [...overlays, ...texts].flatMap((x) => [
    { at: x.startSec, step: 1 },
    { at: x.endSec, step: -1 }
  ]);
  edges.sort((a, b) => a.at - b.at || a.step - b.step);
  let count = 0;
  const peakLayers = { count: 0, atSec: 0 };
  for (const e of edges) {
    count += e.step;
    if (count > peakLayers.count) Object.assign(peakLayers, { count, atSec: round3(e.at) });
  }
  const mergeable = stillGroups(list);
  for (const m of mergeable) {
    notes.push(
      `${m.overlays.length} still colour blocks share ${m.atSec}-${round3(m.atSec + m.durationSec)} s (overlays ${m.overlays.join(", ")}): one SVG with steps would save layers, if the user will not edit them one by one`
    );
  }
  return { ok: problems.length === 0, scenes, svgs, peakLayers, mergeable, problems, notes };
}
function projectAuditText(a) {
  const lines = [
    `scenes: ${a.scenes.length}, SVG-only: ${a.scenes.filter((s) => s.svgOnly).length}`,
    `SVG files: ${a.svgs.length} (${a.svgs.map((s) => `${s.source}: ${s.reason ?? "no reason"}`).join(", ") || "none"})`,
    `most layers at once: ${a.peakLayers.count} at ${a.peakLayers.atSec} s`
  ];
  if (a.problems.length) lines.push("PROBLEMS:", ...a.problems.map((p) => `- ${p}`));
  if (a.notes.length) lines.push("NOTES:", ...a.notes.map((n) => `- ${n}`));
  if (!a.problems.length) lines.push("OK");
  return lines.join("\n");
}

// src/project/recolor.ts
var RECOLOR_FORMAT = "vn-design.recolor/1";
var TEXT_COLOURS = ["color", "strokeColor", "backgroundColor", "shadowColor"];
function colourMap(raw) {
  if (!isObject(raw)) throw new UsageError("a colour map is an object of #RRGGBB to #RRGGBB");
  const map = /* @__PURE__ */ new Map();
  for (const [from, to] of Object.entries(raw)) {
    const a = from.toUpperCase();
    const b = typeof to === "string" ? to.toUpperCase() : "";
    if (!isHex(a, true) || !isHex(b, true))
      throw new UsageError(`colour map: ${from} -> ${String(to)} is not #RRGGBB -> #RRGGBB`);
    map.set(a, b);
  }
  return map;
}
function themeMap(tokens, themed) {
  const from = isObject(tokens.colors) ? tokens.colors : {};
  const to = isObject(themed.colors) ? themed.colors : {};
  const map = /* @__PURE__ */ new Map();
  for (const [role, leaf] of Object.entries(from)) {
    const a = isObject(leaf) ? leaf.value : void 0;
    const b = isObject(to[role]) ? to[role].value : void 0;
    if (typeof a === "string" && typeof b === "string" && a.toUpperCase() !== b.toUpperCase()) {
      map.set(a.toUpperCase(), b.toUpperCase());
    }
  }
  return map;
}
function swap(map, value) {
  if (typeof value !== "string") return void 0;
  const v = value.toUpperCase();
  const whole = map.get(v);
  if (whole) return whole;
  const base = v.length === 9 ? map.get(v.slice(0, 7)) : void 0;
  return base ? base.slice(0, 7) + v.slice(7) : void 0;
}
var HEX_IN_TEXT = /#[0-9a-fA-F]{6}\b/g;
async function recolor(raw, map, projectId, read = readText) {
  const d = parseDump(raw);
  const list = new StepList();
  const skipped = [];
  const add = (tool, args, note) => list.add(tool, { projectId, ...args }, { note });
  const reach = (itemId, what) => {
    if (!itemId) skipped.push({ what, why: "the dump gives no itemId" });
    return Boolean(itemId);
  };
  const overlays = d.overlays ?? [];
  const sources = [...new Set(overlays.flatMap((o) => o.type === "svg" && o.source ? [o.source] : []))];
  const fileColours = new Map(
    await Promise.all(
      sources.map(async (source) => {
        const file = d.assets?.[source];
        const text = file ? await read(file) : void 0;
        return [source, [...new Set((text?.match(HEX_IN_TEXT) ?? []).map((h) => h.toUpperCase()))]];
      })
    )
  );
  d.main.forEach((c, i) => {
    const colour = c.type === "color" ? swap(map, c.color) : void 0;
    if (colour && reach(c.itemId, `main clip ${i}`)) {
      add("set_clip_appearance", { itemId: c.itemId, color: colour }, `main clip ${i}: the new colour`);
    }
  });
  overlays.forEach((o, i) => {
    const what = `overlay ${i}`;
    if (o.type === "color") {
      const colour = swap(map, o.color);
      if (colour && reach(o.itemId, what))
        add("set_clip_appearance", { itemId: o.itemId, color: colour }, `${what}: the new colour`);
    } else if (o.type === "svg" || o.type === "sticker") {
      const svgColors = svgSwaps(o, map, o.source ? fileColours.get(o.source) ?? [] : []);
      if (svgColors.length) {
        if (reach(o.itemId, what)) add("update_overlay", { itemId: o.itemId, svgColors }, `${what}: its colours`);
      } else if (o.type === "sticker" && !o.svgColors?.length && map.size) {
        skipped.push({ what, why: "a library sticker's own colours are not in the dump: recolour it in VN" });
      }
    }
  });
  for (const [i, t] of (d.texts ?? []).entries()) {
    const what = `text ${i}`;
    if (t.keyframes?.length) {
      let changed = false;
      const keyframes = t.keyframes.map((k) => ({
        atSec: k.atSec,
        ...Object.fromEntries(
          TEXT_COLOURS.flatMap((f) => {
            const v = k[f] ?? t[f];
            const to = swap(map, v);
            if (to) changed = true;
            return v === void 0 ? [] : [[f, to ?? v]];
          })
        )
      }));
      if (changed && reach(t.itemId, what)) {
        add(
          "set_keyframes",
          { itemId: t.itemId, keyframes },
          `${what}: new colours at every keyframe (it has keyframes)`
        );
      }
    } else {
      const look = textSwaps(t, map);
      if (Object.keys(look).length && reach(t.itemId, what))
        add("update_text", { itemId: t.itemId, ...look }, `${what}: its colours`);
    }
  }
  return { format: RECOLOR_FORMAT, steps: list.steps, skipped };
}
function textSwaps(t, map) {
  return Object.fromEntries(
    TEXT_COLOURS.flatMap((f) => {
      const v = swap(map, t[f]);
      return v ? [[f, v]] : [];
    })
  );
}
function svgSwaps(o, map, inFile) {
  const shown = new Map((o.svgColors ?? []).map((c) => [c.original.toUpperCase(), c.color.toUpperCase()]));
  return [.../* @__PURE__ */ new Set([...shown.keys(), ...inFile])].flatMap((original) => {
    const color = swap(map, shown.get(original) ?? original);
    return color ? [{ original, color }] : [];
  });
}

// src/project/commands.ts
var projectAudit = async (args, io) => {
  const { positionals } = parseCommandArgs(args, {}, 1);
  const { json } = await readJsonInput(io, positionals[0], "give the project dump file", "project dump");
  const a = await auditProject(json);
  return { exit: a.ok ? 0 : 1, result: a, text: projectAuditText(a) };
};
registerCommand("project audit", projectAudit);
var recolorCommand = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      map: { type: "string" },
      pack: { type: "string" },
      theme: { type: "string" },
      palette: { type: "string" },
      project: { type: "string" },
      out: { type: "string" }
    },
    1
  );
  if (typeof values.project !== "string") throw new UsageError("--project <projectId> is required");
  const { json } = await readJsonInput(io, positionals[0], "give the project dump file", "project dump");
  let map;
  if (typeof values.map === "string") {
    map = colourMap((await readJsonInput(io, values.map, "give the colour map file", "colour map")).json);
  } else if (typeof values.pack === "string" && themeArg(values) !== void 0) {
    const dir = await folderArg(io, values.pack);
    const [{ manifest, problems }, tokens] = await Promise.all([
      readManifest(dir),
      readJson(path.join(dir, "tokens", "tokens.json"))
    ]);
    if (!manifest) throw new UsageError(problems[0]?.message ?? "manifest.json is not usable");
    const own = isObject(tokens) ? tokens : {};
    map = themeMap(own, await themedTokens(dir, manifest, own, themeArg(values)));
  } else {
    throw new UsageError("give --map <file>, or --pack <pack> with --theme <id> or --palette <id>");
  }
  const r = await recolor(json, map, values.project);
  const text = [
    `${r.steps.length} call(s)`,
    ...r.steps.map((s) => `${s.id} ${s.tool}: ${s.note ?? ""}`),
    ...r.skipped.length ? ["SKIPPED:", ...r.skipped.map((x) => `- ${x.what}: ${x.why}`)] : []
  ].join("\n");
  if (typeof values.out !== "string") return { exit: 0, result: r, text };
  const file = await writeOut(
    io,
    values.out,
    `${JSON.stringify(r, null, 2)}
`
  );
  return {
    exit: 0,
    result: { out: file, steps: r.steps.length, skipped: r.skipped.length },
    text: `wrote ${file}: ${text}`
  };
};
registerCommand("recolor", recolorCommand);
