import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { detect } from "../src/detect.js";

async function scratchDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), "conan-detect-"));
}

test("empty dir detects as new", async () => {
  const dir = await scratchDir();
  try {
    const result = await detect(dir);
    assert.equal(result.projectState, "new");
    assert.equal(result.cwd, dir);
    assert.equal(result.sourceFileCount, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("dir with only .git and README.md detects as new", async () => {
  const dir = await scratchDir();
  try {
    await mkdir(join(dir, ".git"));
    await writeFile(join(dir, ".git", "HEAD"), "ref: refs/heads/main\n");
    await writeFile(join(dir, "README.md"), "# hello\n");
    await writeFile(join(dir, ".gitignore"), "node_modules\n");

    const result = await detect(dir);
    assert.equal(result.projectState, "new");
    assert.equal(result.sourceFileCount, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("dir with src/*.ts detects as existing", async () => {
  const dir = await scratchDir();
  try {
    await mkdir(join(dir, "src"));
    await writeFile(join(dir, "src", "index.ts"), "export {};\n");
    await writeFile(join(dir, "src", "util.ts"), "export {};\n");
    await writeFile(join(dir, "README.md"), "# hello\n");

    const result = await detect(dir);
    assert.equal(result.projectState, "existing");
    assert.equal(result.cwd, dir);
    assert.equal(result.sourceFileCount, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("source inside node_modules or dist does not count", async () => {
  const dir = await scratchDir();
  try {
    await mkdir(join(dir, "node_modules", "pkg"), { recursive: true });
    await writeFile(join(dir, "node_modules", "pkg", "index.js"), "module.exports = {};\n");
    await mkdir(join(dir, "dist"));
    await writeFile(join(dir, "dist", "index.js"), "export {};\n");

    const result = await detect(dir);
    assert.equal(result.projectState, "new");
    assert.equal(result.sourceFileCount, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("docs and config files alone do not make a project existing", async () => {
  const dir = await scratchDir();
  try {
    await writeFile(join(dir, "notes.txt"), "notes\n");
    await writeFile(join(dir, "config.json"), "{}\n");
    await mkdir(join(dir, "docs"));
    await writeFile(join(dir, "docs", "plan.md"), "# plan\n");

    const result = await detect(dir);
    assert.equal(result.projectState, "new");
    assert.equal(result.sourceFileCount, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("nested source files are found and counted", async () => {
  const dir = await scratchDir();
  try {
    await mkdir(join(dir, "app", "lib"), { recursive: true });
    await writeFile(join(dir, "app", "lib", "core.py"), "pass\n");

    const result = await detect(dir);
    assert.equal(result.projectState, "existing");
    assert.equal(result.sourceFileCount, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
