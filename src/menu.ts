import { isCancel, log, select } from "@clack/prompts";
import type { Method } from "./registry.js";

/**
 * Menu shell over the Methods registry — Stage 0's "How do you want to
 * start?". Data-driven: method entries come from the registry, never
 * hard-coded here. The one-keystroke escape hatch ("Start Claude instead")
 * is the contract that makes auto-run acceptable, so every cancel and every
 * non-interactive context resolves to it — never to a crash.
 */

export type MenuChoice =
  | { kind: "start-claude"; cancelled?: true }
  | { kind: "method"; method: Method };

export interface MenuIO {
  /** Whether stdin AND stdout are TTYs; defaults to the real process. */
  isTTY?: boolean;
}

type TopAction = "methods" | "create-method" | "start-claude";

const START_CLAUDE: MenuChoice = { kind: "start-claude" };

/**
 * Cancel resolves to start-claude like the explicit entry, but stays
 * distinguishable: the dispatch gives the cancel path a stdin-drain grace
 * window (a rapid second Ctrl-C must not blow through into the booting
 * claude), while an explicit pick spawns immediately.
 */
const CANCELLED: MenuChoice = { kind: "start-claude", cancelled: true };

/** Sentinel for the submenu's explicit way back to the top level. */
const BACK = "back";

function envIsTTY(): boolean {
  return process.stdin.isTTY === true && process.stdout.isTTY === true;
}

/** Top-level choices. "Create a Method" is listed but inert in v1. */
export function topLevelOptions(): { value: TopAction; label: string; hint?: string }[] {
  return [
    { value: "methods", label: "Methods", hint: "guided, spec-first setup" },
    { value: "create-method", label: "Create a Method (coming soon)", hint: "not available yet" },
    { value: "start-claude", label: "Start Claude instead" },
  ];
}

/** Submenu options built from the registry: one entry per method, name + description. */
export function methodOptions(methods: Method[]): { value: Method; label: string; hint: string }[] {
  return methods.map((method) => ({
    value: method,
    label: method.name,
    hint: method.description,
  }));
}

/**
 * Run the Stage-0 menu and resolve what to do next. Never throws for user
 * input: cancel (Ctrl-C / Escape) at any prompt resolves to start-claude,
 * and non-TTY contexts skip the menu entirely.
 */
export async function runMenu(methods: Method[], io: MenuIO = {}): Promise<MenuChoice> {
  const interactive = io.isTTY ?? envIsTTY();
  if (!interactive) return START_CLAUDE;

  for (;;) {
    const action = await select<TopAction>({
      message: "How do you want to start?",
      options: topLevelOptions(),
    });
    if (isCancel(action)) return CANCELLED;
    if (action === "start-claude") return START_CLAUDE;

    if (action === "create-method") {
      log.info("Create a Method is coming soon — nothing to do here yet.");
      continue;
    }

    if (methods.length === 0) {
      log.warn("No methods installed.");
      continue;
    }
    const picked = await select<Method | typeof BACK>({
      message: "Pick a method",
      options: [...methodOptions(methods), { value: BACK, label: "← Back" }],
    });
    if (isCancel(picked)) return CANCELLED;
    if (picked === BACK) continue;
    return { kind: "method", method: picked };
  }
}
