---
name: sdlc-implement-guide
description: How the SDLC implement stage runs a wave — parallel implementer dispatch, the implementer's test-first contract, post-wave checks, failure handling, the wave log format and fix waves. Use only when an sdlc- command invokes it.
---

# Implement stage

One wave at a time. Each unit in the wave goes to its own `sdlc-implementer` agent;
all of a wave's agents are dispatched in a single message so they run in parallel.
They share one working tree, which is safe because owned files are disjoint.

## Brief for one implementer

Give each agent exactly:
- the unit block from `03-plan.md`, verbatim;
- the text of each AC it serves, from `02-frame.md`;
- the repo's `## SDLC` section (it needs `test_single`, `format`, `conventions`);
- the repo root.

Nothing else: not the whole plan, not other units, not this conversation.

## Implementer contract

1. Write the unit's tests first; run them with `test_single` and see them fail for the
   expected reason. A test that passes before the change is reported, not ignored.
2. Implement the smallest change that makes them pass, following `conventions` and the
   pattern the unit's notes point to, and the rules of the `sdlc-code-guide` skill
   (reuse before you write, no dead or obsolete code, comments that outlive this
   session).
3. Run `test_single` on the unit's test files only; run `format` on owned files only if
   the formatter accepts file arguments.
4. Touch only owned files. If another file must change, stop and report `NEEDS_FILE`.
5. Never commit, never run `analyze` or the full `test` command (other agents are
   editing the tree at the same moment; the main session runs those after the wave).
6. Report one of:
   - `DONE` — files changed, tests run with results, notes for the main session (not
     passed to reviewers). The notes list anything `sdlc-code-guide` says to report:
     obsolete code in a file you don't own, code you kept because it may still be used.
   - `NEEDS_FILE <path>` — why, and the exact change needed there.
   - `FAILED <reason>` — what was tried, the failing output (last ~30 lines).

## After the wave (main session)

1. Any `NEEDS_FILE` → wave `blocked`; record what is needed; stop for the user
   (they decide: re-plan, or allow the file to the unit by editing the plan).
2. Run `analyze`, then `test` (full suite), as core "Checks" says: full output to log
   files, one verdict.
3. `ENVIRONMENT` → wave `blocked` with notes `environment: <what>`; stop. No unit is
   sent back and the retry below is not used up.
   `RED` → find the unit(s) responsible from file paths in the log and send each back
   to a fresh `sdlc-implementer` once, with its brief plus the failing excerpt (not the
   whole log). Re-run both checks. Still `RED`, or a `FAILED` report → wave `blocked`,
   stop.
4. Never edit product or test code in the main session, even for a one-line fix.
5. Success → append the wave log, commit, set the wave `awaiting-approval`.

## Wave log: `05-implementation.md`

```
## Wave N — YYYY-MM-DD
### WU-3: <title>
Files: lib/x.dart (modified), test/x_test.dart (created)
Tests: test/x_test.dart → 4 passed
Notes: …
### Post-wave check
analyze: no issues · test: 212 passed, 0 failed
Commit: the commit titled `sdlc(<slug>): wave N - …`
```

Create the file with `# Implementation: <title>` on the first wave. The log is part of
the wave commit, so it names the commit by title, not sha (no amending).

## Fix waves

`--fix`: the planner appends `WU-F` units from `06-impl-review.md` (mode `fix`) and may
rebut findings it believes are wrong; the command settles the rebuttals (below); add
`fix-wave-N` rows to `state.md` from the new waves; then run them exactly like waves.
Each fix wave is committed and gated on its own. When the last fix wave of the round
is approved, `/sdlc-approve` sets impl-review back to `todo` (loops kept) so it runs
again.

## Rebuttals

A fix round may not loop on a disagreement. For each `REBUT` line in the planner's
reply:

1. Dispatch one `sdlc-impl-reviewer` in mode `rebuttal` with: the finding (verbatim from
   `06-impl-review.md`), the planner's justification, the repo root and the range. It
   answers `WITHDRAWN` or `REASSERTED`, each with its reasoning.
2. `WITHDRAWN` → the finding is settled. No unit.
3. `REASSERTED` → show the user both positions and ask, one finding per message:
   **fix it** or **drop it**. Fix → send the planner back once to add a unit for it
   (it may not rebut again). Drop → the finding is settled by the user's decision.
4. Record everything in `06-impl-review.md`:
   - under `## Author responses, loop <n>`: each rebuttal, the reviewer's answer and
     reasoning, and the user's choice where there was one;
   - under `## Settled findings` (create it once, keep appending): one line per settled
     finding, `- <title> — <Where> — withdrawn after rebuttal | dropped by user
     YYYY-MM-DD`. The next impl-review is told not to raise these again.

If nothing is left to fix after the rebuttals (no fix units), commit
`06-impl-review.md` and `state.md` as `sdlc(<slug>): fix plan`, set impl-review back to
`todo` (loops kept) and stop: the next command is `/sdlc-impl-review <slug>`.
