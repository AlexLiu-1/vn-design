import { parseCommandArgs as parse } from "../cli/args.js";
import { registerCommand } from "../cli/main.js";
import { AGENT_LIST } from "./agents.js";
import { runSetup } from "./setup.js";

registerCommand(
  "setup",
  async (args, io) => {
    const { values } = parse(
      args,
      {
        agent: { type: "string" },
        target: { type: "string" },
        "zip-dir": { type: "string" },
        "packs-root": { type: "string" },
        packs: { type: "string" },
        force: { type: "boolean", default: false },
        "dry-run": { type: "boolean", default: false },
        list: { type: "boolean", default: false },
      },
      0,
    );
    if (values.list === true) {
      const agents = AGENT_LIST.map((a) => ({
        id: a.id,
        name: a.name,
        skills_dir: a.skillsDir(io) ?? "(an uploaded zip)",
        confirmed: a.confirmed,
      }));
      return {
        exit: 0,
        result: { agents },
        text: agents.map((a) => `${a.id.padEnd(17)} ${a.name.padEnd(26)} ${a.skills_dir}`).join("\n"),
      };
    }
    const r = await runSetup(
      {
        agent: values.agent as string | undefined,
        target: values.target as string | undefined,
        zipDir: values["zip-dir"] as string | undefined,
        packsRoot: values["packs-root"] as string | undefined,
        packs: values.packs as string | undefined,
        force: values.force === true,
        dryRun: values["dry-run"] === true,
      },
      io,
    );
    const verb = (a: string) => (r.dryRun ? `would be ${a}` : a);
    const text = [
      ...r.skills.map((s) => `skill ${verb(s.action)} for ${s.agents.join(", ")}: ${s.to}`),
      ...r.packs.map((p) => `pack ${p.name} ${verb(p.action)}: ${p.to}`),
      ...r.notes,
    ].join("\n");
    return { exit: 0, result: r, text };
  },
  { defaultFormat: "text" },
);
