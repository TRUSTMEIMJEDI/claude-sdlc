---
description: SDLC stage 4 — independent review of the plan; pass goes to approval, revise goes back to /sdlc-plan
argument-hint: "[feature-slug]"
---

Load the `sdlc-core` and `sdlc-plan-review-guide` skills with the Skill tool and follow them.

Argument: `$ARGUMENTS` (optional feature slug).

1. Resolve the feature, run preflight, check prerequisites (plan `done`).
2. Set plan-review `in-progress`. Dispatch the `sdlc-plan-reviewer` agent with only
   these paths: `docs/sdlc/<slug>/01-research.md`, `02-frame.md`, `03-plan.md`, and the
   repo root. Do not pass your own opinion of the plan or any conversation context.
3. Write the returned review to `docs/sdlc/<slug>/04-plan-review.md` under a header
   `# Plan review: <title>` with `Date:` and `Loop: <n>` (loops + 1). On later loops,
   append a new `## Loop <n>` section instead of overwriting.
4. Put any `[question]` entries to the user as core "Questions in a review" says and
   write the answers into the file. Then read the `Verdict:` line (missing → treat as
   `revise` and note it; a question that became blocking → `revise`).
   - `pass` → plan-review `awaiting-approval`. Add rows `wave-1` … `wave-N` (status
     `todo`) to `state.md` after plan-review, from the plan's waves table, replacing
     any existing uncommitted (`todo`/`stale`) wave rows. If an earlier wave was
     already committed, keep its row and stop with a note that a re-plan after
     implementation started needs the user's decision.
   - `revise` → apply the loop rule: if loops is already 2, set `blocked` and stop with
     a summary of the open findings. Otherwise loops + 1 and status `revise`.
5. Commit `04-plan-review.md` and `state.md` as `sdlc(<slug>): plan review`.
6. Report: verdict, count by severity, the blocking titles, and the next command
   (`/sdlc-approve <slug>` on pass, `/sdlc-plan <slug>` on revise; when the loop rule
   blocked it, also `/sdlc-approve <slug> --accept <reason>`).
