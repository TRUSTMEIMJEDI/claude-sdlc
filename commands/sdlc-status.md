---
description: SDLC — show where each feature stands and the next command to run
argument-hint: "[feature-slug]"
---

Load the `sdlc-core` skill with the Skill tool and follow its rules. This command is
read-only: it never writes, commits or changes branches.

Argument: `$ARGUMENTS` (optional feature slug).

1. Find the repo root. Discover features as core "Feature resolution" says: every
   branch `sdlc/<slug>`, reading its `state.md` with
   `git show sdlc/<slug>:docs/sdlc/<slug>/state.md` (working copy for the checked-out
   branch). No such branches → say no SDLC features exist yet and that
   `/sdlc-research <feature description>` starts one. Stop.
2. No argument: print one table
   `| feature | active/done | current stage | status | next command |`. The current
   stage and next command follow core "Next command" (an `awaiting-approval` row wins).
   Mark the feature whose branch is checked out; if another feature is meant, the next
   command is preceded by `git switch sdlc/<slug>`. If the `## SDLC` section is missing
   from `CLAUDE.md`, say so.
3. With a slug (normalized per the slug rule): print that feature's `state.md` table,
   then the next command and why (for `blocked`/`revise`/`stale`/`in-progress` rows,
   quote the notes; `in-progress` means an interrupted run that its command resumes).
