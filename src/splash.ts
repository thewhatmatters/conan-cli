import figlet from "figlet";
import gradient from "gradient-string";

/**
 * Branded CONAN splash — figlet wordmark with a gradient ramp, plus the
 * tagline. Width-aware: narrow terminals and non-TTY output get a plain
 * single-line banner so ASCII art never wraps into garbage.
 *
 * Precedent: oh-my-logo / gradient-figlet (research report §4).
 */

const WORDMARK = "CONAN";
const TAGLINE = "spec-first project setup";

/** Below this width the figlet art risks wrapping; fall back to one line. */
const MIN_ART_COLUMNS = 60;

/** Fire ramp for the wordmark (crimson → ember → gold). */
const RAMP = ["#e63946", "#f77f00", "#fcbf49"];

export interface SplashOptions {
  /** Terminal width; defaults to process.stdout.columns (80 if unknown). */
  columns?: number;
  /** Whether stdout is a TTY; defaults to process.stdout.isTTY. */
  isTTY?: boolean;
  /** Disable ANSI colors; defaults to the NO_COLOR env var (no-color.org). */
  noColor?: boolean;
}

function envNoColor(): boolean {
  const value = process.env.NO_COLOR;
  return value !== undefined && value !== "";
}

/**
 * Render the splash to a string. Pure given explicit options, so tests can
 * cover every terminal shape without a real TTY.
 */
export function renderSplash(options: SplashOptions = {}): string {
  const columns = options.columns ?? process.stdout.columns ?? 80;
  const isTTY = options.isTTY ?? process.stdout.isTTY === true;
  const noColor = options.noColor ?? envNoColor();

  // ◆ (U+25C6) over ⚔: crossed-swords fits the brand but lacks glyph
  // coverage in common monospace fonts — xterm.js renders it as ×.
  const plainBanner = `◆  ${WORDMARK} — ${TAGLINE}`;
  if (!isTTY || columns < MIN_ART_COLUMNS) return plainBanner;

  const art = figlet
    .textSync(WORDMARK, { font: "Standard" })
    .replace(/[ \t]+$/gm, "")
    .replace(/^\n+|\n+$/g, "");

  // Defense in depth: if the art is still wider than the terminal, wrap-proof
  // it by falling back to the single-line banner.
  const artWidth = Math.max(...art.split("\n").map((line) => line.length));
  if (artWidth > columns) return plainBanner;

  const wordmark = noColor ? art : gradient(RAMP).multiline(art);
  return `${wordmark}\n\n  ◆  ${TAGLINE}`;
}

/** Print the splash (plus a trailing blank line) to stdout. */
export function splash(options: SplashOptions = {}): void {
  console.log(renderSplash(options));
  console.log();
}
