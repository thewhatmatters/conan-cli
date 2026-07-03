/**
 * Pty driver for interactive menu verification: loads the real registry,
 * runs the menu, and prints the resolved choice as a single JSON line
 * (method objects reduced to their id) so a pty harness can assert on it.
 */
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { loadRegistry } from "../../src/registry.js";
import { runMenu } from "../../src/menu.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const methods = await loadRegistry(join(repoRoot, "methods"));
const choice = await runMenu(methods);
console.log(
  `RESULT:${JSON.stringify(choice.kind === "method" ? { kind: choice.kind, id: choice.method.id } : choice)}`,
);
process.exit(0);
