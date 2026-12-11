import os from "node:os";

/** Everything a command may touch outside its own arguments. Injected so tests can run without the real process. */
export interface Io {
  stdout(s: string): void;
  stderr(s: string): void;
  env: Record<string, string | undefined>;
  platform: NodeJS.Platform;
  home: string;
  cwd: string;
}

/** The real process: stdout, stderr, environment, platform, home and working folder. */
export function nodeIo(): Io {
  return {
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
    env: process.env,
    platform: process.platform,
    home: os.homedir(),
    cwd: process.cwd(),
  };
}
