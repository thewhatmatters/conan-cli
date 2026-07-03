#!/usr/bin/env node

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { detect } from "./detect.js";
import { drainStdin } from "./drain.js";
import { handoff, type HandoffOptions } from "./handoff.js";
import { ensureSkillInstalled, packageVersion } from "./install.js";
import { renderManifest } from "./manifest.js";
import { runMenu, type MenuChoice } from "./menu.js";
import { buildMethodPrompt } from "./prompt.js";
import { loadRegistry, type Method } from "./registry.js";
import { splash } from "./splash.js";

/**
 * Entry point — Stage 0 end to end: splash → detect → menu → handoff.
 * Every path ends by becoming a claude session (the exec-claude contract),
 * and no user action may surface a stack trace: unexpected failures print
 * one line and still hand off to plain claude.
 */

// methods/ ships alongside src/ (dev) and dist/ (build) inside the package.
const METHODS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "methods");

// Test seam: override the spawned executable (stub agents in smoke tests).
const CLAUDE_COMMAND = process.env["CONAN_CLI_CLAUDE"];

// Once claude owns the terminal, Ctrl-C belongs to it — the parent shares
// the foreground process group and must not die first. During clack prompts
// raw mode delivers Ctrl-C as a keystroke (menu resolves it to start-claude),
// so this only covers the gaps between prompts and the handed-off session.
process.on("SIGINT", () => {});

/** Registry or menu failure must never strand the user: fall back to plain claude. */
async function chooseFromMenu(methods: Method[]): Promise<MenuChoice> {
  try {
    return await runMenu(methods);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`conan-cli: ${detail}`);
    console.error("Starting plain claude instead.");
    return { kind: "start-claude" };
  }
}

/**
 * Make the method's skill available to the handed-off session. Reports in
 * one line and never blocks the handoff — a session without the skill can
 * still be steered by hand, a stranded user cannot.
 */
async function installMethodSkill(method: Method): Promise<void> {
  const result = await ensureSkillInstalled(method);
  switch (result.status) {
    case "installed":
      console.log(`  Installed the ${method.skill} skill (v${result.version}).\n`);
      break;
    case "refreshed":
      console.log(
        `  Updated the ${method.skill} skill (v${result.previousVersion} → v${result.version}).\n`,
      );
      break;
    case "skipped-unmanaged":
      console.error(
        `conan-cli: ${result.skillDir} exists but is not managed by conan-cli — leaving it untouched.`,
      );
      break;
    case "error":
      console.error(
        `conan-cli: could not install the ${method.skill} skill (${result.detail}) — continuing.`,
      );
      break;
    case "up-to-date":
      break;
  }
}

async function main(): Promise<never> {
  const cwd = process.cwd();
  splash();
  const detection = await detect(cwd);

  // Registry failure degrades to an empty manifest + the menu's escape hatch
  // path — the boot manifest and the menu must agree on what's loaded.
  let methods: Method[] = [];
  let registryError: string | null = null;
  try {
    methods = await loadRegistry(METHODS_DIR);
  } catch (error) {
    registryError = error instanceof Error ? error.message : String(error);
  }

  console.log(renderManifest(methods, detection, await packageVersion()));
  console.log();

  let choice: MenuChoice;
  if (registryError === null) {
    choice = await chooseFromMenu(methods);
  } else {
    console.error(`conan-cli: ${registryError}`);
    console.error("Starting plain claude instead.");
    choice = { kind: "start-claude" };
  }
  const options: HandoffOptions = { cwd };
  if (CLAUDE_COMMAND !== undefined) options.command = CLAUDE_COMMAND;
  if (choice.kind === "method") {
    await installMethodSkill(choice.method);
    options.initialPrompt = buildMethodPrompt(choice.method, detection);
  } else if (choice.cancelled === true) {
    // Cancel path only: a rapid second Ctrl-C lands in this grace window
    // and is discarded instead of killing the just-booting claude. The
    // explicit "Start Claude instead" pick stays instant.
    await drainStdin();
  }
  return handoff(options);
}

try {
  await main();
} catch (error) {
  const detail = error instanceof Error ? error.message : String(error);
  console.error(`conan-cli: unexpected error: ${detail}`);
  const fallback: HandoffOptions = { cwd: process.cwd() };
  if (CLAUDE_COMMAND !== undefined) fallback.command = CLAUDE_COMMAND;
  await handoff(fallback);
}
