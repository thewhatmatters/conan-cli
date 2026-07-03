import assert from "node:assert/strict";
import { test } from "node:test";

import { renderSplash } from "../src/splash.js";

const ANSI = /\x1b\[/;

/** Truecolor face colors the ramp must hit (from the US-015 ramp spec). */
const CREAM = "\x1b[38;2;247;231;195m"; // #F7E7C3 — top line
const UMBER = "\x1b[38;2;124;63;0m"; // #7C3F00 — bottom line
const DEEP_BROWN = "\x1b[38;2;74;44;11m"; // #4A2C0B — shadow layer

function artLines(out: string): string[] {
  // Everything before the blank line that separates wordmark from tagline.
  return out.split("\n\n")[0]!.split("\n");
}

test("wide TTY renders multi-line solid-block art with the tagline", () => {
  const out = renderSplash({ columns: 80, isTTY: true, noColor: true });
  const lines = out.split("\n");
  assert.ok(lines.length > 3, "expected multi-line ASCII art");
  assert.ok(out.includes("spec-first project setup"));
  assert.ok(out.includes("█"), "expected solid block faces (ANSI Shadow font)");
  assert.ok(/[╔╗╚╝║═]/.test(out), "expected built-in shadow characters");
  for (const line of lines) {
    assert.ok(line.length <= 80, `line exceeds 80 columns: ${line.length}`);
  }
});

test("narrow terminal falls back to a single-line banner", () => {
  const out = renderSplash({ columns: 50, isTTY: true, noColor: true });
  assert.equal(out.split("\n").length, 1);
  assert.ok(out.includes("CONAN"));
  assert.ok(out.includes("spec-first project setup"));
  assert.ok(out.length <= 50, `banner wider than 50 columns: ${out.length}`);
});

test("non-TTY stdout falls back to a single-line banner", () => {
  const out = renderSplash({ columns: 120, isTTY: false, noColor: true });
  assert.equal(out.split("\n").length, 1);
  assert.ok(out.includes("CONAN"));
});

test("noColor output contains no ANSI escape codes", () => {
  const out = renderSplash({ columns: 80, isTTY: true, noColor: true });
  assert.ok(!ANSI.test(out), "found ANSI codes despite noColor");
});

test("truecolor: vertical ramp is light at top, umber at bottom, one face color per line", () => {
  const out = renderSplash({
    columns: 80,
    isTTY: true,
    noColor: false,
    colorMode: "truecolor",
  });
  const lines = artLines(out);
  assert.ok(lines[0]!.includes(CREAM), "top line should start the ramp at cream");
  // ANSI Shadow's bottom line is pure shadow characters; the ramp must reach
  // umber on the last line that carries block faces.
  const faceLines = lines.filter((line) => line.includes("█"));
  assert.ok(
    faceLines[faceLines.length - 1]!.includes(UMBER),
    "last face-bearing line should end the ramp at umber",
  );
  for (const line of lines) {
    const faces = new Set(
      [...line.matchAll(/\x1b\[38;2;(\d+;\d+;\d+)m/g)]
        .map((m) => m[1]!)
        .filter((rgb) => rgb !== "74;44;11"),
    );
    assert.ok(faces.size <= 1, `expected one face color per line, got ${faces.size}`);
  }
});

test("truecolor: shadow characters get the deep-brown shade, faces do not", () => {
  const out = renderSplash({
    columns: 80,
    isTTY: true,
    noColor: false,
    colorMode: "truecolor",
  });
  assert.ok(out.includes(DEEP_BROWN), "expected the deep-brown shadow SGR");
  // Every shadow SGR must be immediately followed by a box-drawing character,
  // and cream (a face color) must never paint one.
  for (const m of out.matchAll(/\x1b\[38;2;74;44;11m(.)/g)) {
    const cp = m[1]!.codePointAt(0)!;
    assert.ok(
      cp >= 0x2500 && cp <= 0x257f,
      `deep brown painted a non-shadow char: ${m[1]}`,
    );
  }
  for (const m of out.matchAll(/\x1b\[38;2;247;231;195m(.)/g)) {
    assert.equal(m[1], "█", `cream painted a non-face char: ${m[1]}`);
  }
});

test("256-color mode approximates: 38;5 codes only, no truecolor", () => {
  const out = renderSplash({
    columns: 80,
    isTTY: true,
    noColor: false,
    colorMode: "256",
  });
  assert.ok(/\x1b\[38;5;\d+m/.test(out), "expected 256-color SGR codes");
  assert.ok(!out.includes("[38;2;"), "truecolor codes leaked into 256 mode");
});

test("COLORTERM decides truecolor vs 256 when colorMode is not forced", () => {
  const saved = { ...process.env };
  try {
    delete process.env.NO_COLOR;
    process.env.COLORTERM = "truecolor";
    assert.ok(
      renderSplash({ columns: 80, isTTY: true }).includes("[38;2;"),
      "COLORTERM=truecolor should yield truecolor SGR",
    );
    process.env.COLORTERM = "";
    const out = renderSplash({ columns: 80, isTTY: true });
    assert.ok(out.includes("[38;5;"), "no COLORTERM should yield 256-color SGR");
    assert.ok(!out.includes("[38;2;"), "truecolor without COLORTERM support");
  } finally {
    process.env.NO_COLOR = saved.NO_COLOR;
    if (saved.NO_COLOR === undefined) delete process.env.NO_COLOR;
    process.env.COLORTERM = saved.COLORTERM;
    if (saved.COLORTERM === undefined) delete process.env.COLORTERM;
  }
});

test("diamond tagline is unchanged", () => {
  const out = renderSplash({ columns: 80, isTTY: true, noColor: true });
  assert.ok(out.endsWith("\n\n  ◆  spec-first project setup"));
});
