---
description: SDLC stage 5 — implement the next wave of work units in parallel (or a fix wave with --fix)
argument-hint: "[feature-slug] [--fix]"
---

Load the `sdlc-core` and `sdlc-implement-guide` skills with the Skill tool and follow them.

Arguments: `$ARGUMENTS` — optional feature slug, optional `--fix` (strip flags before
resolving the slug, per core).

1. Resolve the feature. Read `state.md` and choose the wave (step 2) before preflight,
   because preflight allows the unfinished files of a wave being re-run. Then run
   preflight. Read the `## SDLC` config.
2. **Choose the wave.** In both modes, first: if any stage is `awaiting-approval`, say to
   run `/sdlc-approve <slug>` and stop.
   - Without `--fix`: requires plan-review `approved`. The wave is the first `wave-N`
     row that is `todo`, `blocked` or `in-progress`; every earlier wave must be
     `approved`. If none is left, say all waves are done; next command
     `/sdlc-impl-review <slug>`.
   - With `--fix`: requires impl-review `revise`/`blocked` or a `fix-wave-N` row that is
     `todo`/`blocked`/`in-progress`. If impl-review is `blocked` by the loop rule,
     apply the core loop override (an `environment:` block is re-run with
     `/sdlc-impl-review` instead). If impl-review is `revise`/`blocked` and no fix wave of this round
     exists (no fix-wave row after the latest impl-review loop), dispatch the
     `sdlc-planner` agent in mode `fix`. Settle any `REBUT` lines in its reply as the
     skill's "Rebuttals" section says (a reviewer checks each; the user decides a
     re-asserted one), and record them in `06-impl-review.md`. Check the wave rules on
     the new units with the plan check, as `/sdlc-plan` does, add `fix-wave-N` rows,
     and commit `03-plan.md`, `06-impl-review.md` (if changed) and `state.md` as
     `sdlc(<slug>): fix plan`. If the rebuttals left nothing to fix, follow the
     skill: impl-review back to `todo`, stop. Otherwise take the first fix wave that
     is `todo`/`blocked`/`in-progress`; every earlier fix wave must be `approved`.
3. **Re-run of a `blocked`/`in-progress` wave:** read its log section and `git status`.
   Units that reported `DONE` and whose files are present keep their work: don't
   re-dispatch them. Re-dispatch only the others, telling each implementer that its
   owned files may already hold partial work from the earlier attempt (continue from
   it). For `NEEDS_FILE` units, the user must first have changed the plan (owned files)
   or tell you how to proceed.
4. Set the wave `in-progress`. Build one brief per unit as the skill says, and
   dispatch one `sdlc-implementer` agent per unit **all in one message**.
5. Handle the reports and run the post-wave check exactly as the skill says (blocked
   on `NEEDS_FILE`; `ENVIRONMENT` blocks without using the retry; one retry per unit
   on `RED`; never patch code yourself). Whenever
   you stop, set the wave `blocked` with the reason in notes and record which units
   are `DONE` in `05-implementation.md` (commit nothing but `05-implementation.md` and
   `state.md`, as `sdlc(<slug>): wave N blocked`).
6. Ownership check: `git status --porcelain -uall`; every changed path must be an owned
   file of a unit in this wave, under `docs/sdlc/<slug>/`, or matches `generated` (not
   committed unless owned). Anything else → wave
   `blocked` as in step 5, listing the paths; don't commit or revert them.
7. On success: append the wave log to `05-implementation.md`; set the wave
   `awaiting-approval`; commit the owned files, `05-implementation.md` and `state.md`
   as `sdlc(<slug>): wave N - WU-a, WU-b` (fix: `fix wave N - WU-F1, …`).
8. Report: units done, test/analyze results, commit sha, and next command
   `/sdlc-approve <slug>`. (When the last fix wave of a round is approved,
   `/sdlc-approve` sets impl-review back to `todo` so it runs again.)
