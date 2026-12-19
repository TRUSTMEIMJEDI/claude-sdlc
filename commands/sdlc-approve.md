---
description: SDLC — approve the stage that is waiting for approval (the only way past a gate), or accept a review's open findings with --accept
argument-hint: "[feature-slug] [--accept <reason>]"
---

Load the `sdlc-core` skill with the Skill tool and follow its rules (feature resolution,
preflight, commits).

Arguments: `$ARGUMENTS` — optional feature slug, optional `--accept <reason>`
(everything after `--accept` is the reason, per core). With `--accept`, follow
"Accepting open findings" below instead of steps 2–7.

1. Resolve the feature and run preflight.
2. Find the stages in `state.md` with status `awaiting-approval`. None → say what the
   feature is waiting on instead (as `/sdlc-status` would) and stop. More than one → the
   state is inconsistent: list them and stop.
3. If the stage's file (for a wave: the code too) has uncommitted changes
   (`git status --porcelain -uall`), the approval would not match what is committed:
   say which files and stop — the stage's command (or the user) must commit them first.
4. Show the user what they are approving: the stage, its file path, and a summary of at
   most five lines (for a wave: units, files changed, test/analyze result and commit).
5. Update `state.md`: the stage becomes `approved` with today's date. If the stage is
   `test`, it becomes `done` and the `feature:` line becomes `done`.
   If the stage is `plan-review`, also mark `plan` `approved`.
   If the stage is a `fix-wave-N` and no other fix-wave row is `todo`/`blocked`, set
   impl-review back to `todo` (keep its loops); the next command is then
   `/sdlc-impl-review <slug>`.
6. Commit `state.md` only: `sdlc(<slug>): approve <stage>`.
7. Print the next command (core Reporting rule). For a finished feature, say it is
   ready for the user's own review and merge — do not push, merge or open a PR.

## Accepting open findings (`--accept <reason>`)

The user takes a review's open findings as they are (core "Accepting open findings").

A1. Resolve the feature and run preflight. No reason after `--accept` → ask for one
    line and stop.
A2. Pick the stage. Any stage `awaiting-approval` → say to run `/sdlc-approve <slug>`
    without the flag, and stop. Otherwise: test `revise` → **test**; else plan-review
    `revise`/`blocked` → **plan-review**; else impl-review `revise`/`blocked` →
    **impl-review**. None of these → say there is nothing to accept, print the next
    command, stop.
A3. Refuse, naming the reason, when:
    - any wave or fix-wave row is `in-progress` or `blocked`, or a fix-wave row is
      `todo` (a planned fix round must be finished first);
    - plan-review: the plan check fails — run
      `node "${CLAUDE_PLUGIN_ROOT}/scripts/check-plan.mjs" docs/sdlc/<slug>`; a `FAIL` line means the waves would collide or cannot run,
      and that is never accepted;
    - impl-review or test: run `analyze` and `test` as core "Checks" says, with
      `<stage>-<n>` = `accept-<loops>`. `RED` or `ENVIRONMENT` → refuse: a failing
      build or suite is never accepted.
A4. Show the user what they are accepting: the open `[blocking]` findings of the latest
    loop of the stage's review file (title and `Where`), minus those under
    `## Settled findings`; for test, the ACs that are not `covered` in
    `07-test-report.md`.
A5. Append to the review file (`04-plan-review.md`, `06-impl-review.md`; for test,
    `07-test-report.md`):
    ```
    ## Accepted, loop <n> — YYYY-MM-DD
    Reason (user): <reason>
    - <title> — <Where>
    ```
A6. Update `state.md`: the stage becomes `approved` with today's date and notes
    `accepted with open findings YYYY-MM-DD`.
    - plan-review: also mark `plan` `approved` and add the `wave-N` rows (`todo`) from
      the plan's waves table, as `/sdlc-plan-review` does on pass.
    - test: the stage becomes `done`, impl-review goes back to `approved`, and the
      `feature:` line becomes `done`.
A7. Commit the review file and `state.md` as `sdlc(<slug>): accept <stage>`.
A8. Print the next command (core Reporting rule).
