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
  waitFor: string;
  /** Raw keystrokes to write once the marker appears. */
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
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`pty run timed out at step ${step}; output so far:\n${output}`));
    }, 30_000);
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString();
      while (step < steps.length && output.includes(steps[step]!.waitFor)) {
        child.stdin.write(steps[step]!.send);
        step += 1;
      }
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

async function smokeRun(steps: PtyStep[]): Promise<SmokeRun> {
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
    { waitFor: "Pick a method", send: "\r" }, // Karpathy (first entry)
  ]);

  assert.equal(run.exitCode, 0, `expected clean exit, output:\n${run.output}`);
  assert.match(run.output, /Detected: new project/);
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
