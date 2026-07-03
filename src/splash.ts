import figlet from "figlet";

/**
 * Branded CONAN splash — solid-block figlet wordmark with a vertical
 * cream→umber ramp on the block faces and a deep-brown shadow layer on the
 * font's box-drawing characters (the bevel/drop-shadow read), plus the
 * tagline. Width-aware: narrow terminals and non-TTY output get a plain
 * single-line banner so ASCII art never wraps into garbage.
 *
 * Reference: the HERMES-AGENT banner aesthetic (US-015).
 */

const WORDMARK = "CONAN";
const TAGLINE = "spec-first project setup";

/** Below this width the figlet art risks wrapping; fall back to one line. */
const MIN_ART_COLUMNS = 60;

/**
 * Solid-block fonts with built-in shadow characters, in preference order.
 * All three ship in the figlet npm package's fonts/ directory.
 */
const FONTS = ["ANSI Shadow", "Block", "Colossal"] as const;

/** Vertical face ramp, light at top: cream → gold → amber → umber. */
const RAMP = ["#F7E7C3", "#FFC24B", "#E67E22", "#7C3F00"];

/** Deep brown for the font's shadow/box-drawing characters. */
const SHADOW = "#4A2C0B";

export type ColorMode = "truecolor" | "256" | "none";

export interface SplashOptions {
  /** Terminal width; defaults to process.stdout.columns (80 if unknown). */
  columns?: number;
  /** Whether stdout is a TTY; defaults to process.stdout.isTTY. */
  isTTY?: boolean;
  /** Disable ANSI colors; defaults to the NO_COLOR env var (no-color.org). */
  noColor?: boolean;
  /** Color depth; defaults to COLORTERM detection (truecolor vs 256). */
  colorMode?: ColorMode;
}

function envNoColor(): boolean {
  const value = process.env.NO_COLOR;
  return value !== undefined && value !== "";
}

/** Truecolor only when COLORTERM says so; otherwise approximate in 256. */
function envColorMode(): ColorMode {
  const colorterm = process.env.COLORTERM ?? "";
  return /truecolor|24bit/i.test(colorterm) ? "truecolor" : "256";
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/** Sample the multi-stop face ramp at t in [0, 1]. */
function rampAt(t: number): Rgb {
  const stops = RAMP.map(hexToRgb);
  const scaled = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(scaled), stops.length - 2);
  const f = scaled - i;
  const a = stops[i]!;
  const b = stops[i + 1]!;
  return { r: lerp(a.r, b.r, f), g: lerp(a.g, b.g, f), b: lerp(a.b, b.b, f) };
}

/** Nearest xterm-256 color via the 6×6×6 cube. */
function rgbTo256(c: Rgb): number {
  const level = (v: number) =>
    v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.round((v - 35) / 40));
  return 16 + 36 * level(c.r) + 6 * level(c.g) + level(c.b);
}

function fg(c: Rgb, mode: ColorMode): string {
  return mode === "truecolor"
    ? `\x1b[38;2;${c.r};${c.g};${c.b}m`
    : `\x1b[38;5;${rgbTo256(c)}m`;
}

const RESET = "\x1b[0m";

/** Box-drawing range (U+2500–U+257F) is the font's shadow layer. */
function isShadowChar(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return cp >= 0x2500 && cp <= 0x257f;
}

/**
 * Color one art line: face characters get the line's ramp color, shadow
 * characters the deep-brown shade. Spaces keep whatever SGR is active —
 * foreground color on a space is invisible, so no extra codes are spent.
 */
function colorizeLine(line: string, faceSgr: string, shadowSgr: string): string {
  let out = "";
  let active: string | null = null;
  for (const ch of line) {
    if (ch !== " ") {
      const want = isShadowChar(ch) ? shadowSgr : faceSgr;
      if (want !== active) {
        out += want;
        active = want;
      }
    }
    out += ch;
  }
  return active === null ? out : out + RESET;
}

/** Render the wordmark with the first available solid-block font. */
function renderArt(): string | null {
  for (const font of FONTS) {
    try {
      return figlet
        .textSync(WORDMARK, { font })
        .replace(/[ \t]+$/gm, "")
        .replace(/^\n+|\n+$/g, "");
    } catch {
      // Font missing from this figlet build — try the next one.
    }
  }
  return null;
}

/**
 * Render the splash to a string. Pure given explicit options, so tests can
 * cover every terminal shape and color depth without a real TTY.
 */
export function renderSplash(options: SplashOptions = {}): string {
  const columns = options.columns ?? process.stdout.columns ?? 80;
  const isTTY = options.isTTY ?? process.stdout.isTTY === true;
  const noColor = options.noColor ?? envNoColor();
  const mode: ColorMode = noColor ? "none" : (options.colorMode ?? envColorMode());

  // ◆ (U+25C6) over ⚔: crossed-swords fits the brand but lacks glyph
  // coverage in common monospace fonts — xterm.js renders it as ×.
  const plainBanner = `◆  ${WORDMARK} — ${TAGLINE}`;
  if (!isTTY || columns < MIN_ART_COLUMNS) return plainBanner;

  const art = renderArt();
  if (art === null) return plainBanner;
  const lines = art.split("\n");

  // Defense in depth: if the art is still wider than the terminal, wrap-proof
  // it by falling back to the single-line banner.
  const artWidth = Math.max(...lines.map((line) => [...line].length));
  if (artWidth > columns) return plainBanner;

  // Spread the ramp across the lines that carry block faces — in ANSI Shadow
  // the bottom line is pure shadow characters, so ramping over all lines
  // would leave the umber end of the ramp invisible.
  const lastFaceLine = lines.reduce(
    (last, line, i) => ([...line].some((ch) => ch !== " " && !isShadowChar(ch)) ? i : last),
    0,
  );
  const wordmark =
    mode === "none"
      ? art
      : lines
          .map((line, i) => {
            const t = lastFaceLine === 0 ? 0 : Math.min(i, lastFaceLine) / lastFaceLine;
            return colorizeLine(
              line,
              fg(rampAt(t), mode),
              fg(hexToRgb(SHADOW), mode),
            );
          })
          .join("\n");

  return `${wordmark}\n\n  ◆  ${TAGLINE}`;
}

/** Print the splash (plus a trailing blank line) to stdout. */
export function splash(options: SplashOptions = {}): void {
  console.log(renderSplash(options));
  console.log();
}
