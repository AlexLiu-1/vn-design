import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { type Command, registerCommand } from "../cli/main.js";
import { packAt, readInputsFile } from "../flows/commands.js";
import { planProduction, planText } from "./plan.js";

const plan: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(args, { inputs: { type: "string" } }, 1);
  if (typeof values.inputs !== "string") throw new UsageError("--inputs <file> is required");
  const pack = await packAt(positionals[0] as string, io);
  const { inputs, unused } = await readInputsFile(path.resolve(io.cwd, values.inputs), pack);
  const p = await planProduction({ pack, inputs, unused });
  return { exit: p.ok ? 0 : 1, result: p, text: planText(p) };
};

registerCommand("plan", plan);
