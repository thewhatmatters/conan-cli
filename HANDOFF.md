# Handoff — conan-cli SHIPPED: Conan 1.2.0 bundles it, repo public

_Updated 2026-07-03 (late night) · session-end checkpoint_

## Goal

conan-cli — the spec-first setup CLI for Conan. **Production milestone
reached this session:** Conan 1.2.0 is released with conan-cli bundled
inside — new terminals in the observer open the setup menu. The repo is
now public at https://github.com/thewhatmatters/conan-cli.

## Current state

- **Conan 1.2.0 published** (2026-07-03):
  https://github.com/thewhatmatters/conan/releases/tag/v1.2.0 — signed,
  notarized, stapled, Gatekeeper-verified; `latest.json` serves 1.2.0 so
  installed clients auto-update. conan repo `main` pushed (`b4695a2`),
  tag `v1.2.0`.
- **What 1.2.0 ships:** conan-cli 0.1.0 bundled at `runtime/conan-cli/`
  (1.3 MB; figlet pruned to 3 splash fonts, prod-dep closure copied by
  `scripts/build-sidecar.mjs`); terminal seam `?setup=1` per-connection
  (Settings ▸ Terminal "Conan Setup on launch" toggle, default ON,
  persisted in the appearance store, read at connect time);
  `CONAN_TERMINAL_CMD` env stays the always-wins dev override; auto
  context tracking now OPT-IN (`CONAN_CONTEXT_AUTOREFRESH=1` or the UI
  toggle); Context-widget Auto + ↻ controls gated on a live pty; 1.2.0
  What's New entry.
- **Verified end-to-end** before release: booted the built sidecar
  gateway, attached a real terminal WebSocket with `setup=1`, saw
  splash → manifest → method menu (script pattern in the session; the
  gateway needs CONAN_PORT/CONAN_AUTH_TOKEN/CONAN_DATA_DIR env).
- **conan-cli repo is on GitHub**: public, `main` = default branch,
  fast-forwarded to `d55d748` (17/17 stories; v0 + boot manifest + conan
  method + 0.1.0). `loop/conan-cli-v0` pushed, even with main. Both
  repos clean.

## Explicitly deferred / skipped (user calls)

- **Announcements skipped** (user, this session): neither 1.1.0 nor
  1.2.0 has had `announce-conan-release` run (marketing changelog +
  buyer-email draft). The in-app What's New DID ship. When asked later,
  a combined 1.1.0+1.2.0 pass is the move.
- conan-cli standalone distribution (npm bin) still deferred — the repo
  being public is a prerequisite now satisfied.

## Next steps

1. **Field-test the conan method** (`conan-scaffold`) — first real run,
   ideally inside updated Conan 1.2.0 (Setup is one keystroke away in
   any new terminal). Expect tuning stories like Karpathy's US-013–016.
2. **Watch 1.2.0 in the wild** — Setup defaults ON for every updated
   user; the escape-hatch contract is now carrying real weight. Any
   friction reports → prd.json stories.
3. Audit method + resume detection (PRD's Existing-project section) —
   still the next unspecced build item.

## Key decisions this session (beyond what canon/CLAUDE.md record)

- **Setup defaults ON in 1.2.0** — the design canon's auto-run intent
  applied to the shipped toggle; the one-keystroke escape hatch is the
  guardrail.
- **Toggle persistence is UI-side** (appearance store/localStorage,
  param per WS connect) — no gateway KV, matching the useAppearance
  precedent; reconnects re-attach so the param only affects fresh spawns.
- **Bundling is copy-not-esbuild** for conan-cli: figlet resolves .flf
  fonts from disk and the installer copies skills/ from the package root
  — inlining breaks both. Prune: fonts to 3 + drop importable-fonts/
  (12 MB browser mirror).
- conan repo Cargo.toml version is stale (1.0.0) by precedent —
  tauri.conf.json is the version of record.

## Files & commands in play

- conan: `scripts/build-sidecar.mjs` (conan-cli bundling step),
  `src/terminal/index.ts` (SETUP_CLI resolution + resolveCommand),
  `ui/src/hooks/useAppearance.ts` (+ getAppearance snapshot),
  `ui/src/components/{Terminal,SettingsView,Widgets}.tsx`,
  `ui/src/data/whatsNew.ts`. Release: `npm run release` then the printed
  `gh release create` block (script never auto-publishes).
- conan-cli: unchanged since `d55d748`; `npm run dev/build/typecheck/test`
  (56 tests).

## Git state

- **conan-cli:** `loop/conan-cli-v0` (= `main` = `origin/main`,
  `d55d748`), clean. Remote: github.com/thewhatmatters/conan-cli.
- **conan:** `main` (`b4695a2`, pushed, tagged v1.2.0), clean.

## Don't redo

- Don't re-verify the 1.2.0 pipeline — release exit 0, spctl passed,
  updater manifest + stable DMG endpoints checked live.
- Don't run `announce-conan-release` unprompted — explicitly skipped.
- Don't debug "dev Conan ignores gateway changes" — `npm run
  build:sidecar` first (memory: conan-sidecar-stale-bundle).
- Don't put menu/method logic in Conan's gateway/UI (locked); external
  skills stay optional-only in method stages (locked + tested).
