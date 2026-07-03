import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { compareVersions, ensureSkillInstalled, STAMP_FILE } from "../src/install.js";
import { loadMethod } from "../src/registry.js";

/**
 * Installer contract (US-013): the chosen method's skill lands in the
 * user's skills dir as a fully self-contained, provenance-stamped copy;
 * refreshes only replace our own older copies; anything unstamped is
 * user territory and is never touched. Tests run against a temp skills
 * dir via the skillsDir option — the real ~/.claude is never involved.
 */

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const karpathyDir = join(repoRoot, "methods", "karpathy");

const SKILL_FILES = ["SKILL.md", "stages/1-goal.md", "stages/2-spec.md", "stages/3-verify.md"];

async function scratchSkillsDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), "conan-install-"));
}

async function readStamp(skillDir: string): Promise<{ managedBy: string; version: string }> {
  return JSON.parse(await readFile(join(skillDir, STAMP_FILE), "utf8"));
}

test("fresh install copies a self-contained, stamped skill", async () => {
  const skillsDir = await scratchSkillsDir();
  try {
    const method = await loadMethod(karpathyDir);
    const result = await ensureSkillInstalled(method, { skillsDir });

    assert.equal(result.status, "installed", result.detail);
    assert.equal(result.skillDir, join(skillsDir, "karpathy-spec"));
    for (const file of SKILL_FILES) {
      await stat(join(result.skillDir, file)); // throws if missing
    }
    // Deployed copy matches the shipped stage prompts byte for byte.
    const shipped = await readFile(join(karpathyDir, "stages", "1-goal.md"), "utf8");
    const deployed = await readFile(join(result.skillDir, "stages", "1-goal.md"), "utf8");
    assert.equal(deployed, shipped);
    const stamp = await readStamp(result.skillDir);
    assert.equal(stamp.managedBy, "conan-cli");
    assert.equal(stamp.version, result.version);
  } finally {
    await rm(skillsDir, { recursive: true, force: true });
  }
});

test("second run is an up-to-date no-op", async () => {
  const skillsDir = await scratchSkillsDir();
  try {
    const method = await loadMethod(karpathyDir);
    await ensureSkillInstalled(method, { skillsDir });
    const skillDir = join(skillsDir, "karpathy-spec");
    // A local marker survives a no-op but not a re-copy.
    await writeFile(join(skillDir, "local-marker.txt"), "untouched\n");

    const again = await ensureSkillInstalled(method, { skillsDir });
    assert.equal(again.status, "up-to-date");
    assert.equal(again.previousVersion, again.version);
    assert.equal(await readFile(join(skillDir, "local-marker.txt"), "utf8"), "untouched\n");
  } finally {
    await rm(skillsDir, { recursive: true, force: true });
  }
});

test("stale version stamp triggers a clean refresh", async () => {
  const skillsDir = await scratchSkillsDir();
  try {
    const method = await loadMethod(karpathyDir);
    await ensureSkillInstalled(method, { skillsDir });
    const skillDir = join(skillsDir, "karpathy-spec");
    // Simulate an old install: stale stamp, drifted content, leftover file.
    await writeFile(
      join(skillDir, STAMP_FILE),
      `${JSON.stringify({ managedBy: "conan-cli", version: "0.0.0" })}\n`,
    );
    await writeFile(join(skillDir, "SKILL.md"), "outdated body\n");
    await writeFile(join(skillDir, "leftover.txt"), "from the old version\n");

    const result = await ensureSkillInstalled(method, { skillsDir });
    assert.equal(result.status, "refreshed", result.detail);
    assert.equal(result.previousVersion, "0.0.0");
    const shipped = await readFile(join(repoRoot, "skills", "karpathy-spec", "SKILL.md"), "utf8");
    assert.equal(await readFile(join(skillDir, "SKILL.md"), "utf8"), shipped);
    await assert.rejects(stat(join(skillDir, "leftover.txt"))); // refresh is a clean swap
    assert.equal((await readStamp(skillDir)).version, result.version);
  } finally {
    await rm(skillsDir, { recursive: true, force: true });
  }
});

test("an existing skill dir without our stamp is never touched", async () => {
  const skillsDir = await scratchSkillsDir();
  try {
    const method = await loadMethod(karpathyDir);
    const skillDir = join(skillsDir, "karpathy-spec");
    await mkdir(skillDir, { recursive: true });
    await writeFile(join(skillDir, "SKILL.md"), "the user's own skill\n");

    const result = await ensureSkillInstalled(method, { skillsDir });
    assert.equal(result.status, "skipped-unmanaged");
    assert.equal(await readFile(join(skillDir, "SKILL.md"), "utf8"), "the user's own skill\n");
    await assert.rejects(stat(join(skillDir, STAMP_FILE))); // no stamp planted either
    await assert.rejects(stat(join(skillDir, "stages"))); // no partial copy
  } finally {
    await rm(skillsDir, { recursive: true, force: true });
  }
});

test("compareVersions orders dotted versions numerically", () => {
  assert.ok(compareVersions("0.0.9", "0.1.0") < 0);
  assert.ok(compareVersions("0.10.0", "0.9.0") > 0);
  assert.equal(compareVersions("1.2.3", "1.2.3"), 0);
});
