import assert from "node:assert/strict";
import { test } from "node:test";

import type { Detection } from "../src/detect.js";
import { buildMethodPrompt } from "../src/prompt.js";
import type { Method } from "../src/registry.js";

/**
 * Pins the handoff prompt to the shape the US-009 spike verified 5/5
 * (docs/decisions/handoff-invocation.md): skill named up front, detection
 * context inline as one-line JSON.
 */

const method: Method = {
  id: "karpathy",
  name: "Karpathy",
  description: "Deep spec interview",
  skill: "karpathy-spec",
  detects: ["new", "existing"],
  outputs: ["PRD.md"],
  stages: [{ id: "goal", title: "Excavate the goal", prompt: "stages/1-goal.md", exitable: true }],
  dir: "/tmp/methods/karpathy",
};

test("prompt names the method's skill and matches the spike-verified shape", () => {
  const detection: Detection = { projectState: "new", cwd: "/tmp/scratch", sourceFileCount: 0 };
  const prompt = buildMethodPrompt(method, detection);
  assert.equal(
    prompt,
    'Run the karpathy-spec skill to set up this project spec-first. Detection context (from conan-cli): {"projectState":"new","cwd":"/tmp/scratch","sourceFileCount":0}',
  );
});

test("prompt is a single line with the detection context as parseable JSON", () => {
  const detection: Detection = { projectState: "existing", cwd: "/tmp/app", sourceFileCount: 42 };
  const prompt = buildMethodPrompt(method, detection);
  assert.ok(!prompt.includes("\n"));
  const json = prompt.slice(prompt.indexOf("{"));
  assert.deepEqual(JSON.parse(json), {
    projectState: "existing",
    cwd: "/tmp/app",
    sourceFileCount: 42,
  });
});
