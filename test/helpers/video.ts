import { makeFile } from "./ffmpeg.js";

/** Two different still textures (a checkerboard, diagonal stripes), 160x90, so that wipes and slides can be told apart. */
const A = "nullsrc=s=160x90:r=30:d=2,geq=r='if(mod(floor(X/8)+floor(Y/8),2),230,30)':g=40:b=40,format=yuv420p";
const B =
  "nullsrc=s=160x90:r=30:d=2,geq=r=30:g='if(mod(floor((X+Y)/12),2),200,40)':b='if(mod(floor((X+Y)/12),2),60,220)',format=yuv420p";

/** The two textures as ffmpeg inputs. */
const INPUTS = ["-f", "lavfi", "-i", A, "-f", "lavfi", "-i", B];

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
