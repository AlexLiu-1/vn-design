import { formatSrt, parseSrt } from "../analyze/srt.js";
import { numberFlag, parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { readInputFile, writeOut } from "../cli/files.js";
import { registerCommand } from "../cli/main.js";
import { groupCaptionWords } from "./group.js";

registerCommand("captions group", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    { srt: { type: "string" }, "max-words": { type: "string" }, out: { type: "string" } },
    0,
  );
  const { text } = await readInputFile(io, values.srt, "give --srt <file.srt>", "captions");
  const maxWords = numberFlag(values, "max-words", { positive: true, integer: true }) ?? 3;
  if (typeof values.out !== "string") throw new UsageError("give --out <file.srt>");
  const { cues } = parseSrt(text);
  const grouped = groupCaptionWords(cues, maxWords);
  const wrote = await writeOut(io, values.out, formatSrt(grouped));
  return {
    exit: 0,
    result: { wrote, cues: grouped.length, from: cues.length },
    text: `${cues.length} captions became ${grouped.length} groups of at most ${maxWords} words, written to ${wrote}`,
  };
});
