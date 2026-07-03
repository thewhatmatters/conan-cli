import { readdir } from "node:fs/promises";
import { extname, join } from "node:path";

import type { ProjectState } from "./registry.js";

/**
 * Project-context detection — tells the chosen Method whether it is
 * speccing from scratch ("new") or populating from code ("existing").
 *
 * "Existing" requires actual source files: a directory holding only
 * dotfiles, README/docs, or config does not count as a codebase.
 */

export interface Detection {
  projectState: ProjectState;
  cwd: string;
  sourceFileCount: number;
}

/** Extensions that mark a file as source code (not docs/config/assets). */
const SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".rb",
  ".go",
  ".rs",
  ".java",
  ".kt",
  ".swift",
  ".c",
  ".h",
  ".cpp",
  ".cc",
  ".hpp",
  ".m",
  ".mm",
  ".cs",
  ".php",
  ".scala",
  ".ex",
  ".exs",
  ".erl",
  ".clj",
  ".hs",
  ".lua",
  ".pl",
  ".r",
  ".zig",
  ".vue",
  ".svelte",
  ".astro",
  ".sql",
  ".sh",
  ".bash",
  ".zsh",
]);

/** Directories that never count toward (and are never walked for) source. */
const IGNORED_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "dist",
  "build",
  "out",
  "target",
  "vendor",
  "coverage",
  "__pycache__",
  ".venv",
  "venv",
]);

/** Depth cap keeps detection fast in pathological trees. */
const MAX_DEPTH = 6;

function isSourceFile(name: string): boolean {
  if (name.startsWith(".")) return false;
  return SOURCE_EXTENSIONS.has(extname(name).toLowerCase());
}

async function countSourceFiles(dir: string, depth: number): Promise<number> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return 0; // unreadable dir: treat as empty rather than crash detection
  }
  let count = 0;
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (depth < MAX_DEPTH && !IGNORED_DIRS.has(entry.name) && !entry.name.startsWith(".")) {
        count += await countSourceFiles(join(dir, entry.name), depth + 1);
      }
    } else if (entry.isFile() && isSourceFile(entry.name)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Detect whether `cwd` is a fresh directory or an existing codebase.
 * The result is passed to the chosen Method so it can adapt
 * ("spec from scratch" vs "populate from code").
 */
export async function detect(cwd: string): Promise<Detection> {
  const sourceFileCount = await countSourceFiles(cwd, 0);
  return {
    projectState: sourceFileCount > 0 ? "existing" : "new",
    cwd,
    sourceFileCount,
  };
}
