# Decision — skill invocation + context passing at handoff

_Decided 2026-07-03 · US-009 spike · status: decided for v0_

## Decision

1. **Invocation:** conan-cli triggers the method by exec'ing `claude` with an
   **initial prompt that names the skill** (the existing
   `handoff.ts` `initialPrompt` positional argument). No extra flags, no
   wrapper protocol.
2. **Context passing:** the detection context travels **inline in that same
   initial prompt** as a one-line JSON object — not via a temp file.

The production prompt shape (verified verbatim in the trials):

```
Run the karpathy-spec skill to set up this project spec-first. Detection
context (from conan-cli): {"projectState":"new","cwd":"<abs>","sourceFileCount":0}
```

## Evidence

Five headless trials on 2026-07-03, each in a fresh scratch directory under
`/tmp/us009-spike/` with the shipped skill + method installed at
`<scratch>/.claude/skills/karpathy-spec/` and
`<scratch>/.claude/methods/karpathy/` (exercising the skill's layer-2 stage
resolution, `../../methods/karpathy/stages/` relative to SKILL.md).
Harness: `claude -p "<prompt>" --output-format stream-json --max-turns 8
--allowedTools Skill,Read,Glob,Grep`; pass = a `Skill` tool_use with
`karpathy-spec` observed in the transcript. Raw logs + per-trial summaries
were written to `/tmp/us009-spike/logs/` (ephemeral; result rows below are
the durable record).

| Trial | Context mode | projectState | Skill invoked | Stage file read | Behavior observed |
|---|---|---|---|---|---|
| trial1 | inline | new | ✅ | ✅ `1-goal.md` | Stage-1 interview opened, "start fresh" acknowledged |
| trial2 | inline | new | ✅ | ✅ | Stage-1 interview opened, empty dir acknowledged |
| trial3 | inline | existing | ✅ | ✅ | Adapted: interviews about "the next unit of work" |
| trial4 | file (`.conan/handoff.json`) | new | ✅ | ✅ (+ context file read) | Stage-1 interview opened |
| trial5 | file | existing | ✅ | ✅ (+ context file read) | Adapted to next-unit-of-work interview |

**Invocation: 5/5 trials triggered the skill** (criterion was ≥3 trials).
Both context mechanisms worked 100%; inline additionally showed correct
`new`/`existing` adaptation without the session re-deriving state.

## Why inline beats the temp file

- **Docs-only spirit.** The file variant makes Stage 0 write
  `.conan/handoff.json` into the user's project — conan-cli's contract is
  that nothing lands in the target dir except the method's docs. Inline
  leaves zero footprint.
- **No lifecycle.** A context file needs cleanup and goes stale across
  exits/resumes (resumability mechanics are still open); a prompt can't
  outlive its session.
- **Fewer moving parts.** `handoff.ts` already passes `initialPrompt` as the
  final positional arg; the context is one short JSON line, far below any
  argv-length concern. The file variant also costs an extra Read turn before
  Stage 1.

Revisit only if the context ever grows past a few lines (e.g. populate-from-
code summaries) — then a file becomes the right channel.

## Fallback mechanism (embedded in Conan.app)

If prompt-based triggering ever proves unreliable in the wild, the fallback
is **slash-command keystroke injection via Conan's pty**: Conan.app owns the
pty conan-cli execs `claude` into (`../conan` `src/terminal/index.ts`), so it
can type `/karpathy-spec <context JSON>` + Enter into the live session —
deterministic skill dispatch that bypasses model routing entirely. Costs:
only works embedded (not standalone), and couples Conan to the skill name.
Not needed on current evidence; documented so the escape hatch is known.

## Caveats / bounds of the evidence

- Trials ran headless (`claude -p`); production hands off an *interactive*
  session with inherited stdio. The measured behavior — the model's response
  to the initial prompt — is the same surface in both modes.
- Trials used the project-local `.claude/skills/` + `.claude/methods/`
  layout to make the skill discoverable. *Where* the skill is installed on a
  customer machine is a distribution question (deliberately deferred), and is
  orthogonal to how it's invoked.
