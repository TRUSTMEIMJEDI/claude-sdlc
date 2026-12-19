---
description: SDLC — approve the stage that is waiting for approval (the only way past a gate)
argument-hint: "[feature-slug]"
---

Load the `sdlc-core` skill with the Skill tool and follow its rules (feature resolution,
preflight, commits).

Argument: `$ARGUMENTS` (optional feature slug).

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
