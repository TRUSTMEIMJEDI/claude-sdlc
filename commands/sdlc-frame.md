---
description: SDLC stage 2 — frame the feature with the user (problem, scope, acceptance criteria)
argument-hint: "[feature-slug]"
---

Load the `sdlc-core` and `sdlc-frame-guide` skills with the Skill tool and follow them. This
stage runs in this conversation, not in an agent: it is a dialogue with the user.

Argument: `$ARGUMENTS` (optional feature slug).

1. Resolve the feature, run preflight, check prerequisites (research `done`). If frame
   is already past `todo`, this is a re-run: apply the stale rule to later stages.
2. Set frame `in-progress` in `state.md`.
3. Read `01-research.md` (and the existing `02-frame.md` on a re-run). Hold the
   conversation from the skill: one question per message, waiting for the user's
   answer each time.
4. Write `docs/sdlc/<slug>/02-frame.md` in the skill's format.
5. Set frame `awaiting-approval`; commit `02-frame.md` and `state.md` as
   `sdlc(<slug>): frame`.
6. Report: the acceptance criteria list, the file path, and that the user should read
   it and run `/sdlc-approve <slug>` (or ask for changes, which you make before they
   approve; re-commit after changes).
