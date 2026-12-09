import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import { numberFlag, parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { type Command, registerCommand } from "../cli/main.js";
import { probe } from "../media/ffprobe.js";
import { writeFileEnsured } from "../pack/files.js";
import { round1, round3 } from "../util/round.js";
import { detectBoundaries } from "./boundaries.js";
import { compareVideos, droppedFrames, resize } from "./compare.js";
import { coverSvg } from "./cover-svg.js";
import {
  colourMask,
  followColour,
  outlinePath,
  parseHexColor,
  simplifyClosed,
  speedOf,
  traceOutlines,
} from "./follow.js";
import { readFrames } from "./frames.js";
import { luma601 } from "./num.js";
import { changedFrames, evenFrames } from "./range.js";
import { analysisMarkdown, estimateTokens, type VideoAnalysis, withAdvice } from "./report.js";
import { analyseSections, sectionMarkdown } from "./sections.js";
import { makePairSheet, makeSheet, sheetCapacity } from "./sheet.js";
import { buildTrack } from "./track.js";

/** The most frames `analyze video` reads in one go: each is kept as a small picture and its grey copy. */
const MAX_ANALYSED_FRAMES = 3600;

/** Remove the files with this ending from a folder that may not exist. */
async function clearFolder(dir: string, ending: string): Promise<void> {
  for (const name of await readdir(dir).catch(() => [] as string[])) {
    if (name.endsWith(ending)) await rm(path.join(dir, name), { force: true });
  }
}

const video: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      out: { type: "string" },
      width: { type: "string" },
      "max-sec": { type: "string" },
      start: { type: "string" },
      end: { type: "string" },
    },
    1,
  );
  const file = path.resolve(io.cwd, positionals[0] as string);
  if (typeof values.out !== "string") throw new UsageError("give --out <folder> for the analysis files");
  const out = path.resolve(io.cwd, values.out);
  const width = numberFlag(values, "width", { positive: true, integer: true }) ?? 96;
  const maxSec = numberFlag(values, "max-sec", { positive: true }) ?? 2.5;
  const start = numberFlag(values, "start") ?? 0;
  const end = numberFlag(values, "end", { positive: true });
  if (end !== undefined && end <= start) throw new UsageError("--end must be after --start");
  const specs = await probe(file, io);
  if (!specs?.width || !specs.height) {
    // without ffprobe the install hint comes from the frame reader
    await readFrames(file, io, { width, duration: 0.1 });
    throw new UsageError(`cannot read the video stream of ${file}`);
  }
  const length = (end ?? specs.duration_sec) - start;
  if (length * specs.fps > MAX_ANALYSED_FRAMES) {
    throw new UsageError(
      `${Math.round(length)} s at ${specs.fps} fps is too much to hold in memory at once: give --start and --end for a part of at most ${Math.floor(MAX_ANALYSED_FRAMES / specs.fps)} s`,
    );
  }
  const span = end !== undefined ? { duration: end - start } : {};
  // the boundaries are read from small pictures, the motion inside each section from bigger ones at most 15 a second; the two reads
  // do not depend on each other
  const [{ boundaries, analysedWidth }, motion] = await Promise.all([
    readFrames(file, io, { width, start, ...span }).then((frames) => ({
      boundaries: withAdvice(detectBoundaries(frames, buildTrack(frames), maxSec)),
      analysedWidth: frames.width,
    })),
    readFrames(file, io, { width: 180, fps: Math.min(15, specs.fps), start, ...span }),
  ]);
  const analysis: VideoAnalysis = {
    file: path.basename(file),
    durationSec: specs.duration_sec,
    fps: specs.fps,
    width: specs.width,
    height: specs.height,
    analysedWidth,
    boundaries,
    sections: analyseSections(motion, boundaries, start, end ?? specs.duration_sec),
  };
  // files of an earlier analysis in the same folder are removed first, so that every file in it belongs to this analysis
  await clearFolder(path.join(out, "transitions"), ".svg");
  await clearFolder(path.join(out, "sections"), ".md");
  // a wipe that no preset covers comes with a cover SVG drawn from the measured shape
  for (const b of boundaries) {
    if (b.shape && b.vn.support === "unsupported" && b.vn.file) {
      await writeFileEnsured(
        path.join(out, b.vn.file),
        coverSvg(b.shape, { width: specs.width, height: specs.height, fps: specs.fps }),
      );
    }
  }
  const md = analysisMarkdown(analysis);
  await writeFileEnsured(path.join(out, "analysis.md"), md);
  await writeFileEnsured(path.join(out, "analysis.json"), `${JSON.stringify(analysis, null, 2)}\n`);
  for (const sec of analysis.sections) {
    await writeFileEnsured(path.join(out, "sections", `${sec.index}.md`), sectionMarkdown(sec));
  }
  const cuts = boundaries.filter((b) => b.kind === "cut").length;
  const uncertain = boundaries.filter((b) => b.kind === "uncertain").length;
  const text = [
    `${boundaries.length} boundaries in ${analysis.durationSec} s: ${cuts} cuts, ${boundaries.length - cuts - uncertain} transitions, ${uncertain} uncertain`,
    `read first: ${path.join(out, "analysis.md")} (about ${estimateTokens(md)} tokens)`,
    `for programs, not for reading: ${path.join(out, "analysis.json")}`,
  ].join("\n");
  return {
    exit: 0,
    result: {
      boundaries: boundaries.length,
      cuts,
      uncertain,
      files: { read: "analysis.md", data: "analysis.json" },
      out,
    },
    text,
  };
};

registerCommand("analyze video", video);

const MAX_FRAMES = 24;

function colourFlag(flag: string, value: unknown): { rgb: [number, number, number]; hex: string } {
  const rgb = parseHexColor(String(value));
  if (!rgb) throw new UsageError(`--${flag} must be a colour like #F84B1F: ${String(value)}`);
  return { rgb, hex: String(value).replace("#", "").toUpperCase() };
}

/** `x,y,w,h` in whole pixels. */
function cropFlag(value: unknown): { x: number; y: number; width: number; height: number } | undefined {
  if (value === undefined) return undefined;
  const parts = String(value)
    .split(",")
    .map((p) => p.trim());
  const n = parts.map(Number);
  if (
    parts.length !== 4 ||
    n.some((v, i) => parts[i] === "" || !Number.isInteger(v) || v < 0) ||
    (n[2] as number) < 2 ||
    (n[3] as number) < 2
  ) {
    throw new UsageError(`--crop must look like x,y,width,height (whole numbers): ${String(value)}`);
  }
  return { x: n[0] as number, y: n[1] as number, width: n[2] as number, height: n[3] as number };
}

const range: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      start: { type: "string" },
      end: { type: "string" },
      out: { type: "string" },
      every: { type: "string" },
      "every-frame": { type: "boolean" },
      crop: { type: "string" },
      cell: { type: "string" },
      "max-frames": { type: "string" },
      follow: { type: "string" },
      trace: { type: "string" },
      curve: { type: "boolean" },
      tolerance: { type: "string" },
    },
    1,
  );
  const file = path.resolve(io.cwd, positionals[0] as string);
  if (typeof values.out !== "string") throw new UsageError("give --out <folder> for the pictures");
  const out = path.resolve(io.cwd, values.out);
  const start = numberFlag(values, "start", { required: true }) as number;
  const end = numberFlag(values, "end", { required: true }) as number;
  if (end <= start) throw new UsageError("--end must be after --start");
  const every = numberFlag(values, "every", { positive: true });
  const cell = numberFlag(values, "cell", { positive: true, integer: true }) ?? 240;
  const max = numberFlag(values, "max-frames", { positive: true, integer: true }) ?? MAX_FRAMES;
  if (every !== undefined && values["every-frame"] === true)
    throw new UsageError("give --every or --every-frame, not both");
  const crop = cropFlag(values.crop);
  const follow = values.follow === undefined ? undefined : colourFlag("follow", values.follow);
  const trace = values.trace === undefined ? undefined : colourFlag("trace", values.trace);
  const tolerance = numberFlag(values, "tolerance", { positive: true }) ?? 48;
  const curve = values.curve === true;
  const measuring = follow !== undefined || trace !== undefined || curve;
  // measuring needs more pixels than looking does; the numbers are given in the video's own pixels either way
  const frames = await readFrames(file, io, {
    width: measuring ? Math.max(cell, 360) : cell,
    start,
    duration: end - start,
    ...(every !== undefined ? { fps: 1 / every } : {}),
    ...(crop ? { crop } : {}),
  });
  if (frames.count === 0) throw new UsageError(`no frames between ${start} s and ${end} s`);
  if (measuring) {
    const specs = await probe(file, io);
    const scale = (crop?.width ?? (specs?.width as number)) / frames.width;
    const lines: string[] = [];
    const result: Record<string, unknown> = { frames: frames.count };
    if (follow) {
      const spots = followColour(frames, follow.rgb, tolerance, scale);
      const name = `follow-${follow.hex}-${start}-${end}.json`;
      await writeFileEnsured(path.join(out, name), `${JSON.stringify(spots, null, 1)}\n`);
      const seen = spots.filter((x) => x !== null);
      const speed = speedOf(spots);
      result.follow = { file: path.join(out, name), seen: seen.length, speed };
      const step = Math.max(1, Math.ceil(spots.length / 12));
      lines.push(
        `#${follow.hex}: seen in ${seen.length} of ${frames.count} frames; t area cx cy width height angle (video px), every ${step} frame(s):`,
      );
      spots.forEach((sp, i) => {
        if (i % step === 0)
          lines.push(
            sp
              ? `${sp.t} ${sp.area} ${sp.cx} ${sp.cy} ${sp.width} ${sp.height} ${sp.angle ?? "-"}`
              : `${round3(frames.timeOf(i))} not seen`,
          );
      });
      if (speed)
        lines.push(
          `centre moves ${speed.avgPxPerSec} px/s on average, at most ${speed.maxStepPx} px between two frames`,
        );
      lines.push(`all frames: ${path.join(out, name)}`);
    }
    if (curve) {
      // how bright the part is in every frame: a fade, a flicker or a flash shows as numbers, which no picture shows reliably
      const points = frames.data.map((rgb, i) => {
        let r = 0;
        let g = 0;
        let b = 0;
        const n = rgb.length / 3;
        for (let k = 0; k < rgb.length; k += 3) {
          r += rgb[k] as number;
          g += rgb[k + 1] as number;
          b += rgb[k + 2] as number;
        }
        const mean = (v: number) => round1(v / n);
        return {
          t: round3(frames.timeOf(i)),
          luma: round1(luma601(r / n, g / n, b / n)),
          r: mean(r),
          g: mean(g),
          b: mean(b),
        };
      });
      const name = `curve-${start}-${end}.json`;
      await writeFileEnsured(
        path.join(out, name),
        `${JSON.stringify(points)}
`,
      );
      result.curve = { file: path.join(out, name), frames: points.length };
      const step = Math.max(1, Math.ceil(points.length / 40));
      lines.push(
        `brightness (0-255) of ${crop ? "the crop" : "the picture"} from ${points[0]?.t} s, one value per ${step} frame(s) of ${frames.fps} fps:`,
        points
          .filter((_, i) => i % step === 0)
          .map((x) => x.luma)
          .join(" "),
        `all frames, with the colour means: ${path.join(out, name)}`,
      );
    }
    if (trace) {
      const outlines = frames.data.map((rgb, i) => {
        const polys = traceOutlines(colourMask(rgb, trace.rgb, tolerance), frames.width, frames.height).map((p) =>
          simplifyClosed(p, 1.1),
        );
        return { t: round3(frames.timeOf(i)), d: outlinePath(polys, scale) };
      });
      const name = `trace-${trace.hex}-${start}-${end}.json`;
      await writeFileEnsured(path.join(out, name), `${JSON.stringify(outlines)}\n`);
      result.trace = { file: path.join(out, name), bytes: JSON.stringify(outlines).length };
      lines.push(
        `outlines of #${trace.hex}, one SVG path per frame, in video px: ${path.join(out, name)} (keep it in the work folder: it is the reference's own shape, not for a style pack)`,
      );
    }
    return { exit: 0, result, text: lines.join("\n") };
  }
  const picked =
    values["every-frame"] === true
      ? frames.data.map((_, i) => i)
      : every !== undefined
        ? evenFrames(frames, every)
        : changedFrames(frames, 3, max);
  const { columns, rows } = sheetCapacity(frames.width, frames.height);
  const perSheet = columns * rows;
  const files: { file: string; times: number[]; width: number; height: number; tokens: number }[] = [];
  for (let k = 0; k < picked.length; k += perSheet) {
    const part = picked.slice(k, k + perSheet);
    const sheet = makeSheet(frames, { columns: Math.min(columns, part.length), indices: part });
    const name = `range-${start}-${end}${picked.length > perSheet ? `-${files.length + 1}` : ""}.png`;
    await writeFileEnsured(path.join(out, name), sheet.png);
    files.push({
      file: path.join(out, name),
      times: part.map((i) => Math.round(frames.timeOf(i) * 1000) / 1000),
      width: sheet.width,
      height: sheet.height,
      tokens: Math.ceil((sheet.width * sheet.height) / 750),
    });
  }
  const text = files
    .map(
      (f) =>
        `${f.file}: ${f.times.length} frames ${f.times[0]}-${f.times[f.times.length - 1]} s, about ${f.tokens} tokens`,
    )
    .join("\n");
  return { exit: 0, result: { frames: picked.length, of: frames.count, files }, text };
};

registerCommand("analyze range", range);

const compareVideo: Command = async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      reference: { type: "string" },
      output: { type: "string" },
      out: { type: "string" },
      every: { type: "string" },
      worst: { type: "string" },
      "max-lag": { type: "string" },
    },
    0,
  );
  if (typeof values.reference !== "string" || typeof values.output !== "string")
    throw new UsageError("give --reference <video> and --output <video>");
  const ref = path.resolve(io.cwd, values.reference);
  const outFile = path.resolve(io.cwd, values.output);
  const folder = typeof values.out === "string" ? path.resolve(io.cwd, values.out) : undefined;
  const every = numberFlag(values, "every", { positive: true }) ?? 0.1;
  const worst = numberFlag(values, "worst", { positive: true, integer: true }) ?? 8;
  const maxLag = numberFlag(values, "max-lag", { positive: true }) ?? 3;
  // every read is independent of the others, so they run together; the scores use a sample of frames (every `--every` s), the dropped
  // frame check needs every frame of both videos, read at the reference's rate so that frame i of one is the same moment as frame i of the other
  const [refSpecs, outSpecs] = await Promise.all([probe(ref, io), probe(outFile, io)]);
  const fits = (sp: typeof refSpecs) => sp !== null && sp.duration_sec * sp.fps <= MAX_ANALYSED_FRAMES;
  const sampled = { fps: 1 / every };
  const all = refSpecs && fits(refSpecs) && fits(outSpecs) ? { width: 72, fps: refSpecs.fps } : null;
  const [a, b, small, smallOut, refAll, outAll] = await Promise.all([
    readFrames(ref, io, { width: 96, ...sampled }),
    readFrames(outFile, io, { width: 96, ...sampled }),
    folder ? readFrames(ref, io, { width: 160, ...sampled }) : null,
    folder ? readFrames(outFile, io, { width: 160, ...sampled }) : null,
    all ? readFrames(ref, io, all) : null,
    all ? readFrames(outFile, io, all) : null,
  ]);
  if (a.count === 0 || b.count === 0) throw new UsageError("a video has no frames to compare");
  const { result, refIdx, outIdx } = compareVideos(a, b, maxLag, worst);
  if (result.frames.length === 0) throw new UsageError("the two videos do not overlap in time");
  let sheet: string | undefined;
  if (folder && small && smallOut) {
    // only the frames that go on the sheet are laid over the reference's size
    const outFrames = {
      ...smallOut,
      data: outIdx.map((r) =>
        resize(smallOut.data[r] as Uint8Array, smallOut.width, smallOut.height, small.width, small.height),
      ),
      width: small.width,
      height: small.height,
    };
    const pairs = refIdx.map((l, i) => ({ l, r: i }));
    const made = makePairSheet(small, outFrames, pairs, Math.max(1, Math.min(3, pairs.length)));
    sheet = path.join(folder, "compare-worst.png");
    await writeFileEnsured(sheet, made.png);
    await writeFileEnsured(path.join(folder, "compare.json"), `${JSON.stringify(result, null, 1)}\n`);
  }
  const flashes =
    refAll && outAll ? droppedFrames(refAll, outAll, Math.round(result.offsetSec * refAll.fps)) : undefined;
  const lines = [
    `score ${result.score} (layout ${result.layout}, detail ${result.detail}, colour ${result.colour}) over ${result.frames.length} frames, one every ${result.everySec} s`,
    result.offsetSec !== 0
      ? `the output runs ${Math.abs(result.offsetSec)} s ${result.offsetSec > 0 ? "late" : "early"}: line the timing up first (the scores are taken after lining up)`
      : "timing lines up",
    `least alike (reference times, s): ${result.worst.join(", ")}`,
    ...(flashes?.length
      ? [
          `frames of the output that drop out for one frame (s, in the reference's time): ${flashes.slice(0, 12).join(", ")}`,
        ]
      : []),
    ...(sheet ? [`reference left, output right: ${sheet}`] : []),
  ];
  const { frames: _frames, ...summary } = result;
  return {
    exit: 0,
    result: { ...summary, ...(flashes ? { dropped: flashes } : {}), ...(sheet ? { sheet } : {}) },
    text: lines.join("\n"),
  };
};

registerCommand("compare video", compareVideo);
