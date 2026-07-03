import { runHandoff } from "../../src/handoff.js";

// Thin CLI wrapper so tests can spawn a real parent process around
// runHandoff and observe stdio passthrough + exit-code propagation
// from the outside: run-handoff.ts <command> [args...]
const [command, ...commandArgs] = process.argv.slice(2);
if (!command) {
  console.error("usage: run-handoff.ts <command> [args...]");
  process.exit(2);
}

process.exit(await runHandoff({ cwd: process.cwd(), command, commandArgs }));
