import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { methodOptions, runMenu, topLevelOptions } from "../src/menu.js";
import type { Method } from "../src/registry.js";

function fakeMethod(overrides: Partial<Method> = {}): Method {
  return {
    id: "karpathy",
    name: "Karpathy",
    description: "Deep spec interview",
    skill: "karpathy-spec",
    detects: ["new", "existing"],
    outputs: ["PRD.md"],
    stages: [{ id: "goal", title: "Excavate the goal", prompt: "stages/1-goal.md", exitable: true }],
    dir: "/methods/karpathy",
    ...overrides,
  };
}

test("non-TTY skips the menu entirely and resolves to start-claude", async () => {
  const choice = await runMenu([fakeMethod()], { isTTY: false });
  assert.deepEqual(choice, { kind: "start-claude" });
});

test("top-level menu has Methods, an inert Create a Method, and the escape hatch", () => {
  const options = topLevelOptions();
  assert.deepEqual(
    options.map((o) => o.value),
    ["methods", "create-method", "start-claude"],
  );
  const create = options.find((o) => o.value === "create-method");
  assert.ok(create?.label.includes("coming soon"), "inert entry must be visibly disabled");
  assert.ok(options.some((o) => o.label === "Start Claude instead"));
});

test("method submenu options come from the registry, name + description each", () => {
  const methods = [
    fakeMethod(),
    fakeMethod({ id: "conan", name: "conan", description: "House environment scaffolder" }),
  ];
  const options = methodOptions(methods);
  assert.deepEqual(
    options.map((o) => ({ label: o.label, hint: o.hint })),
    [
      { label: "Karpathy", hint: "Deep spec interview" },
      { label: "conan", hint: "House environment scaffolder" },
    ],
  );
  assert.equal(options[0]?.value.skill, "karpathy-spec");
});

// -- pty tests: cancel vs explicit escape must resolve distinguishably ------
// (US-014: only the cancel path gets the stdin-drain grace window, so the
// menu has to mark it. Real pty via fixtures/pty-host.py, real clack render.)

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const tsxBin = join(repoRoot, "node_modules", ".bin", "tsx");
const ptyHost = join(repoRoot, "test", "fixtures", "pty-host.py");
const runMenuFixture = join(repoRoot, "test", "fixtures", "run-menu.ts");

/** Run the menu fixture in a pty, send `keys` once the menu renders, return the RESULT JSON. */
function menuChoiceInPty(keys: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn("python3", [ptyHost, tsxBin, runMenuFixture], { cwd: repoRoot });
    let output = "";
    let sent = false;
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`menu pty run timed out; output so far:\n${output}`));
    }, 30_000);
    const onData = (chunk: Buffer): void => {
      output += chunk.toString();
      if (!sent && output.includes("How do you want to start?")) {
        sent = true;
        child.stdin.write(keys);
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("close", () => {
      clearTimeout(timer);
      const match = /RESULT:(\{.*\})/.exec(output);
      if (!match) return reject(new Error(`no RESULT line in pty output:\n${output}`));
      resolve(JSON.parse(match[1]!));
    });
  });
}

test("pty: Ctrl-C cancel resolves to start-claude marked cancelled (drain path)", async () => {
  const choice = await menuChoiceInPty("\x03");
  assert.deepEqual(choice, { kind: "start-claude", cancelled: true });
});

test("pty: explicit 'Start Claude instead' resolves without the cancelled mark", async () => {
  // Down twice to the escape hatch, then confirm.
  const choice = await menuChoiceInPty("\x1b[B\x1b[B\r");
  assert.deepEqual(choice, { kind: "start-claude" });
});
