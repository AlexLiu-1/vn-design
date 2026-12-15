#!/usr/bin/env node
import {
  main
} from "./chunks/chunk-5XCWF63A.mjs";

// src/cli/io.ts
import os from "node:os";
function nodeIo() {
  return {
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
    env: process.env,
    platform: process.platform,
    home: os.homedir(),
    cwd: process.cwd()
  };
}

// src/cli.ts
process.exitCode = await main(process.argv.slice(2), nodeIo());
