---
description: SDLC stage 7 — verify every acceptance criterion, fill test gaps, list manual checks; approval finishes the feature
argument-hint: "[feature-slug]"
---

Load the `sdlc-core` and `sdlc-test-guide` skills with the Skill tool and follow them.

Argument: `$ARGUMENTS` (optional feature slug).

1. Resolve the feature, run preflight, check prerequisites (impl-review `approved`).
2. Set test `in-progress`. Dispatch the `sdlc-tester` agent with the feature folder,
   repo root and `## SDLC` config.
3. Check `git status`: every changed file must be a test file, `07-test-report.md`, or match `generated`.
   Anything else → set test `blocked`, report the files, stop (don't revert them;
   the user decides).
4. If the tester added or changed tests, commit those files as
   `sdlc(<slug>): test coverage`.
5. Read the report's `Verdict:` line (missing → `revise`).
   - `environment` → test `blocked` with notes `environment: <what>`; commit
     `state.md` (and the report, if written) as `sdlc(<slug>): test blocked`; stop.
     Nothing else changes: no loop is counted.
   - `pass` → test `awaiting-approval`.
   - `revise` → test `revise`, and set impl-review to `revise` (loops + 1, loop rule
     applies exactly as in core: loops already 2 → `blocked`, stop) with notes `from test report`, so the next step
     is `/sdlc-implement <slug> --fix`. Append the failing ACs and failures to
     `06-impl-review.md` as findings under `## From test stage` so the planner sees
     them.
6. Commit `07-test-report.md`, `state.md` (and `06-impl-review.md` if changed) as
   `sdlc(<slug>): test`.
7. Report: verdict, the AC matrix, manual checks for the user to do, and the next
   command (`/sdlc-approve <slug>` — after doing the manual checks — or
   `/sdlc-implement <slug> --fix`). On `revise` with every test passing (only AC gaps
   left), also name `/sdlc-approve <slug> --accept <reason>`.
