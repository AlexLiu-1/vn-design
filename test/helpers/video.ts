import { makeFile } from "./ffmpeg.js";

/** Two different still textures (a checkerboard, diagonal stripes), 160x90, so that wipes and slides can be told apart. */
const A = "nullsrc=s=160x90:r=30:d=2,geq=r='if(mod(floor(X/8)+floor(Y/8),2),230,30)':g=40:b=40,format=yuv420p";
const B =
  "nullsrc=s=160x90:r=30:d=2,geq=r=30:g='if(mod(floor((X+Y)/12),2),200,40)':b='if(mod(floor((X+Y)/12),2),60,220)',format=yuv420p";

/** The two textures as ffmpeg inputs. */
const A_INPUT = ["-f", "lavfi", "-i", A];
const INPUTS = [...A_INPUT, "-f", "lavfi", "-i", B];

/** A clip that is texture A, then texture B, joined by an ffmpeg `xfade` transition that starts at 1.0 s and lasts `tdur` s. */
export function makeXfade(dir: string, name: string, transition: string, tdur = 0.4): string {
  return makeFile(dir, name, [
    ...INPUTS,
    "-filter_complex",
    `[0][1]xfade=transition=${transition}:duration=${tdur}:offset=1.0`,
    "-pix_fmt",
    "yuv420p",
  ]);
}

/** A clip that is texture A for 1 s and then texture B, joined by a hard cut. */
export function makeCut(dir: string, name: string): string {
  return makeFile(dir, name, [
    ...INPUTS,
    "-filter_complex",
    "[0]trim=duration=1,setpts=PTS-STARTPTS[a];[1]trim=duration=1,setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1",
    "-pix_fmt",
    "yuv420p",
  ]);
}

/** A green block, drawn on a black picture from the time `from` (in the clip's own seconds) on. */
function block(x: number, y: number, w: number, h: number, from: number): string {
  return `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=0x00D822:t=fill:enable='gte(t,${from})'`;
}

/** Twelve cells of a 6 x 2 grid: the bottom row from the left, then the top row from the right. */
const CELLS = Array.from({ length: 12 }, (_, k): [number, number] => (k < 6 ? [k * 26, 45] : [(11 - k) * 26, 0]));

/**
 * Pieces that appear on a black picture one after the other, with nothing else in the picture changing.
 * With `lead`, texture A plays for 1 s first and the black picture with the pieces follows it by a hard cut at 1.0 s.
 * `columns` makes tall columns 0.3 s apart instead of the twelve cells 0.1 s apart.
 */
export function makeBuildUp(dir: string, name: string, opts: { lead: boolean; columns?: boolean }): string {
  const black = "color=c=black:s=160x90:r=30:d=3";
  const pieces = opts.columns
    ? [0, 1, 2, 3, 4].map((k) => block(k * 26, 0, 26, 90, 0.3 * (k + 1)))
    : CELLS.map(([x, y], k) => block(x, y, 26, 45, 0.1 * k));
  const body = `${black},${pieces.join(",")},format=yuv420p`;
  if (!opts.lead) return makeFile(dir, name, ["-f", "lavfi", "-i", body, "-pix_fmt", "yuv420p"]);
  return makeFile(dir, name, [
    ...A_INPUT,
    "-f",
    "lavfi",
    "-i",
    body,
    "-filter_complex",
    "[0]trim=duration=1,setpts=PTS-STARTPTS[a];[1]setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1",
    "-pix_fmt",
    "yuv420p",
  ]);
}

/** Texture A with one green block (about 18% of the picture) that appears at 1.0 s and nothing else changes. */
export function makeLoneBlock(dir: string, name: string): string {
  return makeFile(dir, name, [...A_INPUT, "-vf", block(0, 0, 80, 36, 1), "-pix_fmt", "yuv420p"]);
}

/** Texture A with a green title block that turns into a white one at 1.0 s, in the same place: a new card on one template. */
export function makeTitleSwap(dir: string, name: string): string {
  const white = block(0, 0, 80, 36, 1).replace("0x00D822", "0xFFFFFF");
  return makeFile(dir, name, [...A_INPUT, "-vf", `${block(0, 0, 80, 36, 0)},${white}`, "-pix_fmt", "yuv420p"]);
}

/** Texture A, two white frames at 1.0 s, then texture B: a flash cut. */
export function makeFlash(dir: string, name: string): string {
  return makeFile(dir, name, [
    ...INPUTS,
    "-f",
    "lavfi",
    "-i",
    "color=c=white:s=160x90:r=30:d=0.0667",
    "-filter_complex",
    "[0]trim=duration=1,setpts=PTS-STARTPTS[a];[1]trim=duration=1,setpts=PTS-STARTPTS[b];[2]setpts=PTS-STARTPTS[w];[a][w][b]concat=n=3:v=1",
    "-pix_fmt",
    "yuv420p",
  ]);
}

/** Texture A pushed in slowly (a camera move inside one shot) for 2 s. */
export function makePushIn(dir: string, name: string): string {
  return makeFile(dir, name, [
    ...A_INPUT,
    "-vf",
    "scale=640:360,zoompan=z='1+0.2*on/60':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=160x90:fps=30",
    "-frames:v",
    "60",
    "-pix_fmt",
    "yuv420p",
  ]);
}
