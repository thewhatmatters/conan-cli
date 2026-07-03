import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

import { runHandoff, EXIT_NOT_FOUND } from "../src/handoff.js";

const fixture = fileURLToPath(new URL("./fixtures/run-handoff.ts", import.meta.url));

interface FixtureResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

/**
 * Spawn the fixture (a real parent process wrapping runHandoff) with piped
 * stdio, so the test observes what the handed-off grandchild inherits.
 */
function runFixture(args: string[], stdin = ""): Promise<FixtureResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", fixture, ...args], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    child.stdin.write(stdin);
    child.stdin.end();
  });
}

test("smoke: /bin/cat inherits the wrapper's stdio (passthrough both ways)", async () => {
  const input = "hello through the handoff\n";
  const result = await runFixture(["/bin/cat"], input);
  // cat never sees the fixture's own fds unless stdio is inherited; echoing
  // the outer stdin back to the outer stdout proves the passthrough chain.
  assert.equal(result.stdout, input);
  assert.equal(result.code, 0);
});

test("smoke: child exit code propagates through the wrapper process", async () => {
  const result = await runFixture(["/bin/sh", "-c", "exit 7"]);
  assert.equal(result.code, 7);
});

test("missing executable prints a hint, no stack trace, exits non-zero", async () => {
  const result = await runFixture(["conan-cli-no-such-command"]);
  assert.equal(result.code, EXIT_NOT_FOUND);
  assert.match(result.stderr, /not found on PATH/);
  assert.doesNotMatch(result.stderr, /at .*node:/); // no stack frames
  assert.doesNotMatch(result.stderr, /ENOENT/);
});

test("initialPrompt is passed through as the final positional argument", async () => {
  const code = await runHandoff({
    cwd: process.cwd(),
    command: "/bin/sh",
    commandArgs: ["-c", 'test "$1" = "hello prompt"', "sh"],
    initialPrompt: "hello prompt",
  });
  assert.equal(code, 0);
});

test("child is spawned in the target cwd", async () => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "conan-handoff-")));
  try {
    const code = await runHandoff({
      cwd: dir,
      command: process.execPath,
      commandArgs: ["-e", "process.exit(process.cwd() === process.argv[1] ? 0 : 1)", dir],
    });
    assert.equal(code, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
