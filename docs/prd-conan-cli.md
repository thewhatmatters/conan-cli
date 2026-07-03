# conan-cli — spec-first project setup for Conan

> A beautiful, self-contained CLI that greets you with a branded menu, walks you through a chosen thinking Method (Karpathy first), and hands off to a Claude Code session primed with the docs it produced.
>
> *Generated 2026-07-03 by generate-prd from in-session discussion (design canon: `../conan/docs/conan-setup-design.md`; research: `docs/research/research-karpathy-flow-and-cli-presentation.md`).*

## Problem

Starting a project with a coding agent *well* is a skill most users don't
have: they one-shot prompt instead of engineering the spec, the verifier, and
the environment around the agent. Karpathy's framing names the gap — the
human's job is to "work with your agent to design a detailed spec" and own
oversight — but nothing operationalizes it at the moment it matters: the
empty directory.

Concretely, for Conan: opening Conan today drops the user at a raw `claude`
prompt. Nothing helps them start a project well, and nothing produces the
artifacts (`PRD.md`, `prd.json`, `progress.txt`) that Conan's Timeline and
`/api/tasks` endpoint were built to observe. The loop Conan was designed
around has no producer.

## Solution

`conan-cli`: a self-contained executable that owns "Stage 0" of project
setup — a branded splash and menu over a **data-driven Methods registry** —
then gets out of the way.

- A **Method** is a thinking/scaffolding framework implemented as a Claude
  Code skill; the CLI's native job is only splash + menu + detect + invoke.
  Adding a method is a registry entry, not a menu rewrite.
- **v1 method #1 — Karpathy** (`PRD.md` + `CLAUDE.md` out): goal-excavation
  interview → small, compartmentalized spec draft (self-contained house PRD
  template embedded in the stage prompt; uses `generate-prd` only when
  present) → explicit verification of key decisions → **Stage 4, environment
  scaffold (decided 2026-07-03):** a `CLAUDE.md` authored *from* the locked
  PRD — overview/stack/commands/rules distilled from its verified sections,
  referencing `PRD.md` as the build source of truth. Embedded house template
  (self-contained); leverages `craft-claude` only when present, never as a
  dependency; never overwrites an existing `CLAUDE.md`. Rationale: a
  CLAUDE.md is Layer-3 best practice, and one authored from a just-verified
  spec beats one from a cold interview. The exact stage prompts come from the
  validated distillation ("interview me to identify the goal of this
  project", "bias towards smaller and more compartmentalized specs", "make me
  verify key decisions explicitly").
- **Method #2 — conan** (`CLAUDE.md` + `DESIGN.md` on Web route out): route
  pick → one-pass interview → environment docs → hand off.
- **Docs-only:** methods write context docs, never project files/folders/
  deps. The handed-off Claude session builds the structure *from* the docs.
- **Escape hatch:** "Start Claude instead" exits to a normal `claude` in one
  keystroke.
- **Hand-off = exec:** the CLI ends by becoming a `claude` process in the
  target dir, so Conan's session correlation and hooks observe it as normal.
- **Free, end to end** — it's the activation hook feeding the build loop
  Conan Premium observes.

Anti-goal, from the research: no spec-driven-development ceremony. Kiro and
spec-kit's documented failure modes (problem-size mismatch, markdown review
burden, illusory control) are what the agile/exit-able design avoids. One
compact `PRD.md`, not a `.specify/` folder.

### Existing-project behavior

Detection (`new | existing`) changes what methods do, not how the shell
works — the registry's `detects` field and per-state stage prompts are the
seam (different markdown files, no flow-code changes):

- **Karpathy method, existing mode (v0):** the interview's subject shifts
  from *the project* to *the next unit of work* (feature/refactor/fix).
  Claude performs a bounded codebase read first, then interviews with
  informed questions. Output is still one compact `PRD.md`, scoped to the
  change — the method's "agile, compartmentalized" framing is at its most
  natural here.
- **Audit — the front door for existing projects (v1):** a scorecard
  structured as **Karpathy's three layers** — the product's signature move,
  not a generic linter:
  - *Layer 1 · Spec:* is there a `PRD.md`/spec? Are goals documented (the
    why, not just the what)?
  - *Layer 2 · Verifier:* tests present? typecheck/CI wired? any evaluation
    criteria an agent could use as a feedback loop?
  - *Layer 3 · Environment:* `CLAUDE.md` present and healthy, skills,
    knowledge/docs structure, guardrails (hooks; always/ask-first/never).

  Two tiers: **tier 1 is deterministic** (file existence, line counts, test
  dirs, CI config — runs natively in the CLI, milliseconds, no Claude) and
  **tier 2 is judgment** (CLAUDE.md quality via `craft-claude` audit mode,
  spec usefulness — runs in the handed-off Claude session). Tier 1 also
  feeds the menu's detection teaser: *"Detected: existing codebase · no
  CLAUDE.md · no tests"*.
- **Remediation — "organize the meta layer" (v1, absorbs the retrofit):**
  audit → gap report → *"want me to fix these?"* → each fix runs the
  matching method stage: missing `CLAUDE.md` → `craft-claude` author; no
  spec → Karpathy interview scoped to the next change; no verifier → an
  evaluation-criteria/verification plan; UI without `DESIGN.md` →
  `design-md`. Every fix is individually confirmed (Karpathy's own
  "ask-first" bucket, applied to ourselves), additive, and docs-only —
  the repo gets the Karpathy *shape* without its code being touched.
- **Resume detection (v1):** if the dir holds a `prd.json` with unfinished
  stories or a `HANDOFF.md`, the menu's top entry becomes "Resume: N/M
  stories remaining" → hands off into the build loop. The same mechanism
  serves half-finished methods and half-finished builds.

**Invariants (all methods, all versions):**

- Never overwrite an existing artifact. Existing `CLAUDE.md` → audit/update
  path; existing `PRD.md` → the new spec gets a distinct name or the method
  offers to extend it.
- **Never reorganize source files.** Organizing an existing project means
  giving it the missing *meta layer* (spec/verifier/environment docs) —
  moving or restructuring code is permanently out of scope, not merely
  deferred. A setup tool has no earned trust for that.

## UX flow

```
$ conan-cli                        (or: Conan.app pty launches it instead of bare `claude`)

  ⚔  C O N A N                    ← figlet wordmark + gradient-string ramp
     spec-first project setup

  Detected: empty directory        ← detect.ts (new vs existing codebase)

  How do you want to start?        ← @clack/prompts select
  › Methods                        → ┌ Karpathy   deep spec interview → PRD.md
    Create a Method (coming soon)    └ conan      environment scaffold → CLAUDE.md
    Start Claude instead

  [Karpathy chosen] → clack outro → exec claude, primed to run the
  karpathy method skill with the detection context. The interview itself
  happens INSIDE the claude session (the interviewer must be Claude):

    Stage 1 · Excavate the goal   — interview: goal-not-task, audience,
                                    definition of done, out-of-scope
    Stage 2 · Draft the spec      — small, compartmentalized → PRD.md
                                    (embedded PRD template)
    Stage 3 · Verify decisions    — Claude lists assumptions + key decisions;
                                    user confirms each explicitly

  Every stage is exit-able and resumable. v1 ends at a reviewed PRD.md.
```

Menu contract: auto-run is only acceptable because "Start Claude instead" is
one keystroke. Ctrl-C anywhere (clack `isCancel`) falls through to plain
`claude`. Non-TTY / CI invocation skips straight to `claude` (clack degrades
via `isTTY` detection).

In an **existing** project the menu adapts to the detection result — the
"Detected:" line carries the tier-1 audit teaser (*"existing codebase · no
CLAUDE.md · no tests"*), and the entries become "Audit my setup (Karpathy
3-layer scorecard)" (v1), "Spec the next change (Karpathy)", and — when
unfinished artifacts are detected — "Resume: N/M stories remaining" (v1) at
the top. Labels and registry entries change; the shell machinery does not.
The audit is a registry method like any other — the moment it needs special
flow-code in the shell, the data-driven design is broken.

## Technical architecture

- **Stack:** TypeScript, ESM, Node ≥ 20 *(matches sibling repos; confirmed
  by research recommendation — @clack/prompts is TS/ESM-native)*.
- **UI:** `@clack/prompts` (~2KB: intro/select/group/outro/isCancel) +
  `figlet` + `gradient-string` for the splash. No Ink (Claude Code itself
  uses it, but it's overkill for a menu-shell that hands off), no Enquirer.
- **Hand-off:** `spawn('claude', args, { stdio: 'inherit' })` then exit with
  the child's code — piped stdio silently breaks interactive CLIs (verified
  gotcha). No node-pty dependency in conan-cli; inside Conan.app the
  existing pty layer hosts us.
- **Conan.app integration:** Conan's pty launches `conan-cli` instead of
  bare `claude` (today `../conan/src/terminal/index.ts` auto-launches
  `claude` when `mode=claude`). Because conan-cli ends as a `claude`
  process, correlation/hooks/Timeline work unchanged. Menu logic never
  lives in Conan's gateway/UI — that would make standalone a rewrite.
- **Skill distribution (decided 2026-07-03): stages are self-contained.**
  conan-cli ships to Conan customers whose machines do NOT have the
  developer's personal skill library (`generate-prd`, `craft-claude`,
  `design-md`). Therefore stage prompts embed everything they need (e.g.
  the house PRD template lives inside `2-spec.md`) and treat external
  skills as optional enhancements detected at runtime, never requirements.
  The only skill a method may require is one conan-cli itself ships and
  installs (e.g. `karpathy-spec`); the install/visibility mechanism is
  settled by the US-009 spike.
- **Agent-agnostic seam:** method stage payloads are plain markdown prompt
  templates (a skill is packaged prompts), so a future Gemini/Grok adapter
  can deliver the same interview without rewriting methods.

```
conan-cli/
  src/
    index.ts        # entry — splash → detect → menu → dispatch
    splash.ts       # figlet + gradient banner (width-aware)
    menu.ts         # clack menu shell over the registry
    detect.ts       # empty/new dir vs existing codebase (source-file scan)
    registry.ts     # loads + validates methods/*/method.json
    handoff.ts      # spawn claude stdio:'inherit'; skill invocation injection
  methods/
    karpathy/
      method.json   # registry entry
      stages/       # 1-goal.md, 2-spec.md, 3-verify.md — plain md prompts
    conan/          # (phase 2) route pick + environment docs
  skills/
    karpathy-spec/  # the Claude Code skill packaging methods/karpathy
  docs/
    prd-conan-cli.md, research/
```

## Data model

Method registry entry (`methods/<id>/method.json`):

```json
{
  "id": "karpathy",
  "name": "Karpathy",
  "description": "Deep spec interview → PRD.md (faithful 3-layer method, Layer 1)",
  "skill": "karpathy-spec",
  "detects": ["new", "existing"],
  "outputs": ["PRD.md"],
  "stages": [
    { "id": "goal",   "title": "Excavate the goal",  "prompt": "stages/1-goal.md",   "exitable": true },
    { "id": "spec",   "title": "Draft the spec",     "prompt": "stages/2-spec.md",   "exitable": true, "composes": "generate-prd" },
    { "id": "verify", "title": "Verify decisions",   "prompt": "stages/3-verify.md", "exitable": true }
  ]
}
```

`composes` is an **optional enhancement hint, never a dependency**: it names
a skill the stage uses *when present on the user's machine*, but every stage
prompt must be fully self-contained and work without it (see the skill
distribution decision in Technical architecture).

Detection context passed to the method at hand-off:

```json
{ "projectState": "new" | "existing", "cwd": "/abs/path", "sourceFileCount": 0 }
```

Output contract: the Karpathy method's `PRD.md` uses the house PRD layout
(problem / solution / ux_flow / technical_architecture / data_model /
roadmap / risks / open_questions) so `decompose-prd` can turn it into
`prd.json` one-iteration stories — the artifact Conan's Timeline BUILD rows
consume.

## Pricing

Free, end to end (decided in the design canon). Setup is the top-of-funnel
activation hook: it produces the build-loop artifacts whose *observation* is
Conan Premium's insight layer. Gating setup would cut the funnel.

## Roadmap

- **v0 (MVP — this build loop):** splash + menu + detection + registry +
  hand-off; **Karpathy method** end to end (skill + 3 stage prompts →
  reviewed `PRD.md`); "Start Claude instead"; "Create a Method" listed but
  inert; Conan.app launch integration (pty swap).
- **v1:** **conan method** — new mode: route pick Web/API/CLI/Other →
  `CLAUDE.md` via `craft-claude`, `DESIGN.md` via `design-md` on Web.
  **Audit method** (Karpathy 3-layer scorecard: native tier-1 checks +
  tier-2 judgment in-session) with the **remediation chain** as the
  existing-project front door (absorbs the environment retrofit). The
  tier-1 detection teaser in the menu. **Resume detection** (unfinished
  `prd.json` stories / `HANDOFF.md` / half-finished method artifacts →
  "Resume" entry).
- **Later:** standalone distribution (npm bin — packaging-only by design);
  audit deep-scoring/weighting; populate-from-code depth
  tuning; Karpathy stages 4–6 (verifier, environment, decompose→build
  chain); functional "Create a Method" (via `generate-skill`); more routes
  (full-stack, library, content/VOICE.md); method chaining (Karpathy PRD →
  conan scaffold); agent adapters (Gemini first) once Conan grows an
  AgentAdapter seam.

## Risks

- **Ceremony creep** — the documented failure mode of the whole SDD
  category. Mitigation: one compact PRD, stages exit-able, "agile not
  waterfall" enforced in stage prompts.
- **LLM interviewers under-probe** (LLMREI finding): generic follow-up
  questions produce shallow specs. Mitigation: stage prompts explicitly
  force depth and assumption-surfacing; Stage 3 exists precisely to catch
  drift.
- **Skill-invocation reliability at hand-off:** injecting "run the
  karpathy-spec skill with this context" as the initial prompt must trigger
  the skill dependably across Claude Code versions. Needs early spike;
  fallback is a `/karpathy-spec` slash-command injection via Conan's
  existing keystroke path when embedded.
- **Rendering inside Conan's xterm.js:** clack unicode symbols + figlet
  output must be verified in the bundled terminal and at narrow widths
  (verify with `automate-browser` once the splash exists).
- **Method drift:** Karpathy's framing evolves (vibe coding 2025 → agentic
  engineering 2026). The data-driven registry + prompt-file structure exists
  so updates are edits to markdown, not flow-code rewrites.
- **stdio gotcha:** anything but `stdio: 'inherit'` (or a real pty) silently
  breaks the `claude` child. Guard with a smoke test.
- **Scope creep toward file scaffolding:** v1 is docs-only by decision;
  real scaffolding is a fast-follow question, not a v1 slip.
- **Clobbering existing artifacts in existing projects:** an existing
  `CLAUDE.md`/`PRD.md`/`prd.json` is state, not empty space. The
  no-overwrite and never-reorganize-source invariants (Solution
  §Existing-project behavior) must be enforced in every method's stage
  prompts and any future file-writing code path.
- **Audit becoming special-cased:** the audit must stay a registry method
  (native tier-1 checks exposed as data the shell renders, tier-2 in the
  handed-off session). Special flow-code for it in the shell breaks the
  data-driven design and makes every future method a negotiation.
- **Unbounded codebase reads in existing mode:** "populate from code" must
  be bounded (depth/size caps) or large repos burn the interview's context
  before it starts. Depth tuning is a Later roadmap item; v0 uses a
  conservative bounded read.

## Open questions

- Skill naming: `karpathy-spec` and `conan-scaffold` are placeholders from
  the design doc — lock names before the skills land.
- Resumability mechanics (v1): the menu-level shape is decided (a "Resume"
  entry driven by detected artifacts — unfinished `prd.json` stories,
  `HANDOFF.md`, partial method output); still open is how partial *method*
  state is persisted (incremental artifact writes vs a `.conan-setup.json`
  state file).
- Bounded-read budget for existing-mode detection/interview (how much code
  Claude reads before interviewing) — conservative default in v0, tune in
  Later.
- Audit scorecard presentation (per-layer pass/fail list vs a numeric
  score like "4/10 through Karpathy's three layers") and how tier-1
  results are encoded as registry data for the shell to render — design in
  v1.
- Stage-3 verification UX inside the claude session: one confirm per
  decision vs a single grouped review screen.
- How detection context is passed at hand-off: initial-prompt text vs a
  temp context file the skill reads — spike alongside skill-invocation
  reliability.
- Whether the conan method's route pick happens in the native clack menu
  (nested submenu) or inside the skill — design doc places it in the
  method; a native submenu may feel snappier. Decide in v1.
- Verbatim text of Karpathy's March 2026 X thread for the skill's
  references (coverage quotes fragments; consider an `ingest-source` pass).
- ~~Exact Conan.app config surface for the pty swap~~ **Decided 2026-07-03
  (US-011):** `CONAN_TERMINAL_CMD` — what the claude-mode pty launches,
  defaulting to `CONAN_CLAUDE_BIN` (bare claude). Kept separate from
  `CONAN_CLAUDE_BIN` because the `/usage` throwaway probe needs the bare
  claude TUI; sharing one var demonstrably broke the probe. A user-facing
  settings toggle can wrap the env var later.
