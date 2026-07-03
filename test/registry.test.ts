import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  loadMethod,
  loadRegistry,
  parseMethod,
  MethodValidationError,
} from "../src/registry.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

const validEntry = {
  id: "karpathy",
  name: "Karpathy",
  description: "Deep spec interview",
  skill: "karpathy-spec",
  detects: ["new", "existing"],
  outputs: ["PRD.md"],
  stages: [
    { id: "goal", title: "Excavate the goal", prompt: "stages/1-goal.md", exitable: true },
    { id: "spec", title: "Draft the spec", prompt: "stages/2-spec.md", exitable: true, composes: "generate-prd" },
  ],
};

test("valid entry parses with all fields", () => {
  const method = parseMethod(validEntry, "method.json", "/methods/karpathy");
  assert.equal(method.id, "karpathy");
  assert.equal(method.skill, "karpathy-spec");
  assert.deepEqual(method.detects, ["new", "existing"]);
  assert.equal(method.stages.length, 2);
  assert.equal(method.stages[1]?.composes, "generate-prd");
  assert.equal(method.dir, "/methods/karpathy");
});

test("missing required field rejects with file and field in one line", () => {
  const { skill: _omitted, ...missingSkill } = validEntry;
  assert.throws(
    () => parseMethod(missingSkill, "methods/broken/method.json", "methods/broken"),
    (err: unknown) => {
      assert.ok(err instanceof MethodValidationError);
      assert.ok(!err.message.includes("\n"), "error must be one line");
      assert.ok(err.message.includes("methods/broken/method.json"), "error must name the file");
      assert.ok(err.message.includes('"skill"'), "error must name the field");
      return true;
    },
  );
});

test("invalid stage field names the stage index", () => {
  const badStage = {
    ...validEntry,
    stages: [{ id: "goal", title: "Excavate", prompt: "stages/1-goal.md", exitable: "yes" }],
  };
  assert.throws(
    () => parseMethod(badStage, "m.json", "m"),
    /field "stages\[0\]\.exitable" must be a boolean/,
  );
});

test("bad detects value rejects", () => {
  const badDetects = { ...validEntry, detects: ["new", "greenfield"] };
  assert.throws(
    () => parseMethod(badDetects, "m.json", "m"),
    /field "detects" contains "greenfield"/,
  );
});

test("shipped methods/karpathy/method.json loads via loadMethod", async () => {
  const method = await loadMethod(join(repoRoot, "methods", "karpathy"));
  assert.equal(method.id, "karpathy");
  assert.equal(method.name, "Karpathy");
  assert.equal(method.stages.length, 4);
  assert.deepEqual(method.outputs, ["PRD.md", "CLAUDE.md"]);
});

test("shipped karpathy stage prompts exist, carry the canonical prompts verbatim, and state exit/resume contracts", async () => {
  const method = await loadMethod(join(repoRoot, "methods", "karpathy"));
  const canonical = [
    "interview me to identify the goal of this project",
    "bias towards smaller and more compartmentalized specs",
    "make me verify key decisions explicitly to ensure nothing is missed",
  ];
  // Stages 1-3 are Karpathy's canonical prompts; stage 4 (CLAUDE.md from the
  // locked PRD) is the house environment stage and has no canonical line.
  assert.equal(method.stages.length, 4);
  for (const [i, stage] of method.stages.entries()) {
    const text = await readFile(join(method.dir, stage.prompt), "utf8");
    if (i < canonical.length) {
      assert.ok(text.includes(canonical[i]!), `${stage.prompt} must include its canonical prompt verbatim`);
    }
    assert.ok(/## Exit \/ resume contract/.test(text), `${stage.prompt} must state its exit/resume contract`);
  }
});

test("loadRegistry loads valid dirs, skips non-method dirs, rejects malformed JSON clearly", async () => {
  const dir = await mkdtemp(join(tmpdir(), "conan-registry-"));
  try {
    await mkdir(join(dir, "alpha"));
    await writeFile(
      join(dir, "alpha", "method.json"),
      JSON.stringify({ ...validEntry, id: "alpha", name: "Alpha" }),
    );
    await mkdir(join(dir, "notes"));

    const methods = await loadRegistry(dir);
    assert.equal(methods.length, 1);
    assert.equal(methods[0]?.id, "alpha");

    await mkdir(join(dir, "broken"));
    await writeFile(join(dir, "broken", "method.json"), "{ not json");
    await assert.rejects(loadRegistry(dir), (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.ok(err.message.startsWith("Malformed JSON in"), "clear error, not a stack-first crash");
      assert.ok(err.message.includes(join(dir, "broken", "method.json")));
      return true;
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
