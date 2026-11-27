#!/usr/bin/env node
import "./commands.js";
import { nodeIo } from "./cli/io.js";
import { main } from "./cli/main.js";

process.exitCode = await main(process.argv.slice(2), nodeIo());
