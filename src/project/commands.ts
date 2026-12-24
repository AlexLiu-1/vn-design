/** Commands on a built VN project, from its dump: how editable it is, and new colours for it. */
import path from "node:path";
import { parseCommandArgs as parse } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { folderArg, readJsonInput, writeOut } from "../cli/files.js";
import { type Command, registerCommand } from "../cli/main.js";
import { readJson } from "../pack/files.js";
import { themedTokens } from "../pack/load.js";
import { readManifest } from "../pack/manifest.js";
import { isObject } from "../pack/types.js";
import { themeArg } from "../palette/pack.js";
import { auditProject, projectAuditText } from "./audit.js";
import { colourMap, recolor, themeMap } from "./recolor.js";

/** How editable a built VN project is, from its dump: SVG-only scenes, SVG reasons, layers at once, still groups. */
const projectAudit: Command = async (args, io) => {
  const { positionals } = parse(args, {}, 1);
  const { json } = await readJsonInput(io, positionals[0], "give the project dump file", "project dump");
  const a = await auditProject(json);
  return { exit: a.ok ? 0 : 1, result: a, text: projectAuditText(a) };
};
registerCommand("project audit", projectAudit);

/**
 * The VN calls that recolour a built project: from a colour map (--map, { "#from": "#to" }) or from a pack's colour roles
 * to one of its themes (--pack, --theme). The dump must give each item's itemId.
 */
const recolorCommand: Command = async (args, io) => {
  const { values, positionals } = parse(
    args,
    {
      map: { type: "string" },
      pack: { type: "string" },
      theme: { type: "string" },
      palette: { type: "string" },
      project: { type: "string" },
      out: { type: "string" },
    },
    1,
  );
  if (typeof values.project !== "string") throw new UsageError("--project <projectId> is required");
  const { json } = await readJsonInput(io, positionals[0], "give the project dump file", "project dump");
  let map: Map<string, string>;
  if (typeof values.map === "string") {
    map = colourMap((await readJsonInput(io, values.map, "give the colour map file", "colour map")).json);
  } else if (typeof values.pack === "string" && themeArg(values) !== undefined) {
    const dir = await folderArg(io, values.pack);
    const [{ manifest, problems }, tokens] = await Promise.all([
      readManifest(dir),
      readJson(path.join(dir, "tokens", "tokens.json")),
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
    ...(r.skipped.length ? ["SKIPPED:", ...r.skipped.map((x) => `- ${x.what}: ${x.why}`)] : []),
  ].join("\n");
  if (typeof values.out !== "string") return { exit: 0, result: r, text };
  const file = await writeOut(
    io,
    values.out,
    `${JSON.stringify(r, null, 2)}
`,
  );
  return {
    exit: 0,
    result: { out: file, steps: r.steps.length, skipped: r.skipped.length },
    text: `wrote ${file}: ${text}`,
  };
};
registerCommand("recolor", recolorCommand);
