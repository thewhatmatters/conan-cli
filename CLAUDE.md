# conan-cli — CLAUDE.md

## Project overview

`conan-cli` is the standalone CLI companion to **Conan** (the Tauri desktop
app at `../conan` that wraps and observes Claude Code). It implements the
**Conan Setup** design: a guided, spec-first project onboarding — Conan's
`create-next-app` moment, but the payload is *thinking*, not a framework
picker. On launch it renders a branded splash + menu ("How do you want to
start?"), walks the user through a chosen **Method** (a thinking/scaffolding
framework), and hands off to a `claude` session primed with the resulting
docs (`PRD.md`, `CLAUDE.md`, `DESIGN.md`).

**Design canon:** `../conan/docs/conan-setup-design.md` (decided 2026-06-16,
status: v1 fully specced, not yet built). Grounded in Andrej Karpathy's
3-layer method (spec → verifier → environment); source article at
`../conan/docs/sources/stop-prompting-claude-use-karpathy-s-method-instead.md`.
Read the full design doc before implementing anything nontrivial; the summary
below is the operating condensation, not a replacement.

**Project docs:** `docs/prd-conan-cli.md` (the v1 PRD — the build source of
truth, decomposable via `decompose-prd`) and
`docs/research/research-karpathy-flow-and-cli-presentation.md` (cited
research behind the method + library choices).

## Core model (from the design doc)

- Setup is a **branded menu shell over a data-driven Methods registry** — not
  a hard-coded linear flow.
- A **Method is a reusable Claude Code skill**. A registry entry is
  `{ name, description, skill, detects? }`. The CLI's native job is tiny:
  splash + menu + detect + invoke. Everything past Stage 0 is Claude-driven,
  inside the skill — the "interview me" magic needs a real interviewer.
- **Stage 0 (native):** render splash + menu; detect project context
  (empty/new dir vs existing codebase with source files) and pass it to the
  Method so it can adapt ("spec from scratch" vs "populate from code"); on
  selection, invoke the chosen Method's skill in the live pty.
- Menu entries: **Methods** (submenu), **Create a Method** (listed but INERT
  in v1 — "coming soon"), **Start Claude instead** (one-keystroke escape
  hatch straight to a normal `claude` prompt — this is what makes auto-run
  acceptable).
- **Free tier, end to end.** It's the activation hook for Conan's funnel;
  never gate it.

## The two v1 Methods

| Method | Interview | Output | Answers |
|---|---|---|---|
| **Karpathy** | Deep, multi-round | `PRD.md` + `CLAUDE.md` from the locked spec | *what & why* + a primed workspace |
| **conan** | Light, one-pass | `CLAUDE.md` (+ `DESIGN.md` on Web route) | *the environment* (without the deep spec) |

- **Karpathy** (stages 1–4): excavate the goal by interviewing the user →
  draft a small, compartmentalized spec (embedded template; `generate-prd`
  optional-only) → surface assumptions and have the user confirm each
  explicitly → **author `CLAUDE.md` from the locked PRD** (decided
  2026-07-03; embedded template, `craft-claude` optional-only, never
  overwrites an existing CLAUDE.md). v1 ends at a reviewed `PRD.md` + its
  `CLAUDE.md`. Stages are exit-able/resumable.
- **conan** (the house environment scaffolder): route pick → one-screen
  interview → scaffold docs → hand off by launching a fresh `claude` session
  in the dir (hand-off is ~free: Claude Code auto-loads `CLAUDE.md`).
  Routes: **Web app** (CLAUDE.md + DESIGN.md), **API/backend**, **CLI tool**,
  **Other/blank**. Web is the only route that fires `DESIGN.md`.

## Hard v1 boundaries (do not creep)

- **Docs-only.** Methods write context docs (`PRD.md`/`CLAUDE.md`/
  `DESIGN.md`), NEVER real project files, folders, or dependencies. The
  handed-off Claude session builds the structure *from* the docs. Real file
  scaffolding is a possible fast-follow, not v1.
- **Out of v1:** Karpathy stages 4–6 (verifier, environment, decompose→build),
  functional "Create a Method", extra conan routes (full-stack, library,
  content/writing), method chaining.
- **Compose with existing skills, never reimplement them:** `generate-prd`,
  `decompose-prd`, `craft-claude`, `design-md`, `generate-skill`.

## Relationship to the Conan app

- Conan (`../conan`) is the observer: its Timeline renders BUILD rows from
  `prd.json`/`progress.txt` via `GET /api/tasks`, but nothing today
  *produces* that artifact. This project closes the loop:
  `setup → PRD.md/prd.json/CLAUDE.md → build loop → Conan HUD observes it`.
- **Integration (decided 2026-07-03):** conan-cli is a self-contained
  executable that owns all of Stage 0 (splash, menu, detect, invoke method
  skill) and ends by exec'ing `claude` in the target dir — so Conan's
  session correlation and hook observation see a normal `claude` process.
  Conan.app integrates by launching conan-cli in its pty instead of bare
  `claude` (today `src/terminal/index.ts` in `../conan` auto-launches
  `claude` when `mode=claude`). Never implement the menu inside Conan's
  gateway/UI — that would make standalone distribution a rewrite instead of
  a repackage.

## Not yet decided (update this section as decisions land)

- **Language/stack** — not locked. Sibling repos are TypeScript ESM on Node
  (the natural default), but nothing is committed.
- **Skill names (partially decided 2026-07-03):** the Karpathy method skill
  is `karpathy-spec` (shipped in `skills/karpathy-spec/`, orchestrating the
  canonical stage prompts in `methods/karpathy/stages/`). The conan method
  skill name (e.g. `conan-scaffold`) is still TBD.
- **Skill invocation + detection-context passing (decided 2026-07-03):**
  the handoff execs `claude` with an initial prompt that names the skill and
  carries the detection context inline as one-line JSON — no temp context
  file. 5/5 spike trials triggered the skill; evidence + the pty
  keystroke-injection fallback in `docs/decisions/handoff-invocation.md`.
- **Splash/menu rendering** — leaning pty-rendered TUI for the "command"
  feel; not locked.
- **Resumability mechanics** — detecting/resuming a half-finished method
  (write artifacts incrementally; detect partial state).
- **"Populate from code" depth** — how much an existing-codebase run reads
  before interviewing.
- **Distribution (partially decided 2026-07-03):** v1 ships invoked by
  Conan.app; standalone distribution (npm bin / published binary) is a
  deliberate later step — deferring publishing, update story, install docs,
  and non-xterm.js terminal polish. The self-contained-executable
  architecture above keeps that step packaging-only.

## Commands

TypeScript ESM on Node >= 20 (`npm install` first). Every change must pass
`npm run typecheck` (and `npm test`, once tests exist) before commit.

```sh
npm run dev        # run the CLI from source (tsx src/index.ts)
npm run build      # compile to dist/ (tsc)
npm run typecheck  # tsc --noEmit
npm test           # node --test via tsx (test/*.test.ts)
```

## Gotchas

- **The design doc is in the sibling repo**, not here. If the design evolves
  during implementation, update `../conan/docs/conan-setup-design.md` (it is
  the canon) and keep this file's condensation in sync.
- **Trigger is auto-run on launch.** Any UX decision must preserve the
  one-keystroke "Start Claude instead" exit — that's the contract that keeps
  auto-run from being annoying.

<!-- wire-vault:start -->
## Knowledge vault — project layer

This project's durable knowledge (overview, decisions, gotchas) lives in the
cross-project vault at
`~/Library/CloudStorage/Dropbox/Documents/Obsidian/projects/conan-cli/`.

- **Read first:** before re-deriving an architecture decision or re-debugging
  a non-obvious issue, check `projects/conan-cli/index.md` there.
- **Write path:** durable insights go through `/curate-knowledge` (gated) —
  never write vault articles directly.
<!-- wire-vault:end -->
