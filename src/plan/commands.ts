import path from "node:path";
import { numberFlag, parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { type Command, registerCommand } from "../cli/main.js";
import { packAt, readFacts, readInputsFile } from "../flows/commands.js";
import { parseMode } from "../sequence/types.js";
import { planProduction, planText } from "./plan.js";

const plan: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      inputs: { type: "string" },
      mode: { type: "string" },
      clips: { type: "string" },
      variant: { type: "string" },
      theme: { type: "string" },
      facts: { type: "string" },
    },
    1,
  );
  if (typeof values.inputs !== "string") throw new UsageError("--inputs <file> is required");
  const mode = parseMode(values.mode);
  const clips = numberFlag(values, "clips", { positive: true, integer: true });
  if (clips !== undefined && mode !== "single-project") throw new UsageError("--clips is for --mode single-project");
  const pack = await packAt(positionals[0] as string, io, { variant: values.variant, theme: values.theme });
  const { inputs, unused } = await readInputsFile(path.resolve(io.cwd, values.inputs), pack);
  const facts = typeof values.facts === "string" ? await readFacts(path.resolve(io.cwd, values.facts)) : undefined;
  const p = await planProduction({ pack, inputs, unused, mode, clips, facts });
  return { exit: p.ok ? 0 : 1, result: p, text: planText(p) };
};

registerCommand("plan", plan);
