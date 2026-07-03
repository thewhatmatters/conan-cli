# Handoff — conan-cli: boot manifest + conan method (US-017) shipped

_Updated 2026-07-03 (night) · session-end checkpoint_

## Goal

conan-cli — the spec-first setup CLI for Conan. v0 was already complete
(16/16 field-proven). This session added the **boot manifest** (Hermes-style
info block under the splash) and shipped the **conan method**
(`conan-scaffold`) — the second of the two v1 methods — after locking its
redesign with Randy.

## Current state

- **17/17 prd.json stories pass.** 56 tests, typecheck clean, `dist/`
  rebuilt. All work committed on `loop/conan-cli-v0` (see Git state).
- **Boot manifest** (`src/manifest.ts` + shared `src/color.ts`): dim-label
  rows under the splash tagline — `methods` (gold names + descriptions from
  the registry, width-truncated), `skills` (deduped, with the installer's
  stamp version), `project` (absorbed the old "Detected:" line), `cwd`
  (home-shortened `~`, left-truncated so the path tail survives). Pure
  renderer, 8 dedicated tests; registry now loads before the menu in
  `src/index.ts`.
- **conan method shipped** (US-017): `methods/conan/` (method.json + 2
  exit-able stages) and `skills/conan-scaffold/` (SKILL.md + README,
  mirroring karpathy-spec's architecture: 4-location stage ladder, resume
  marker `<!-- conan-scaffold: interview-complete, scaffold-pending -->`,
  self-contained, external skills "if available" only). Zero code changes —
  registry/menu/manifest/installer picked it up data-driven.
- **Design canon updated** (`../conan/docs/conan-setup-design.md` §5/§6,
  dated evolution note) + this repo's CLAUDE.md synced.
- **Conan observer decisions captured** (not implemented, by user request):
  `../conan/IDEAS.md` top section "Decided — next build" — (1) Auto context
  tracking default OFF (`src/terminal/index.ts:537`), (2) both Context-widget
  refresh controls disabled when no live claude session
  (`ui/src/components/Widgets.tsx` ~128).

## The conan method redesign (locked 2026-07-03, in-session)

- **Layer stack, not route buckets.** Kind (web/API/CLI/research/content/
  other) is a *modifier* — tunes the skills map and whether DESIGN.md is
  offered now — never a fork.
- **The differentiator is what the CLAUDE.md is ABOUT:** Karpathy's = the
  product (distilled from the locked spec); conan's = the operating system
  (how we work here). Both methods interview; conan's subject is the
  *environment* (5 areas: what is this / kind / stack+gates / rituals /
  build style), light and one-pass.
- **CLAUDE.md-as-OS is behavioral:** sections encode *deferred offers* that
  fire in future sessions — spec time → karpathy-spec/generate-prd; first UI
  work → DESIGN.md; session boundaries → /handoff (+ hook-install offer if
  the user chose "enforced"); knowledge → wire-vault; PRD locked →
  decompose-prd → prd.json → runner loop. Hub entries carry state
  ("not yet written" → live pointer, self-maintained).
- **Docs-only preserved via "docs instruct, session installs":** the method
  writes no hooks/scripts; the handed-off session installs at the moment of
  need. This kept the hard v1 boundary intact without weakening enforcement.
- Grounded in Randy's stated house stack (see memory
  `randy-house-project-stack`): PRD + DESIGN.md + CLAUDE.md hub + enforced
  handoff + vault wiring + optional decompose/loop.

## Other session finds

- **Stale-sidecar gotcha (cost real time):** `npm run tauri:dev` in ../conan
  does NOT rebuild the gateway sidecar — `src/` changes are invisible until
  `npm run build:sidecar`. Failure is silent (old behavior, no error). Saved
  to memory (`conan-sidecar-stale-bundle`); candidate for /curate-knowledge.
- Menu order changed: registry sorts by name → **conan is first**, Karpathy
  second. The Karpathy smoke test navigates down one entry.

## Next steps (v1 continues)

1. **Field-test the conan method** — run it in a fresh dir (and once in an
   existing codebase) like the Karpathy field run; expect tuning stories.
2. **Spec production deployment** (largest unspecced item): bundle conan-cli
   into Conan.app + Settings toggle wrapping `CONAN_TERMINAL_CMD`. Feeds the
   Conan 1.1.x train, along with the two IDEAS.md "Decided — next build"
   items.
3. Audit method (Karpathy 3-layer scorecard) + resume detection — designed
   in the PRD's Existing-project section.

## Files & commands in play

- `npm run dev` / `build` / `typecheck` / `test` (56 tests).
- Manifest: `src/manifest.ts`, `src/color.ts`; tests `test/manifest.test.ts`.
- conan method: `methods/conan/{method.json,stages/1-interview.md,
  stages/2-scaffold.md}`; skill `skills/conan-scaffold/`.
- Try it: `node dist/index.js` in any dir, or Conan dev with
  `CONAN_TERMINAL_CMD="node <this repo>/dist/index.js" npm run tauri:dev`
  (rebuild the sidecar first if ../conan `src/` changed).

## Git state

- **conan-cli:** `loop/conan-cli-v0`, clean after this checkpoint's three
  commits (manifest → US-017 → handoff). Still NOT merged to `main` — merge
  when v0+ is blessed.
- **../conan:** `main`, clean after the docs commit (canon §5/§6 rewrite +
  IDEAS.md next-build section). `6421661` and later remain unpushed.

## Don't redo

- Don't re-derive the conan method design — it's locked in the canon §5/§6
  and mirrored in CLAUDE.md here; the "docs instruct, session installs"
  resolution is deliberate.
- Don't make external skills required in method stages (locked + tested).
- Don't hand-install skills to ~/.claude — the stamped installer owns
  deployment (bump package version to force refresh).
- Don't debug "dev Conan ignores my gateway change" — run
  `npm run build:sidecar` (see memory/gotcha above).
