---
description: SDLC stage 6 — independent review of the implemented feature; pass goes to approval, revise goes to /sdlc-implement --fix
argument-hint: "[feature-slug]"
---

Load the `sdlc-core` and `sdlc-impl-review-guide` skills with the Skill tool and follow them.

Argument: `$ARGUMENTS` (optional feature slug).

1. Resolve the feature, run preflight, check prerequisites (every `wave-N` and
   `fix-wave-N` row `approved`; impl-review `todo`, `stale`, `blocked` or `in-progress`).
2. Compute the range: `git merge-base <default_branch> HEAD` → `<base>..HEAD`.
3. Set impl-review `in-progress`. Run `analyze` and `test` once, as core "Checks" says
   (`<stage>-<n>` = `impl-review-<loop>`):
   - `ENVIRONMENT` → impl-review `blocked` with notes `environment: <what>`; commit
     `state.md` as `sdlc(<slug>): impl review blocked`; stop.
   - `RED` → don't dispatch the reviewer: a review has nothing to say about code that
     does not build or pass. Write one finding yourself,
     `### [blocking] analyze/test failing` with the failing excerpt (≤ 30 lines) under
     `Why:`, ending `Verdict: revise`; that is the review step 4 writes.
   - `GREEN` → dispatch the `sdlc-impl-reviewer` agent with only: paths to
     `02-frame.md`, `03-plan.md`, the repo root, the `## SDLC` config, the range, the
     two log paths, and the lines under `## Settled findings` of `06-impl-review.md`
     if that section exists. Do not pass your own view of the code.
4. Write the returned review to `docs/sdlc/<slug>/06-impl-review.md` under
   `# Implementation review: <title>` with `Date:`, `Range:` and `Loop: <n>`; on later
   loops append `## Loop <n>` instead of overwriting (keep `## Settled findings` and
   `## Author responses` sections as they are). Put any `[question]` entries to the
   user as core "Questions in a review" says and write the answers into the file.
5. Verdict (missing → `revise`, noted; a question that became blocking → `revise`):
   - `pass` → impl-review `awaiting-approval`.
   - `revise` → loop rule: loops already 2 → `blocked`, stop with open findings.
     Otherwise loops + 1, status `revise`.
6. Commit `06-impl-review.md` and `state.md` as `sdlc(<slug>): impl review`.
7. Report: verdict, counts by severity, blocking titles with `file:line`, next
   command (`/sdlc-approve <slug>` or `/sdlc-implement <slug> --fix`; when the loop
   rule blocked it, also `/sdlc-approve <slug> --accept <reason>`).
