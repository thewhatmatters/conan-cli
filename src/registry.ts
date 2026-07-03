import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Methods registry — the data-driven core of conan-cli.
 *
 * A Method is a registry entry (methods/<id>/method.json), never code:
 * adding a method is adding a directory, not rewriting the menu.
 * Schema mirrors the PRD's Data model section verbatim.
 */

export type ProjectState = "new" | "existing";

export interface MethodStage {
  id: string;
  title: string;
  /** Path to the stage's markdown prompt, relative to the method dir. */
  prompt: string;
  exitable: boolean;
  /** Optional enhancement hint naming a skill — never a dependency. */
  composes?: string;
}

export interface Method {
  id: string;
  name: string;
  description: string;
  /** The Claude Code skill this method invokes at handoff. */
  skill: string;
  detects: ProjectState[];
  outputs: string[];
  stages: MethodStage[];
  /** Absolute path to the method's directory (set by the loader). */
  dir: string;
}

const PROJECT_STATES: readonly string[] = ["new", "existing"];

/** Validation failure: one line, names the file and the field. */
export class MethodValidationError extends Error {
  constructor(file: string, field: string, problem: string) {
    super(`Invalid method.json at ${file}: field "${field}" ${problem}`);
    this.name = "MethodValidationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(
  obj: Record<string, unknown>,
  field: string,
  file: string,
  label = field,
): string {
  const value = obj[field];
  if (typeof value !== "string" || value.length === 0) {
    throw new MethodValidationError(file, label, "must be a non-empty string");
  }
  return value;
}

function parseStage(value: unknown, index: number, file: string): MethodStage {
  const at = `stages[${index}]`;
  if (!isRecord(value)) {
    throw new MethodValidationError(file, at, "must be an object");
  }
  const exitable = value["exitable"];
  if (typeof exitable !== "boolean") {
    throw new MethodValidationError(file, `${at}.exitable`, "must be a boolean");
  }
  const stage: MethodStage = {
    id: requireString(value, "id", file, `${at}.id`),
    title: requireString(value, "title", file, `${at}.title`),
    prompt: requireString(value, "prompt", file, `${at}.prompt`),
    exitable,
  };
  if (value["composes"] !== undefined) {
    stage.composes = requireString(value, "composes", file, `${at}.composes`);
  }
  return stage;
}

/**
 * Validate a parsed method.json value. `file` is used in error messages;
 * `dir` becomes the method's resolved directory.
 */
export function parseMethod(value: unknown, file: string, dir: string): Method {
  if (!isRecord(value)) {
    throw new MethodValidationError(file, "(root)", "must be a JSON object");
  }

  const id = requireString(value, "id", file);
  const name = requireString(value, "name", file);
  const description = requireString(value, "description", file);
  const skill = requireString(value, "skill", file);

  const detects = value["detects"];
  if (!Array.isArray(detects) || detects.length === 0) {
    throw new MethodValidationError(file, "detects", "must be a non-empty array");
  }
  for (const d of detects) {
    if (typeof d !== "string" || !PROJECT_STATES.includes(d)) {
      throw new MethodValidationError(
        file,
        "detects",
        `contains ${JSON.stringify(d)}; allowed values are "new" and "existing"`,
      );
    }
  }

  const outputs = value["outputs"];
  if (!Array.isArray(outputs) || outputs.some((o) => typeof o !== "string" || o.length === 0)) {
    throw new MethodValidationError(file, "outputs", "must be an array of non-empty strings");
  }

  const stages = value["stages"];
  if (!Array.isArray(stages) || stages.length === 0) {
    throw new MethodValidationError(file, "stages", "must be a non-empty array");
  }

  return {
    id,
    name,
    description,
    skill,
    detects: detects as ProjectState[],
    outputs: outputs as string[],
    stages: stages.map((s, i) => parseStage(s, i, file)),
    dir,
  };
}

/** Load and validate a single method from its directory. */
export async function loadMethod(methodDir: string): Promise<Method> {
  const file = join(methodDir, "method.json");
  let raw: string;
  try {
    raw = await readFile(file, "utf8");
  } catch {
    throw new Error(`Missing method.json at ${file}`);
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Malformed JSON in ${file}: ${detail}`);
  }
  return parseMethod(value, file, methodDir);
}

/**
 * Load every method under `methodsDir` (methods/<id>/method.json).
 * Directories without a method.json are skipped; an invalid one throws.
 */
export async function loadRegistry(methodsDir: string): Promise<Method[]> {
  let entries;
  try {
    entries = await readdir(methodsDir, { withFileTypes: true });
  } catch {
    throw new Error(`Methods directory not found: ${methodsDir}`);
  }
  const methods: Method[] = [];
  for (const entry of entries.filter((e) => e.isDirectory())) {
    const dir = join(methodsDir, entry.name);
    try {
      methods.push(await loadMethod(dir));
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("Missing method.json")) {
        continue;
      }
      throw err;
    }
  }
  return methods.sort((a, b) => a.name.localeCompare(b.name));
}
