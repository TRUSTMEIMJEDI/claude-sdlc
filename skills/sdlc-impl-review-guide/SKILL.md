---
name: sdlc-impl-review-guide
description: Checklist and grading for the SDLC implementation review (an independent read of the feature branch diff against the frame and plan). Use only when an sdlc- command invokes it.
---

# Implementation review

You review code you did not write, from the diff and the files only. Find what would
hurt a person using this software or the next developer; don't restyle working code.

## Inputs

`02-frame.md` (ACs), `03-plan.md` (units, owned files, done-when), the diff range
`<merge-base>..HEAD`, the check logs (`analyze.log`, `test.log`) of a `GREEN` run on
this HEAD, and, on later loops, a list of settled findings. Don't read
`05-implementation.md` or earlier review files: judge the code, not the authors'
account of it. Read changed files in full where the diff alone can't show behaviour.

The checks already ran and passed: read the logs instead of running `analyze` or the
full `test` again. Run a single test only to confirm a specific suspicion.

Settled findings were withdrawn after a rebuttal or dropped by the user. Don't raise
them again unless the code at that place changed in a way that makes the problem new.

## Checklist

1. **ACs met.** For each non-dropped AC, point to the code that satisfies it and the test
   that proves it. Unmet or only partly met → finding.
2. **Units done.** Each unit's done-when holds.
3. **Ownership.** Every changed file belongs to some unit's owned files (or is an SDLC
   doc). A stray change → finding.
4. **Tests are real.** Would each new test fail without the change? Tests that assert
   mocks, duplicate implementation, or only check "no exception" → finding.
5. **Correctness.** Edge and empty states, error handling, null/time-zone/date
   boundaries, async races, state not refreshed after writes, data persistence and
   migration of existing user data.
6. **Integration.** Units fit together (interfaces used as produced; nothing duplicated
   across units; navigation/wiring complete).
7. **Conventions** from the repo's `## SDLC` `conventions` and rule files.
8. **Scope.** Nothing built that the frame excluded.
9. **Simplicity and comments**, per the Reviewer sections of the `sdlc-code-guide`
   skill (load it): logic duplicated next to an existing equivalent, dead code the
   diff adds, obsolete code it leaves behind, comments it made wrong or that point at
   something outside the repository. Grep before accepting anything as new.

## Grading

- `blocking`: an AC not met, data loss/corruption, a crash on a normal path, a bug on
  a plausible path, a test that proves nothing for an AC, a missing error/empty state
  the frame implies, and the blocking items of `sdlc-code-guide`.
- `non-blocking`: readability, naming, small convention slips, a plainer way to write
  code that is already correct.

Grade by what a user gets if it ships, not by whether the frame mentioned the input.
Use the findings format, its rules and the `Verdict:` line from `sdlc-core`. Each
finding's `Where:` is `file:line`. When the code cannot tell you whether something is a
problem, and you looked (callers, tests, config), write a `[question]` instead of
guessing. No findings is a valid result.

## Rebuttal mode

When dispatched in mode `rebuttal` you get one finding, the author's justification, the
repo root and the range, and nothing else. Read the code the justification names.

- The justification holds → `WITHDRAWN`, with one or two lines on what convinced you.
- The problem is still there → `REASSERTED`, with your reasoning against the
  justification, concretely (`file:line`).

Answer with that one word and the reasoning. Don't raise new findings in this mode, and
don't soften a finding you still believe: the user decides a re-asserted one.
