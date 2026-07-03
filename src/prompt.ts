import type { Detection } from "./detect.js";
import type { Method } from "./registry.js";

/**
 * Initial prompt that primes the handed-off claude session to run the
 * chosen method's skill. Shape verified by the US-009 spike (5/5 trials):
 * name the skill, then carry the detection context inline as one-line JSON —
 * no temp file, zero footprint in the target directory.
 * Canon: docs/decisions/handoff-invocation.md.
 */
export function buildMethodPrompt(method: Method, detection: Detection): string {
  const context = JSON.stringify({
    projectState: detection.projectState,
    cwd: detection.cwd,
    sourceFileCount: detection.sourceFileCount,
  });
  return `Run the ${method.skill} skill to set up this project spec-first. Detection context (from conan-cli): ${context}`;
}
