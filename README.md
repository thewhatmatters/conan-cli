# conan-cli

Spec-first project setup for [Conan](../conan) — a branded menu that walks
you through a thinking Method (starting with Andrej Karpathy's spec-first
flow) and hands off to a `claude` session primed with the resulting docs.
The payload is *thinking*, not a framework picker: you leave with a
reviewed `PRD.md`, and the handed-off Claude session builds from it.

## Quickstart

Requirements: Node >= 20, [Claude Code](https://docs.claude.com/en/docs/claude-code)
(`claude`) on your PATH.

```sh
git clone <this repo> && cd conan-cli
npm install
npm run dev        # run from source in the current directory
```

Or build and run the binary form (what Conan.app launches):

```sh
npm run build
node dist/index.js
```

Run it **in the directory you want to set up** — an empty folder for a new
project, or an existing codebase (it detects which and the Method adapts).

## What to expect

1. **Splash** — the CONAN wordmark (narrow terminals get a one-line banner).
2. **Detection** — one line: new project vs existing codebase (source-file
   count), passed to the Method so it can spec from scratch or from code.
3. **Menu** — "How do you want to start?"
   - **Methods** → pick one (v0 ships **Karpathy**: a deep interview that
     excavates the goal, drafts a small spec into `PRD.md`, then has you
     confirm every assumption before it locks).
   - **Create a Method** — coming soon (listed, inert).
   - **Start Claude instead** — one keystroke straight to a plain `claude`
     prompt. Ctrl-C anywhere does the same; you are never trapped.
4. **Handoff** — conan-cli ends by becoming a normal `claude` session in
   your directory (with the chosen Method's skill primed). Methods write
   context docs only (`PRD.md`) — never project files or dependencies.

## Development

```sh
npm run dev        # run the CLI from source (tsx src/index.ts)
npm run build      # compile to dist/ (tsc)
npm run typecheck  # tsc --noEmit
npm test           # node --test via tsx (test/*.test.ts; python3 needed for the pty smoke test)
```

Design canon lives in the sibling repo: `../conan/docs/conan-setup-design.md`.
Project docs: `docs/prd-conan-cli.md` (v1 PRD) and `docs/research/`.
