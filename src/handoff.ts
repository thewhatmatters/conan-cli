import { spawn } from "node:child_process";
import { constants } from "node:os";

/**
 * Claude handoff — conan-cli's exit ramp. Spawns `claude` in the target
 * directory and resolves with the exit code the parent should propagate,
 * so the session IS a normal claude process and Conan's correlation and
 * hook observation see nothing unusual.
 *
 * stdio "inherit" is load-bearing: piped stdio silently breaks interactive
 * CLIs (raw-mode input, cursor control) even though nothing errors.
 */

export interface HandoffOptions {
  /** Directory the spawned session starts in. */
  cwd: string;
  /** Optional initial prompt, passed through as the final positional argument. */
  initialPrompt?: string;
  /** Executable to spawn (default "claude"); overridable for tests/stubs. */
  command?: string;
  /** Arguments placed before the initial prompt. */
  commandArgs?: string[];
}

/** Shell convention for "command not found". */
export const EXIT_NOT_FOUND = 127;

const CLAUDE_INSTALL_HINT = [
  "claude not found on PATH.",
  "Install Claude Code first:  npm install -g @anthropic-ai/claude-code",
  "Docs: https://docs.claude.com/en/docs/claude-code",
].join("\n");

function signalExitCode(signal: NodeJS.Signals): number {
  return 128 + (constants.signals[signal] ?? 0);
}

/**
 * Spawn the handoff target with inherited stdio and resolve with the exit
 * code to propagate. Never rejects: a missing executable prints an install
 * hint (no stack trace) and resolves EXIT_NOT_FOUND.
 */
export function runHandoff(options: HandoffOptions): Promise<number> {
  const command = options.command ?? "claude";
  const args = [...(options.commandArgs ?? [])];
  if (options.initialPrompt !== undefined) {
    args.push(options.initialPrompt);
  }

  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: options.cwd, stdio: "inherit" });

    child.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        console.error(
          command === "claude" ? CLAUDE_INSTALL_HINT : `${command} not found on PATH.`,
        );
        resolve(EXIT_NOT_FOUND);
      } else {
        console.error(`Failed to start ${command}: ${error.message}`);
        resolve(1);
      }
    });

    child.once("exit", (code, signal) => {
      resolve(signal !== null ? signalExitCode(signal) : (code ?? 0));
    });
  });
}

/** Run the handoff and exit this process with the child's exit code. */
export async function handoff(options: HandoffOptions): Promise<never> {
  process.exit(await runHandoff(options));
}
