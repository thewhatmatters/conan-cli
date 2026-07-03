/**
 * Shared ANSI color utilities for the branded Stage-0 surfaces (splash art,
 * manifest block). Truecolor when COLORTERM says so, xterm-256 approximation
 * otherwise, and "none" for NO_COLOR / non-TTY contexts.
 */

export type ColorMode = "truecolor" | "256" | "none";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function envNoColor(): boolean {
  const value = process.env.NO_COLOR;
  return value !== undefined && value !== "";
}

/** Truecolor only when COLORTERM says so; otherwise approximate in 256. */
export function envColorMode(): ColorMode {
  const colorterm = process.env.COLORTERM ?? "";
  return /truecolor|24bit/i.test(colorterm) ? "truecolor" : "256";
}

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

export function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/** Nearest xterm-256 color via the 6×6×6 cube. */
function rgbTo256(c: Rgb): number {
  const level = (v: number) =>
    v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.round((v - 35) / 40));
  return 16 + 36 * level(c.r) + 6 * level(c.g) + level(c.b);
}

export function fg(c: Rgb, mode: ColorMode): string {
  return mode === "truecolor"
    ? `\x1b[38;2;${c.r};${c.g};${c.b}m`
    : `\x1b[38;5;${rgbTo256(c)}m`;
}

export const DIM = "\x1b[2m";
export const RESET = "\x1b[0m";
