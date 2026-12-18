import { formatSrt, parseSrt } from "../analyze/srt.js";
import { numberFlag, parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { readInputFile, writeOut } from "../cli/files.js";
import { registerCommand } from "../cli/main.js";
import { aspectValue } from "../flows/geometry.js";
import { groupCaptionWords } from "./group.js";
import { layoutCaptionWords } from "./words.js";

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

/** The picture's width over its height from a ratio such as 16:9. */
function aspectOf(text: string): number {
  try {
    return aspectValue(text);
  } catch {
    throw new UsageError("give --aspect as width:height, such as 16:9");
  }
}

/** A comma list flag: its items trimmed, the empty ones left out. */
const listOf = (value: unknown): string[] | undefined =>
  typeof value === "string"
    ? value
        .split(",")
        .map((k) => k.trim())
        .filter((k) => k !== "")
    : undefined;

registerCommand("captions words", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      srt: { type: "string" },
      font: { type: "string" },
      size: { type: "string" },
      y: { type: "string" },
      aspect: { type: "string" },
      "max-width": { type: "string" },
      keywords: { type: "string" },
      emoji: { type: "string" },
      speakers: { type: "boolean" },
      stack: { type: "boolean" },
      "key-scale": { type: "string" },
      out: { type: "string" },
    },
    0,
  );
  const size = numberFlag(values, "size", { positive: true });
  if (size === undefined) throw new UsageError("give --size <VN font size>");
  if (typeof values.out !== "string") throw new UsageError("give --out <file.json>");
  const { text } = await readInputFile(io, values.srt, "give --srt <file.srt>", "captions");
  const y = numberFlag(values, "y") ?? 0.85;
  const maxWidth = numberFlag(values, "max-width", { positive: true }) ?? 0.8;
  if (y < 0 || y > 1 || maxWidth > 1) throw new UsageError("--y and --max-width are fractions of the picture (0 to 1)");
  const font = typeof values.font === "string" ? values.font : "Inter-SemiBold";
  const { cues } = parseSrt(text);
  // --emoji word=glyph,word=glyph
  const pairs = listOf(values.emoji)?.map((pair) => pair.split("=").map((x) => x.trim()));
  const emoji = pairs && Object.fromEntries(pairs.filter((p) => p.length === 2 && p[0] !== "" && p[1] !== ""));
  const timeline = layoutCaptionWords(cues, {
    font,
    size,
    y,
    aspect: aspectOf(typeof values.aspect === "string" ? values.aspect : "16:9"),
    maxWidth,
    keywords: listOf(values.keywords),
    emoji,
    speakers: values.speakers === true,
    stack: values.stack === true,
    keyScale: numberFlag(values, "key-scale", { positive: true }),
  });
  const wrote = await writeOut(io, values.out, `${JSON.stringify({ timeline }, null, 2)}\n`);
  return {
    exit: 0,
    result: { wrote, cues: timeline.cues.length, words: timeline.words.length },
    text: `${timeline.cues.length} captions, ${timeline.words.length} words placed and timed, written to ${wrote} (facts.timeline)`,
  };
});
