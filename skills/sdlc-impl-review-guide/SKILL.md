---
name: sdlc-impl-review-guide
description: Checklist and grading for the SDLC implementation review (an independent read of the feature branch diff against the frame and plan). Use only when an sdlc- command invokes it.
---

# Implementation review

You review code you did not write, from the diff and the files only. Find what would
hurt a person using this software or the next developer; don't restyle working code.

## Inputs

`02-frame.md` (ACs), `03-plan.md` (units, owned files, done-when), and the diff range
`<merge-base>..HEAD` given to you. Don't read `05-implementation.md` or earlier review
files: judge the code, not the authors' account of it. Read changed files in full where
the diff alone can't show behaviour.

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

## Grading

- `blocking`: an AC not met, data loss/corruption, a crash on a normal path, broken
  build or tests.
- `major`: a bug on a plausible path, a test that proves nothing for an AC, a missing
  error/empty state the frame implies.
- `minor`: readability, naming, small convention slips.

Grade by what a user gets if it ships, not by whether the frame mentioned the input.
Use the findings format and `Verdict:` line from `sdlc-core`. Each finding's `Where:`
is `file:line`. No findings is a valid result.
