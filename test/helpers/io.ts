import os from "node:os";
import type { Io } from "../../src/cli/io.js";

export interface MemoryIo extends Io {
  out: string[];
  err: string[];
}

export function memoryIo(overrides: Partial<Io> = {}): MemoryIo {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    stdout: (s) => out.push(s),
    stderr: (s) => err.push(s),
    env: {},
    platform: process.platform,
    home: os.homedir(),
    cwd: process.cwd(),
    ...overrides,
  };
}
