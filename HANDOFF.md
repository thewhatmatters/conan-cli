# Handoff — conan-cli: from recovered design to build-ready v0

_Updated 2026-07-03 · session refresh checkpoint_

## Goal

Stand up **conan-cli** — the spec-first setup CLI for Conan (branded menu →
Karpathy method interview → `PRD.md` → exec into a primed `claude` session) —
from recovered design context through research, PRD, and a decomposed v0
backlog, ready for the autonomous build loop.

## Current state

All planning artifacts are done and verified; **no product code exists yet**.

- `CLAUDE.md` — authored (craft-claude), carries the design condensation,
  locked decisions, doc pointers, and the wire-vault marker block.
- `docs/prd-conan-cli.md` (+ `.html`) — the v1 PRD (generate-prd), sections
  all populated, 8 open questions. Includes the "Existing-project behavior"
  subsection (added post-decompose): Karpathy existing-mode = spec-the-next-
  change (v0, covered by US-008), the Karpathy 3-layer audit scorecard as
  the existing-project front door with a remediation chain that absorbs the
  retrofit (v1), resume detection (v1), and two hard invariants
  (no-overwrite; never reorganize source files — permanent).
- `docs/research/research-karpathy-flow-and-cli-presentation.md` (+ `.html`)
  — 22-source cited research (deep-research): Karpathy method canon +
  CLI-presentation choices.
- `prd.json` — 12 dependency-ordered v0 stories (decompose-prd), validated
  (US-001 scaffold → … → US-012 e2e + xterm.js check). `passes: false` on all.
- `run-tasks.sh` — runner created from the decompose-prd template, chmod +x,
  **never run yet**.
- Vault wired: `<vault>/projects/conan-cli/overview.md` + index + log entry.
- Memory: `conan-cli-project.md` in the auto-memory dir tracks the project.

## Next steps

1. `git init` + initial commit — the repo isn't under git yet, and the
   runner's branch convention (`loop/conan-cli-v0`) assumes it.
2. Start the build loop (`./run-tasks.sh`, or work stories manually) —
   US-001 is the TypeScript ESM scaffold; its criteria include updating
   CLAUDE.md's Commands section.
3. US-009 (skill-invocation spike) is the de-risking story — if picking
   stories manually, don't defer it past US-008.

## Key decisions (and why)

- **Self-contained executable owning Stage 0, exec `claude` at handoff** —
  Conan's correlation/hooks see a normal claude process; Conan.app
  integration = pty swap; standalone later = packaging only. Menu logic
  never goes in Conan's gateway/UI.
- **Docs-only v1** — methods write context docs, never project files; keeps
  conan-cli light, per the design canon.
- **Data-driven method registry, stages as plain markdown prompts** — both
  the update path (Karpathy's framing evolves) and the agent-agnostic seam
  (future Gemini/Grok adapters; user wants Conan eventually agent-agnostic).
- **@clack/prompts + figlet/gradient-string; no Ink** — research verdict;
  Ink powers Claude Code itself but is overkill for a menu-shell handoff.
- **Anti-ceremony is a hard constraint** — Kiro/spec-kit failure modes
  (problem-size mismatch, review burden) are what the exit-able one-PRD
  design avoids; Karpathy himself is anti-waterfall.
- **v0 scope = prd.json** (Karpathy method only); conan method, resumability
  → v1; npm standalone, stages 4–6, Create-a-Method → later.

## Open questions / risks

- The PRD's 7 open questions (skill naming, resumability mechanics,
  context-passing at handoff, route-pick placement, Conan.app config
  surface, verbatim Karpathy thread, stage-3 verification UX).
- Top build risks: skill-invocation reliability at handoff (US-009 spike)
  and clack/figlet rendering in Conan's xterm.js (US-012).

## Files & commands in play

- Working dir: `~/Development/conan-cli` (session originally launched from
  `~/Development` — restart claude from conan-cli to load this repo's
  CLAUDE.md natively).
- Canon in sibling repo: `../conan/docs/conan-setup-design.md` (+ the seed
  distillation in `../conan/docs/sources/`).
- No build/test commands yet — US-001 creates them.
- Runner: `./run-tasks.sh` (expects `claude -p` via `$AGENT_CMD`).

## Git state

**Not a git repo yet** — deliberately left; `git init` is next step 1.
Untracked: everything (CLAUDE.md, docs/, prd.json, run-tasks.sh, HANDOFF.md).

## Don't redo

- Don't copy design docs from `../conan` into this repo — user declined;
  reference them by path (CLAUDE.md already does).
- Don't re-run the research or regenerate the PRD — both are current as of
  today; PRD edits should be incremental.
- Don't put method/menu logic in Conan's gateway/UI (decision above).
- The `research-local-claude-design-rival.*` files in `~/Development` are
  from an older session — not ours, leave them.
