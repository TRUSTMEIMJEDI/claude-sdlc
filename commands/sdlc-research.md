---
description: SDLC stage 1 — research a feature in the codebase, create its branch and state
argument-hint: "<feature description> (or <feature-slug> to re-run)"
---

Load the `sdlc-core` and `sdlc-research-guide` skills with the Skill tool and follow them.

Request: `$ARGUMENTS`

1. **Repo and config.** Find the repo root. If `$ARGUMENTS` is empty, ask for a feature
   description and stop. Check the working tree is clean (`git status --porcelain
   -uall`) before writing anything; if not, name the paths and stop. If `$ARGUMENTS`
   normalized with the slug rule matches an existing branch `sdlc/<slug>`, this is a
   re-run: go to step 2. If `CLAUDE.md` has no `## SDLC` section: dispatch the
   `sdlc-researcher` agent to propose one, show the proposed section to the user, and
   wait for them to confirm or correct it (end your turn; do not continue on your own).
   Once confirmed, append it to `CLAUDE.md` (create the file if
   missing) without committing it; it is committed with the research commit on the
   feature branch (step 6).
2. **Slug and branch.**
   - Re-run (branch `sdlc/<slug>` exists): `git switch sdlc/<slug>` (tree is clean),
     keep the existing `state.md`, apply the stale rule to every later stage, and reuse
     the request recorded in `01-research.md` plus anything new the user said.
   - New feature: if the request is at most 5 words, the slug is the slug rule applied
     to it verbatim; otherwise derive a short title (≤ 5 words) and apply the slug rule
     to that. If `sdlc/<slug>` exists, say so and stop. Then
     `git switch -c sdlc/<slug> <default_branch>` (the uncommitted `CLAUDE.md` section,
     if any, comes along).
3. **State.** New feature only: create `docs/sdlc/<slug>/state.md` from the core
   template (fill slug, title, branch, today's date). In both cases set research
   `in-progress`.
4. **Research.** Dispatch the `sdlc-researcher` agent with: the full request, the repo
   root, the `## SDLC` section, and the output path `docs/sdlc/<slug>/01-research.md`.
5. **Check.** Read the file; it must have every section of the skill's format. If one is
   missing, send the agent back once to fill it.
6. **Finish.** Set research `done`, commit `01-research.md`, `state.md` (and
   `CLAUDE.md` if changed in step 1) as `sdlc(<slug>): research`.
7. **Report.** Per core Reporting: the top findings, the open questions (numbered), and
   next command `/sdlc-frame <slug>`.
