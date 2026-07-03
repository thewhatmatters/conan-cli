import { cp, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Method } from "./registry.js";

/**
 * Skill installer — makes the chosen method's skill actually available in
 * the handed-off claude session. conan-cli ships its skills inside the
 * package (skills/<skill>/); customer machines don't have them, so dispatch
 * copies the bundled skill into the user's skills directory before spawning
 * claude. The installed copy is fully self-contained: the method's stage
 * prompt files travel inside the skill directory (SKILL.md resolves
 * `stages/` adjacent to itself in the deployed layout).
 *
 * Provenance contract: every copy we write carries a stamp file
 * (.conan-cli.json). A skill directory WITHOUT our stamp belongs to the
 * user and is never touched — refresh only what we installed.
 */

// skills/ ships alongside src/ (dev) and dist/ (build) inside the package.
const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Provenance stamp written into every installed skill directory. */
export const STAMP_FILE = ".conan-cli.json";
const MANAGED_BY = "conan-cli";

export type InstallStatus =
  | "installed" // fresh copy — the skill wasn't there
  | "refreshed" // our older copy replaced with the current version
  | "up-to-date" // our copy at (or beyond) the current version — no-op
  | "skipped-unmanaged" // a dir without our stamp — never touched
  | "error"; // unexpected failure — dispatch continues regardless

export interface InstallResult {
  status: InstallStatus;
  /** Absolute path of the (target) skill directory. */
  skillDir: string;
  /** Current conan-cli package version (the stamp we install). */
  version: string;
  /** Version found in an existing stamp, when there was one. */
  previousVersion?: string;
  /** One-line detail for "error". */
  detail?: string;
}

export interface InstallOptions {
  /** Target skills directory; defaults to $CONAN_CLI_SKILLS_DIR or ~/.claude/skills. */
  skillsDir?: string;
}

function defaultSkillsDir(): string {
  return process.env["CONAN_CLI_SKILLS_DIR"] ?? join(homedir(), ".claude", "skills");
}

/** Current conan-cli package version ("0.0.0" when unreadable). */
export async function packageVersion(): Promise<string> {
  const raw = await readFile(join(PKG_ROOT, "package.json"), "utf8");
  const version = (JSON.parse(raw) as { version?: unknown }).version;
  return typeof version === "string" ? version : "0.0.0";
}

/** Numeric dotted-version compare: negative when a < b. Non-numeric parts count as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((p) => Number.parseInt(p, 10) || 0);
  const pb = b.split(".").map((p) => Number.parseInt(p, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Read the stamp of an existing skill dir; null means not managed by us. */
async function readStamp(skillDir: string): Promise<{ version: string } | null> {
  let raw: string;
  try {
    raw = await readFile(join(skillDir, STAMP_FILE), "utf8");
  } catch {
    return null;
  }
  try {
    const stamp = JSON.parse(raw) as { managedBy?: unknown; version?: unknown };
    if (stamp.managedBy !== MANAGED_BY || typeof stamp.version !== "string") return null;
    return { version: stamp.version };
  } catch {
    return null;
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Build the self-contained skill copy in a staging dir, then swap it into
 * place — a crash mid-copy must not leave a half-written, stamp-less dir
 * that the unmanaged-refusal rule would then protect forever.
 */
async function installCopy(
  method: Method,
  skillSrcDir: string,
  skillsDir: string,
  skillDir: string,
  version: string,
): Promise<void> {
  const staging = join(skillsDir, `.${method.skill}.staging`);
  await rm(staging, { recursive: true, force: true });
  await mkdir(skillsDir, { recursive: true });
  await cp(skillSrcDir, staging, { recursive: true });
  for (const stage of method.stages) {
    const dest = join(staging, stage.prompt);
    await mkdir(dirname(dest), { recursive: true });
    await cp(join(method.dir, stage.prompt), dest);
  }
  const stamp = { managedBy: MANAGED_BY, version };
  await writeFile(join(staging, STAMP_FILE), `${JSON.stringify(stamp, null, 2)}\n`);
  await rm(skillDir, { recursive: true, force: true });
  await rename(staging, skillDir);
}

/**
 * Ensure the method's skill is installed in the user's skills directory.
 * Never throws — dispatch must reach the claude handoff no matter what;
 * failures come back as a status the caller can report in one line.
 */
export async function ensureSkillInstalled(
  method: Method,
  options: InstallOptions = {},
): Promise<InstallResult> {
  const skillsDir = options.skillsDir ?? defaultSkillsDir();
  const skillDir = join(skillsDir, method.skill);
  let version = "0.0.0";
  try {
    version = await packageVersion();
    if (method.skill.includes("/") || method.skill.includes("..")) {
      return { status: "error", skillDir, version, detail: `unsafe skill name "${method.skill}"` };
    }
    const skillSrcDir = join(PKG_ROOT, "skills", method.skill);
    if (!(await exists(skillSrcDir))) {
      return { status: "error", skillDir, version, detail: `bundled skill missing at ${skillSrcDir}` };
    }

    if (!(await exists(skillDir))) {
      await installCopy(method, skillSrcDir, skillsDir, skillDir, version);
      return { status: "installed", skillDir, version };
    }

    const stamp = await readStamp(skillDir);
    if (stamp === null) {
      return { status: "skipped-unmanaged", skillDir, version };
    }
    if (compareVersions(stamp.version, version) >= 0) {
      return { status: "up-to-date", skillDir, version, previousVersion: stamp.version };
    }
    await installCopy(method, skillSrcDir, skillsDir, skillDir, version);
    return { status: "refreshed", skillDir, version, previousVersion: stamp.version };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { status: "error", skillDir, version, detail };
  }
}
