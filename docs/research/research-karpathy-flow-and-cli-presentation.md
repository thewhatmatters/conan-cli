# Research: The Karpathy flow (spec-first onboarding) + beautiful CLI presentation

**Type:** feature exploration · **Depth:** standard · **Date:** 2026-07-03
**Question:** How should conan-cli implement Karpathy's method as a guided CLI
interview flow producing `PRD.md` (structured for easy later updates), and what
should we use to make the executable visually beautiful?

**Seed source:** `../conan/docs/sources/stop-prompting-claude-use-karpathy-s-method-instead.md`
(ingested 2026-06-16, the 3-layer distillation this project is grounded in).

---

## TL;DR

The method is real, current, and stronger than when the design doc was written:
Karpathy's April 2026 Sequoia talk and his own blog summary reframe it as
**"agentic engineering"** — the human designs a detailed spec with the agent
and owns oversight, while agents write ~80% of the code. His canon quote for
our purposes: *"Traditional software automates what you can specify. LLMs
automate what you can verify."* The 3-layer distillation (spec → verifier →
environment) in our seed doc matches both his primary statements and the wider
YouTube/article ecosystem. Critically, Karpathy is **anti-ceremony** — the
spec-driven tools that turned this into heavy multi-file workflows (Kiro,
spec-kit) are drawing serious criticism for problem-size mismatch and review
burden, so conan-cli should implement the method as a **light, data-driven
stage registry** producing one compact `PRD.md`, not a `.specify/` folder of
artifacts. For presentation: **@clack/prompts** (~2KB, gorgeous defaults,
TypeScript/ESM-native) for the menu shell plus **figlet + gradient-string**
for a branded splash; **Ink is what Claude Code itself uses** but is overkill
for a menu that hands off to a pty — Conan.app is already the dashboard.

---

## 1. State of the art — the method from primary sources

### Karpathy's own timeline (why the method looks the way it does)

- **June 2025 — "Software Is Changing (Again)" (YC AI Startup School).**
  Software 3.0: natural language as the programming interface; the **autonomy
  slider** (tab-complete → full agent) and the "Iron Man suit" framing —
  augmentation with a human at the center, verification loops kept fast
  ([YC library](https://www.ycombinator.com/library/MW-andrej-karpathy-software-is-changing-again),
  [Andrew Miller on autonomy sliders](https://andrewships.substack.com/p/autonomy-sliders)).
- **Oct 2025 — Dwarkesh interview.** "Animals vs ghosts"; at this point he
  reported agents "didn't work well" for novel code like nanochat — slop,
  wrong abstractions
  ([Simon Willison's notes](https://simonwillison.net/2025/Oct/18/agi-is-still-a-decade-away)).
- **Dec 2025 — the inflection.** *"Coding agents basically didn't work before
  December and basically work since,"* he wrote on X in March 2026, calling it
  *"extremely disruptive to the default programming workflow"*
  ([Forbes](https://www.forbes.com/sites/josipamajic/2026/03/22/ai-agents-wrote-80-of-karpathys-code-junior-developers-are-paying-the-price)).
  His mix flipped from *"80% manual+autocomplete coding and 20% agents in
  November to 80% agent coding and 20% edits+touchups"*
  ([To Data & Beyond distillation](https://todatabeyond.substack.com/p/turning-andrej-karpathys-llm-coding)).
  Also from the thread: *"I've never felt this much behind as a programmer.
  The profession is being dramatically refactored…"*
  ([Futurum](https://futurumgroup.com/insights/karpathys-thread-signals-ai-driven-development-breakpoint)).
- **April 2026 — "From Vibe Coding to Agentic Engineering" (Sequoia Ascent).**
  The current canon
  ([talk](https://www.youtube.com/watch?v=96jN2OCOfLs),
  [Karpathy's own summary](https://karpathy.bearblog.dev/sequoia-ascent-2026)):
  - **Vibe coding "raises the floor"; agentic engineering "raises the
    ceiling"** — professional discipline supervising fallible agents.
  - The spec is the human's job: *"you work with your agent to design a
    detailed spec … You are in charge of oversight"* and *"aesthetics,
    judgment, taste, and oversight."*
  - **Verification is the load-bearing wall:** *"Traditional software
    automates what you can specify. LLMs automate what you can verify."*
  - Agents still can't simplify (his microGPT experience: *"I kept trying to
    prompt an LLM to simplify more and more, and it just couldn't"*), so
    review/taste stays human.
  - The scarce skill set — and effectively conan-cli's job description:
    *"Can the candidate decompose work for agents? Can they write useful
    specs? Can they preserve quality while moving fast?"*
  - North star (unchanged since the seed doc): *"You can outsource your
    thinking, but you can't outsource your understanding."*
- He explicitly dislikes plan mode as too shallow — *"there's something more
  general where you have to work with your agent to design a spec that is
  very detailed"* (seed doc, 01:25).

### The 3-layer distillation (validated)

The seed doc's structure matches the primary sources and the wider ecosystem
([vensas "Three Layers"](https://vensas.de/en/blog/karpathy-three-layers)):

| Layer | Moves | Exact prompts (from the seed distillation) |
|---|---|---|
| **1 · Spec** | goal-not-task → agile/compartmentalized → verify decisions | "interview me to identify the goal of this project"; "bias towards smaller and more compartmentalized specs"; "make me verify key decisions explicitly to ensure nothing is missed" |
| **2 · Verifier** | eval criteria up front → second-model critic → external signal | "Outline the evaluation criteria you will use to ensure a high-quality final product. Be precise." |
| **3 · Environment** | CLAUDE.md → knowledge base → skills → guardrails by cost of error (always/ask-first/never; PreToolUse hooks) | — |

Boris Cherny (Claude Code creator), quoted in the seed: *"If Claude has a
feedback loop, it will 2–3x the quality of the final result."*

### The video/article landscape (coverage confirms demand)

- [Stop Prompting Claude. Use Karpathy's Method Instead.](https://www.youtube.com/watch?v=7zZy1QTvokM)
  — Austin Marchese, Jun 2026, **565K+ views** (our seed).
- [Andrej Karpathy Just 10x'd Everyone's Claude Code](https://www.youtube.com/watch?v=sboNwYmH3AY)
  — Nate Herk, Apr 2026, **623K+ views**.
- [How to 10x Your Claude Code Projects (Karpathy's Method)](https://www.youtube.com/watch?v=yfeHoOkn2TI)
  — Marchese follow-up, Apr 2026.
- [Karpathy Shared The Right Way To Use Coding Agents](https://www.youtube.com/watch?v=q3u_CB86PlQ)
  — same layering: durable context, clear rules, reusable knowledge, explicit
  safety boundaries.
- Written distillations: [To Data & Beyond](https://todatabeyond.substack.com/p/turning-andrej-karpathys-llm-coding)
  (tweet → CLAUDE.md rules; note his listed agent error patterns: *silent
  assumptions, unresolved ambiguity, unnecessary complexity, unauthorized
  edits beyond scope* — each maps to a stage of our interview),
  [vensas](https://vensas.de/en/blog/karpathy-three-layers),
  [Business Insider](https://www.businessinsider.com/andrej-karpathy-programming-unrecognizable-ai-2026-2).

Multiple 500K+-view videos on "the method" = the flow conan-cli productizes
has a large, current, named audience. "Karpathy setup" as menu branding has
real search gravity.

## 2. How others structure spec-first flows (adjacent frameworks)

From [Birgitta Böckeler's Martin Fowler article](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)
and [GitHub's spec-kit announcement](https://github.blog/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit):

| Tool | Flow | Artifacts |
|---|---|---|
| **Amazon Kiro** | Requirements → Design → Tasks | `requirements.md` (user stories + acceptance criteria), `design.md`, `tasks.md`; plus a "steering" memory (`product.md`, `tech.md`, `structure.md`) |
| **GitHub spec-kit** | Constitution → `/specify` → `/plan` → `/tasks` | many files under `.specify/`, branch per spec, extensive checklists |
| **Tessl** | spec-as-source | code generated 1:1 from spec files, `// GENERATED FROM SPEC` |

**The criticisms are the design input** (same article, plus
[Martinelli's enterprise post-mortem](https://martinelli.ch/why-spec-driven-development-tools-fail-in-the-enterprise)):

- **Problem-size mismatch** — small tasks become elaborate ceremony.
- **Review burden** — walls of generated markdown are worse to review than code.
- **Illusory control** — detailed specs + checklists ≠ agent compliance.
- Böckeler's verdict: the term is "already semantically diffused"; heavy
  workflows risk *"Verschlimmbesserung"* — making it worse by improving it.

Kiro's *steering* trio (product/tech/structure) is conceptually what the
"conan" method's `CLAUDE.md`/`DESIGN.md` output already covers — validation
for the two-method split in the design doc.

Academic support for the interview core:
[LLMREI (arXiv 2025)](https://arxiv.org/html/2507.02564v1) found LLMs conduct
credible zero-shot requirements-elicitation interviews; their characteristic
failure is **not probing deeply enough / generic follow-ups** — so our stage
prompts must explicitly force depth ("ask until the goal behind the task is
explicit; challenge vague answers"). The pattern is mainstream advice
([GAI Insights](https://gaiinsights.substack.com/p/ask-ai-to-interview-you-to-create)).

## 3. Options — implementing the Karpathy flow in conan-cli

1. **Data-driven stage registry inside one skill (recommended).** The
   Karpathy method skill carries stages as data: `{id, title, goal, prompt
   template, artifact contribution, exit/resume rules}` — Stage 1 goal
   excavation, Stage 2 agile spec draft (composes `generate-prd`), Stage 3
   explicit decision verification. Updating the method (or adding stages 4–6
   later: verifier, environment, decompose→build) = editing data, not flow
   code. This directly satisfies "structured so we can easily update it."
2. **Hard-coded linear interview in the CLI.** Fast to build, but the design
   doc already rejects it: the interviewer must be Claude, and methods must be
   registry entries.
3. **Adopt spec-kit/Kiro wholesale.** Rejected — the ceremony criticisms
   above are exactly what Karpathy's "agile, not waterfall" move avoids; and
   the output would not be Conan-native (`prd.json`/`progress.txt`).
4. **Chain to build loop immediately (stages 4–6 in v1).** Deferred by the
   design doc; the research supports deferring — v1 ends at a reviewed,
   compact `PRD.md`.

## 4. Options — beautiful CLI presentation

From the [PkgPulse 2026 comparison](https://www.pkgpulse.com/guides/ink-vs-clack-vs-enquirer-interactive-cli-nodejs-2026),
[clack docs](https://bomb.sh/docs/clack/basics/getting-started),
[ink repo](https://github.com/vadimdemedes/ink):

| Library | Size | Fit for a menu-shell → pty handoff |
|---|---|---|
| **@clack/prompts** | ~2KB, TS/ESM-native | **Best fit.** Beautiful out of the box (the `create-astro` look), 8 prompt types incl. select/multiselect/spinner, `group()` sequences, `isCancel()` cancellation, honors `NO_COLOR`/`isTTY`/CI. Weakness: no autocomplete/live layout — irrelevant here. |
| **Ink** (+`@inkjs/ui`) | ~150KB + React | React component model, live-updating UIs. **This is what Claude Code itself is built on** ([HN discussion](https://news.ycombinator.com/item?id=46902411), [Better Stack video](https://www.youtube.com/watch?v=qSZwx5_EmSA)); also Gemini CLI, Vercel, Gatsby. Overkill for splash+menu+handoff; PkgPulse: "impractical for simple scaffolding tools." |
| **Enquirer** | ~100KB, CJS | 15+ prompt types, 5M weekly downloads, but CJS-first and heavier; nothing we need that clack lacks. |

**Branded splash building blocks:** `figlet` ASCII wordmark + `gradient-string`
for a color ramp (precedent: [oh-my-logo](https://github.com/shinshin86/oh-my-logo),
[gradient-figlet](https://github.com/peterfritz/gradient-figlet)), `chalk` for
accents. The ⚔ CONAN splash in the design doc §2 is exactly this pattern.

**Handoff mechanics (the part most likely to bite):** spawn `claude` with
`stdio: 'inherit'` so the child owns the TTY — piped stdio makes interactive
CLIs like `claude` produce no output / degrade
([Stack Overflow on claude-as-child-process](https://stackoverflow.com/questions/79826420/calling-claude-cli-as-a-child-process-yields-no-output),
[freeCodeCamp child-process guide](https://www.freecodecamp.org/news/node-js-child-processes-everything-you-need-to-know-e69498fe970a),
[Node docs](https://nodejs.org/api/child_process.html)). Inside Conan.app the
pty layer (node-pty) already exists; standalone, `inherit` suffices — no
node-pty dependency needed in conan-cli itself.

## 5. Build vs. buy

- **Method flow:** build (it *is* the product) — but compose existing skills
  (`generate-prd`, `craft-claude`, `design-md`) per the design doc, and keep
  method definitions as data.
- **Prompt UI:** buy — @clack/prompts. Hand-rolling ANSI menus buys nothing;
  clack is 2KB and already the aesthetic benchmark.
- **Splash:** semi-build — figlet + gradient-string composed into our own
  small `splash()` (brandable, few lines).
- **Spec-driven frameworks (Kiro/spec-kit):** don't adopt; mine for structure
  (user-story + acceptance-criteria shaping inside `PRD.md`; steering-docs
  idea validates the conan method).

## 6. Gotchas

- **Ceremony creep is the documented failure mode of this whole category**
  (Fowler/Martinelli). Karpathy's own method says small, compartmentalized,
  exit-able. One `PRD.md`, always exit-able, resumable.
- **LLM interviewers under-probe** (LLMREI): stage prompts must force depth
  and explicit assumption surfacing, or the interview converges to generic
  questions.
- **Interactive child processes need the TTY** — `stdio: 'inherit'` (or the
  host pty). Piping breaks `claude` (SO above).
- **Terminal compatibility:** clack unicode symbols and figlet output must be
  verified inside Conan's xterm.js and narrow terminals (design width-aware;
  clack degrades via `isTTY`/CI detection).
- **The method itself is a moving target** — Karpathy's framing evolved
  vibe-coding (2025) → agentic engineering (2026). Keeping the method
  registry data-driven is not a nicety; it's how we track him.
- **80/20 review reality:** even at "80% agent coding," his remaining 20% is
  *edits + touch-ups + oversight* — the flow should never promise hands-off
  building; it produces the artifact that makes oversight cheap.

## 7. Recommendation

1. **Karpathy method = a skill with a data-driven stage registry** (goal
   interview → agile spec via `generate-prd` → explicit decision
   verification), one compact `PRD.md` out, every stage exit-able/resumable.
   Encode the seed doc's exact prompts as stage templates; cite the Sequoia
   material in the skill's references so future updates have a canon to diff
   against.
2. **CLI shell = @clack/prompts** (`intro`/`select`/`group`/`outro`) + a
   `figlet`+`gradient-string` branded splash; TypeScript ESM; no Ink, no
   Enquirer.
3. **Handoff = spawn `claude` with `stdio: 'inherit'`** (Conan.app's pty
   handles it when embedded).
4. PRD should carry the **method-registry schema** and the **stage
   definitions** as first-class requirements, so decompose-prd turns them
   into loop-able tasks cleanly.

---

## Sources (22)

1. https://karpathy.bearblog.dev/sequoia-ascent-2026 — Karpathy's own talk summary (primary)
2. https://www.youtube.com/watch?v=96jN2OCOfLs — Sequoia talk video (primary)
3. https://www.ycombinator.com/library/MW-andrej-karpathy-software-is-changing-again — YC Software 3.0 talk (primary)
4. https://simonwillison.net/2025/Oct/18/agi-is-still-a-decade-away — Dwarkesh interview notes
5. https://www.forbes.com/sites/josipamajic/2026/03/22/ai-agents-wrote-80-of-karpathys-code-junior-developers-are-paying-the-price — March 2026 X thread coverage
6. https://futurumgroup.com/insights/karpathys-thread-signals-ai-driven-development-breakpoint — thread quotes
7. https://todatabeyond.substack.com/p/turning-andrej-karpathys-llm-coding — tweet → CLAUDE.md distillation
8. https://www.businessinsider.com/andrej-karpathy-programming-unrecognizable-ai-2026-2 — context
9. https://vensas.de/en/blog/karpathy-three-layers — 3-layer article
10. https://www.youtube.com/watch?v=7zZy1QTvokM — seed video (Marchese)
11. https://www.youtube.com/watch?v=sboNwYmH3AY — Nate Herk distillation
12. https://www.youtube.com/watch?v=yfeHoOkn2TI — Marchese follow-up
13. https://www.youtube.com/watch?v=q3u_CB86PlQ — "Right Way To Use Coding Agents"
14. https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html — Kiro/spec-kit/Tessl analysis
15. https://github.blog/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit — spec-kit
16. https://martinelli.ch/why-spec-driven-development-tools-fail-in-the-enterprise — SDD criticisms
17. https://arxiv.org/html/2507.02564v1 — LLMREI elicitation-interview study
18. https://gaiinsights.substack.com/p/ask-ai-to-interview-you-to-create — interview pattern
19. https://www.pkgpulse.com/guides/ink-vs-clack-vs-enquirer-interactive-cli-nodejs-2026 — library comparison
20. https://bomb.sh/docs/clack/basics/getting-started + https://github.com/bombshell-dev/clack — clack
21. https://news.ycombinator.com/item?id=46902411 — Claude Code built with Ink
22. https://stackoverflow.com/questions/79826420/calling-claude-cli-as-a-child-process-yields-no-output — handoff gotcha

## Open questions

1. Exact wording of Karpathy's March 2026 X thread (coverage quotes fragments;
   X itself not fetchable keylessly) — worth an `ingest-source` pass if we
   want it verbatim in the skill's references.
2. Whether `@clack/prompts`' symbols render cleanly in Conan's bundled
   xterm.js — verify with `automate-browser` once the splash exists.
3. How Stage-3 "verify key decisions" should render in the terminal (clack
   `confirm` per decision vs a single grouped review) — a UX decision for the PRD.
4. Karpathy's AISN 2026 talk (referenced by the seed video) — no public
   transcript surfaced in this sweep; the Sequoia material covers the same
   ground.
