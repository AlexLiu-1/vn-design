import "../../src/commands.js";
import { main } from "../../src/cli/main.js";
import { memoryIo } from "./io.js";

/** Run the command line with the real environment and collect its exit code and output. */
export async function runCli(args: string[]): Promise<{ code: number; out: string; err: string }> {
  const io = memoryIo({ env: process.env });
  const code = await main(args, io);
  return { code, out: io.out.join(""), err: io.err.join("") };
}
