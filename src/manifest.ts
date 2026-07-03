import { homedir } from "node:os";

import type { Detection } from "./detect.js";
import type { Method } from "./registry.js";
import {
  DIM,
  envColorMode,
  envNoColor,
  fg,
  hexToRgb,
  RESET,
  type ColorMode,
} from "./color.js";

/**
 * Boot manifest — the Hermes-style info block between the splash tagline and
 * the menu: what methods are loaded, what skill each drives, and what the
 * detector made of the current directory. Dim labels, gold method names,
 * plain values; every line is truncated to the terminal width so the block
 * never wraps into garbage.
 */

const INDENT = "  ";
/** Gap between the label column and the value column. */
const GAP = "   ";
/** Method names pick up the splash ramp's gold stop. */
const GOLD = "#FFC24B";

const LABELS = ["methods", "skills", "project", "cwd"] as const;
const LABEL_WIDTH = Math.max(...LABELS.map((l) => l.length));

export interface ManifestOptions {
  /** Terminal width; defaults to process.stdout.columns (80 if unknown). */
  columns?: number;
  /** Whether stdout is a TTY; defaults to process.stdout.isTTY. */
  isTTY?: boolean;
  /** Disable ANSI colors; defaults to the NO_COLOR env var (no-color.org). */
  noColor?: boolean;
  /** Color depth; defaults to COLORTERM detection (truecolor vs 256). */
  colorMode?: ColorMode;
}

/** Code-point-aware truncate to `width` columns, ellipsis when cut. */
function fit(text: string, width: number): string {
  const chars = [...text];
  if (chars.length <= width) return text;
  if (width <= 0) return "";
  return `${chars.slice(0, width - 1).join("")}…`;
}

/** Home-relative display path, left-truncated: the tail of a path is the news. */
export function fitPath(cwd: string, width: number, home = homedir()): string {
  const display =
    cwd === home ? "~" : cwd.startsWith(`${home}/`) ? `~${cwd.slice(home.length)}` : cwd;
  const chars = [...display];
  if (chars.length <= width) return display;
  if (width <= 0) return "";
  return `…${chars.slice(chars.length - (width - 1)).join("")}`;
}

function projectSummary(detection: Detection): string {
  if (detection.projectState === "new") return "new project — speccing from scratch";
  const files = detection.sourceFileCount === 1 ? "source file" : "source files";
  return `existing codebase · ${detection.sourceFileCount} ${files}`;
}

/**
 * Render the manifest block to a string. Pure given explicit options, like
 * renderSplash, so tests cover every terminal shape without a real TTY.
 */
export function renderManifest(
  methods: Method[],
  detection: Detection,
  version: string,
  options: ManifestOptions = {},
): string {
  const columns = options.columns ?? process.stdout.columns ?? 80;
  const isTTY = options.isTTY ?? process.stdout.isTTY === true;
  const noColor = options.noColor ?? envNoColor();
  const mode: ColorMode =
    !isTTY || noColor ? "none" : (options.colorMode ?? envColorMode());

  const dim = mode === "none" ? "" : DIM;
  const gold = mode === "none" ? "" : fg(hexToRgb(GOLD), mode);
  const reset = mode === "none" ? "" : RESET;

  // Visible width available to a row's value (indent + label + gap eaten).
  const valueWidth = Math.max(columns - INDENT.length - LABEL_WIDTH - GAP.length, 8);

  /** One output line; `label` is empty on continuation rows. */
  const row = (label: string, value: string): string =>
    `${INDENT}${dim}${label.padEnd(LABEL_WIDTH)}${reset}${GAP}${value}`;

  const lines: string[] = [];

  if (methods.length === 0) {
    lines.push(row("methods", "none installed"));
  } else {
    const nameWidth = Math.max(...methods.map((m) => [...m.name].length));
    methods.forEach((method, i) => {
      const name = method.name.padEnd(nameWidth + 3);
      const description = fit(method.description, valueWidth - [...name].length);
      lines.push(row(i === 0 ? "methods" : "", `${gold}${name}${reset}${description}`));
    });

    const skills = [...new Set(methods.map((m) => m.skill))];
    const plain = skills.map((s) => `${s} v${version}`).join(" · ");
    const value =
      [...plain].length > valueWidth
        ? fit(plain, valueWidth)
        : skills.map((s) => `${s} ${dim}v${version}${reset}`).join(" · ");
    lines.push(row("skills", value));
  }

  lines.push(row("project", fit(projectSummary(detection), valueWidth)));
  lines.push(row("cwd", fitPath(detection.cwd, valueWidth)));

  return lines.join("\n");
}
