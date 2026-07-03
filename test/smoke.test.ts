import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmod, mkdtemp, readdir, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * End-to-end smoke test for the whole v0 flow: fresh temp dir → conan-cli
 * inside a real pty (fixtures/pty-host.py allocates one, so the menu
 * actually renders) → menu keystrokes → handoff spawns the stub agent. The
 * stub records its cwd/argv/fd-ttyness, which proves stdio inheritance and
 * the US-009 prompt contract without needing a real claude install.
 *
 * Requires python3 on PATH (the pty host) — a given on any dev machine here.
 */

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const tsxBin = join(repoRoot, "node_modules", ".bin", "tsx");
const entry = join(repoRoot, "src", "index.ts");
const stubAgent = fileURLToPath(new URL("./fixtures/stub-agent.sh", import.meta.url));
const ptyHost = fileURLToPath(new URL("./fixtures/pty-host.py", import.meta.url));

interface PtyStep {
  /** Substring of the pty output to wait for before sending. */
  waitFor?: string;
  /** Alternative trigger: send this many ms after the previous step's send. */
  delayMs?: number;
  /** Raw keystrokes to write once the trigger fires. */
  send: string;
}

interface PtyRun {
  exitCode: number | null;
  output: string;
}

/** Run conan-cli in a pty in `cwd`, answering each on-screen marker with keystrokes. */
function runInPty(cwd: string, env: Record<string, string>, steps: PtyStep[]): Promise<PtyRun> {
  return new Promise((resolve, reject) => {
    const child = spawn("python3", [ptyHost, tsxBin, entry], {
      cwd,
      env: { ...process.env, ...env },
    });
    let output = "";
    let step = 0;
    let waitingOnTimer = false;
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`pty run timed out at step ${step}; output so far:\n${output}`));
    }, 30_000);
    const advance = (): void => {
      while (!waitingOnTimer && step < steps.length) {
        const current = steps[step]!;
        if (current.delayMs !== undefined) {
          waitingOnTimer = true;
          step += 1;
          setTimeout(() => {
            if (!child.stdin.destroyed) child.stdin.write(current.send);
            waitingOnTimer = false;
            advance();
          }, current.delayMs);
          return;
        }
        if (current.waitFor === undefined || !output.includes(current.waitFor)) return;
        child.stdin.write(current.send);
        step += 1;
      }
    };
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString();
      advance();
    });
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code, output });
    });
  });
}

/** Parse the stub agent's key=value report. */
function parseReport(text: string): Record<string, string> {
  const report: Record<string, string> = {};
  for (const line of text.trim().split("\n")) {
    const eq = line.indexOf("=");
    if (eq > 0) report[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return report;
}

interface SmokeRun {
  run: PtyRun;
  report: Record<string, string>;
  projectDir: string;
  /** Contents of the scratch skills dir after the run (never the real ~/.claude). */
  installedSkills: string[];
}

async function smokeRun(steps: PtyStep[], extraEnv: Record<string, string> = {}): Promise<SmokeRun> {
  await chmod(stubAgent, 0o755); // git may not preserve the exec bit
  const projectDir = await realpath(await mkdtemp(join(tmpdir(), "conan-smoke-")));
  const scratch = await mkdtemp(join(tmpdir(), "conan-smoke-report-"));
  const resultFile = join(scratch, "stub-report.txt");
  const skillsDir = join(scratch, "skills");
  try {
    const run = await runInPty(
      projectDir,
      {
        CONAN_CLI_CLAUDE: stubAgent,
        CONAN_SMOKE_RESULT: resultFile,
        CONAN_CLI_SKILLS_DIR: skillsDir,
        ...extraEnv,
      },
      steps,
    );
    const raw = await readFile(resultFile, "utf8").catch(() => {
      throw new Error(
        `stub agent never wrote its report (exit ${run.exitCode}); pty output:\n${run.output}`,
      );
    });
    const installedSkills = await readdir(skillsDir).catch(() => [] as string[]);
    return { run, report: parseReport(raw), projectDir, installedSkills };
  } finally {
    await rm(projectDir, { recursive: true, force: true });
    await rm(scratch, { recursive: true, force: true });
  }
}

test("smoke: fresh dir → menu → Karpathy → stub spawned with inherited stdio and the method prompt", async () => {
  const { run, report, projectDir, installedSkills } = await smokeRun([
    { waitFor: "How do you want to start?", send: "\r" }, // Methods (first entry)
    // Registry sorts by name: conan first, Karpathy second.
    { waitFor: "Pick a method", send: "\x1b[B\r" },
  ]);

  assert.equal(run.exitCode, 0, `expected clean exit, output:\n${run.output}`);
  // The boot manifest replaced the old detection line (methods/skills/project rows).
  assert.match(run.output, /new project — speccing from scratch/);
  assert.match(run.output, /Karpathy/);
  // ANSI dim codes may sit between skill name and version in the skills row.
  assert.match(run.output, /karpathy-spec .*v\d+\.\d+\.\d+/);
  // Inherited stdio, outbound: the stub's stdout reached the outer pty.
  assert.match(run.output, /STUB_AGENT_SPAWNED/);
  // Inherited stdio, inbound: the stub's own fds are the pty, not pipes.
  assert.equal(report["stdin_tty"], "yes");
  assert.equal(report["stdout_tty"], "yes");
  // Spawned in the fresh project dir, not the repo.
  assert.equal(report["cwd"], projectDir);
  // Exactly one arg: the US-009 initial prompt naming the skill + inline JSON context.
  assert.equal(report["argc"], "1");
  const prompt = report["arg1"] ?? "";
  assert.match(prompt, /karpathy-spec skill/);
  assert.match(prompt, /"projectState":"new"/);
  assert.match(prompt, /"sourceFileCount":0/);
  assert.ok(prompt.includes(`"cwd":${JSON.stringify(projectDir)}`), `context cwd missing in: ${prompt}`);
  // Dispatch installed the method's skill (US-013) before spawning the agent.
  assert.deepEqual(installedSkills, ["karpathy-spec"]);
  assert.match(run.output, /Installed the karpathy-spec skill/);
});

test("smoke: fresh dir → menu → conan → stub spawned with the conan-scaffold prompt", async () => {
  const { run, report, projectDir, installedSkills } = await smokeRun([
    { waitFor: "How do you want to start?", send: "\r" }, // Methods (first entry)
    { waitFor: "Pick a method", send: "\r" }, // conan (first entry, sorted by name)
  ]);

  assert.equal(run.exitCode, 0, `expected clean exit, output:\n${run.output}`);
  assert.match(run.output, /STUB_AGENT_SPAWNED/);
  assert.equal(report["argc"], "1");
  const prompt = report["arg1"] ?? "";
  assert.match(prompt, /conan-scaffold skill/);
  assert.match(prompt, /"projectState":"new"/);
  assert.ok(prompt.includes(`"cwd":${JSON.stringify(projectDir)}`), `context cwd missing in: ${prompt}`);
  // Dispatch installed the conan method's skill before spawning the agent.
  assert.deepEqual(installedSkills, ["conan-scaffold"]);
  assert.match(run.output, /Installed the conan-scaffold skill/);
});

test("smoke: escape hatch → stub spawned as plain claude (no arguments)", async () => {
  const { run, report, installedSkills } = await smokeRun([
    // Down twice to "Start Claude instead", then confirm.
    { waitFor: "How do you want to start?", send: "\x1b[B\x1b[B\r" },
  ]);

  assert.equal(run.exitCode, 0, `expected clean exit, output:\n${run.output}`);
  assert.match(run.output, /STUB_AGENT_SPAWNED/);
  assert.equal(report["argc"], "0");
  assert.equal(report["stdin_tty"], "yes");
  // "Start Claude instead" installs nothing (US-013).
  assert.deepEqual(installedSkills, []);
});

test("smoke: menu cancel + rapid second Ctrl-C still lands in claude (US-014 drain)", async () => {
  // The stub lingers 600ms so a Ctrl-C that leaked past the drain would hit
  // it (SIGINT to the foreground process group) and show up as interrupted=yes.
  const { run, report, installedSkills } = await smokeRun(
    [
      { waitFor: "How do you want to start?", send: "\x03" }, // cancel the menu
      { delayMs: 120, send: "\x03" }, // rapid second Ctrl-C, inside the 400ms drain window
    ],
    { CONAN_SMOKE_LINGER: "0.6" },
  );

  assert.equal(run.exitCode, 0, `expected clean exit, output:\n${run.output}`);
  assert.match(run.output, /STUB_AGENT_SPAWNED/);
  // The second Ctrl-C was drained: the stub never saw an interrupt.
  assert.equal(report["interrupted"], "no");
  // Cancel resolves to plain claude — no method prompt, nothing installed.
  assert.equal(report["argc"], "0");
  assert.equal(report["stdin_tty"], "yes");
  assert.deepEqual(installedSkills, []);
});
