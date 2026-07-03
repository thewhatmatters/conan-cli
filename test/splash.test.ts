import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { promisify } from "node:util";

import { renderSplash } from "../src/splash.js";

const execFileAsync = promisify(execFile);

const ANSI = /\u001b\[/;

test("wide TTY renders multi-line figlet art with the tagline", () => {
  const out = renderSplash({ columns: 80, isTTY: true, noColor: true });
  const lines = out.split("\n");
  assert.ok(lines.length > 3, "expected multi-line ASCII art");
  assert.ok(out.includes("spec-first project setup"));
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

// chalk (inside gradient-string) decides color support at import time from
// the real stream, so the colored path needs a subprocess with FORCE_COLOR.
test("colored output applies a gradient (ANSI codes present)", async () => {
  const script =
    'const { renderSplash } = await import("./src/splash.js");' +
    "process.stdout.write(renderSplash({ columns: 80, isTTY: true, noColor: false }));";
  const env = { ...process.env, FORCE_COLOR: "3" };
  delete env.NO_COLOR;
  const { stdout } = await execFileAsync(
    process.execPath,
    ["--import", "tsx", "--input-type=module", "-e", script],
    { env },
  );
  assert.ok(ANSI.test(stdout), "expected ANSI codes in colored mode");
});
