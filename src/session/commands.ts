import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { type Command, registerCommand } from "../cli/main.js";
import { readFacts } from "../flows/commands.js";
import { readJson } from "../pack/files.js";
import { isObject } from "../pack/types.js";
import type { Sequence } from "../sequence/types.js";
import { classifyResult } from "./classify.js";
import { overlapRemaining } from "./overlap.js";

const classify: Command = async (args) => {
  const { values } = parseCommandArgs(
    args,
    { tool: { type: "string" }, code: { type: "string" }, reason: { type: "string" } },
    0,
  );
  if (typeof values.tool !== "string" || typeof values.code !== "string")
    throw new UsageError("--tool and --code are required");
  const r = classifyResult({ tool: values.tool, code: values.code, reason: values.reason as string | undefined });
  return { exit: 0, result: r, text: `${r.action}: ${r.say}` };
};

const overlap: Command = async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      sequence: { type: "string" },
      facts: { type: "string" },
      from: { type: "string" },
      changed: { type: "string" },
      incomplete: { type: "boolean", default: false },
    },
    0,
  );
  if (typeof values.sequence !== "string" || typeof values.from !== "string") {
    throw new UsageError("--sequence <file> and --from <step id> are required");
  }
  const file = path.resolve(io.cwd, values.sequence);
  const seq = await readJson(file);
  if (!isObject(seq) || !Array.isArray(seq.steps)) throw new UsageError(`not a sequence file: ${file}`);
  const facts = await readFacts(typeof values.facts === "string" ? path.resolve(io.cwd, values.facts) : undefined);
  const changed =
    typeof values.changed === "string"
      ? values.changed
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  const r = overlapRemaining({
    sequence: seq as unknown as Sequence,
    fromStepId: values.from,
    facts,
    changedItemIds: changed,
    incomplete: values.incomplete === true,
  });
  const text = [
    `proceed: ${r.proceed.join(", ") || "-"}`,
    ...r.skip.map((s) => `skip ${s.stepId}: the user changed ${s.itemIds.join(", ")}`),
    r.replan ? "replan: regenerate this stage with build, the structure changed" : "",
  ]
    .filter(Boolean)
    .join("\n");
  return { exit: 0, result: r, text };
};

registerCommand("session classify", classify);
registerCommand("session overlap", overlap);
