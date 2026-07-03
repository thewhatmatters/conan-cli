import { test } from "node:test";
import assert from "node:assert/strict";

import { fitPath, renderManifest } from "../src/manifest.js";
import type { Detection } from "../src/detect.js";
import type { Method } from "../src/registry.js";

/**
 * Boot manifest (the Hermes-style info block under the splash): pure
 * renderer, so every terminal shape and color depth is covered here without
 * a TTY. The smoke test covers its place in the real boot sequence.
 */

function method(overrides: Partial<Method> = {}): Method {
  return {
    id: "karpathy",
    name: "Karpathy",
    description: "Deep spec interview → PRD.md + CLAUDE.md",
    skill: "karpathy-spec",
    detects: ["new", "existing"],
    outputs: ["PRD.md", "CLAUDE.md"],
    stages: [],
    dir: "/tmp/methods/karpathy",
    ...overrides,
  };
}

const NEW_PROJECT: Detection = { projectState: "new", cwd: "/tmp/p", sourceFileCount: 0 };
const EXISTING: Detection = { projectState: "existing", cwd: "/tmp/p", sourceFileCount: 42 };
const ONE_FILE: Detection = { projectState: "existing", cwd: "/tmp/p", sourceFileCount: 1 };

const PLAIN = { columns: 100, isTTY: true, noColor: true } as const;

test("manifest: methods, skills, and project rows in plain mode", () => {
  const out = renderManifest([method()], NEW_PROJECT, "0.0.2", PLAIN);
  const lines = out.split("\n");
  assert.equal(lines.length, 4);
  assert.match(lines[0]!, /^  methods\s+Karpathy\s+Deep spec interview → PRD\.md \+ CLAUDE\.md$/);
  assert.match(lines[1]!, /^  skills\s+karpathy-spec v0\.0\.2$/);
  assert.match(lines[2]!, /^  project\s+new project — speccing from scratch$/);
  assert.match(lines[3]!, /^  cwd\s+\/tmp\/p$/);
});

test("manifest: existing codebase wording with plural and singular counts", () => {
  const many = renderManifest([method()], EXISTING, "0.0.2", PLAIN);
  assert.match(many, /existing codebase · 42 source files/);
  const one = renderManifest([method()], ONE_FILE, "0.0.2", PLAIN);
  assert.match(one, /existing codebase · 1 source file$/m);
});

test("manifest: multiple methods align under one label, skills deduped", () => {
  const methods = [
    method(),
    method({ id: "conan", name: "conan", description: "Light env scaffold → CLAUDE.md", skill: "karpathy-spec" }),
  ];
  const out = renderManifest(methods, NEW_PROJECT, "0.0.2", PLAIN);
  const lines = out.split("\n");
  assert.equal(lines.length, 5);
  assert.match(lines[0]!, /^  methods\s+Karpathy/);
  // Continuation row: no label, name starts at the same column.
  assert.match(lines[1]!, /^  \s+conan/);
  assert.equal(lines[0]!.indexOf("Karpathy"), lines[1]!.indexOf("conan"));
  // Same skill twice → listed once.
  assert.equal(lines[2]!.split("karpathy-spec").length - 1, 1);
});

test("manifest: empty registry says so and keeps the project row", () => {
  const out = renderManifest([], NEW_PROJECT, "0.0.2", PLAIN);
  const lines = out.split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0]!, /^  methods\s+none installed$/);
  assert.match(lines[1]!, /^  project\s+new project/);
  assert.match(lines[2]!, /^  cwd\s+\/tmp\/p$/);
});

test("manifest: cwd shortens under home and left-truncates keeping the tail", () => {
  assert.equal(fitPath("/Users/dev/projects/app", 40, "/Users/dev"), "~/projects/app");
  assert.equal(fitPath("/Users/dev", 40, "/Users/dev"), "~");
  // Sibling of home must not be shortened.
  assert.equal(fitPath("/Users/developer/app", 40, "/Users/dev"), "/Users/developer/app");
  // Left truncation: the tail survives, ellipsis marks the cut head.
  assert.equal(fitPath("/Users/dev/very/deep/nested/dir", 12, "/Users/dev"), "…/nested/dir");
});

test("manifest: no line exceeds the terminal width (narrow truncates with ellipsis)", () => {
  const long = method({
    description:
      "Deep, multi-round spec interview that excavates the real goal → PRD.md + CLAUDE.md (faithful 3-layer method)",
  });
  const columns = 50;
  const out = renderManifest([long], EXISTING, "0.0.2", { ...PLAIN, columns });
  for (const line of out.split("\n")) {
    assert.ok([...line].length <= columns, `line wider than ${columns}: ${JSON.stringify(line)}`);
  }
  assert.match(out, /…/);
});

test("manifest: colors on for TTY truecolor, labels dim and names gold", () => {
  const out = renderManifest([method()], NEW_PROJECT, "0.0.2", {
    columns: 100,
    isTTY: true,
    noColor: false,
    colorMode: "truecolor",
  });
  assert.ok(out.includes("\x1b[2m"), "dim labels expected");
  assert.ok(out.includes("\x1b[38;2;255;194;75m"), "gold method name expected");
  assert.ok(out.includes("\x1b[0m"), "resets expected");
});

test("manifest: non-TTY and NO_COLOR render zero escape codes", () => {
  for (const options of [
    { columns: 100, isTTY: false, noColor: false },
    { columns: 100, isTTY: true, noColor: true },
  ]) {
    const out = renderManifest([method()], NEW_PROJECT, "0.0.2", options);
    assert.ok(!out.includes("\x1b["), `escape codes leaked: ${JSON.stringify(out)}`);
  }
});
