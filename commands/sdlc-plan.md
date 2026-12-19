---
description: SDLC stage 3 — split the framed feature into work units and waves (or revise the plan after review)
argument-hint: "[feature-slug]"
---

Load the `sdlc-core` and `sdlc-plan-guide` skills with the Skill tool and follow them.

Argument: `$ARGUMENTS` (optional feature slug).

1. Resolve the feature, run preflight, check prerequisites (frame `approved`).
2. Mode: plan-review `revise` → `revise` (the loop rule was already applied by the
   review). Plan-review `blocked` after the loop limit → apply the core loop override,
   then `revise`. Plan `todo`, `blocked` or `in-progress` → `plan`. Otherwise this is a
   re-run requested by the user: mode `plan`, apply the stale rule to later stages, and
   tell the planner which waves are committed (their units stay unchanged).
3. Set plan `in-progress`. Dispatch the `sdlc-planner` agent with the mode, the feature
   folder and the repo root.
4. Check the result yourself before accepting it: every unit has all fields; recompute
   each wave's owned files and confirm no overlap; every non-dropped AC is in the
   coverage table. On a violation, send the planner back once with the specific
   problem; if it persists, set plan `blocked` with the reason and stop.
5. Set plan `done` (on `revise`, also set plan-review back to `todo`, keeping its
   loops, and append the planner's responses to `04-plan-review.md` under
   `## Author responses, loop <n>`). Commit `03-plan.md`, `state.md` (and
   `04-plan-review.md`) as `sdlc(<slug>): plan` (or `plan revision`).
6. Report: units and waves table, assumptions to check, next command
   `/sdlc-plan-review <slug>`.
