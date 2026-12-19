---
name: sdlc-core
description: Shared rules of the SDLC workflow (feature slug, preflight, state.md, prerequisites, gates, stale and loop rules, commits, findings format, repo config). Use only when an sdlc- command invokes it.
---

# SDLC core rules

Every `sdlc-` command follows these rules. They are binding; a command's own text
adds to them, never overrides them. Do not start Superpowers brainstorming or
writing-plans flows inside this workflow — the stage skills replace them.

Names in these files are written without a namespace. Installed as the `sdlc` plugin,
Claude Code lists them with a `sdlc:` prefix (skill `sdlc:sdlc-core`, agent type
`sdlc:sdlc-planner`, command `/sdlc:sdlc-plan`); use the listed name when loading a
skill or dispatching an agent.

## Pipeline

research → frame → plan → plan-review → wave-1 … wave-N → impl-review
(→ fix-wave-1 … → impl-review again) → test → done

Per feature, all files live in `docs/sdlc/<slug>/` in the repo:

| file | written by |
|---|---|
| `state.md` | every command |
| `01-research.md` | `/sdlc-research` |
| `02-frame.md` | `/sdlc-frame` |
| `03-plan.md` | `/sdlc-plan` (and `/sdlc-implement --fix` appends fix units) |
| `04-plan-review.md` | `/sdlc-plan-review` |
| `05-implementation.md` | `/sdlc-implement` |
| `06-impl-review.md` | `/sdlc-impl-review` |
| `07-test-report.md` | `/sdlc-test` |

## Slug

Lowercase; every run of non-alphanumeric characters becomes one `-`; trim leading and
trailing `-`; at most 40 characters (cut at a `-`). `Sleep Timer!` → `sleep-timer`.
Use the same slug for the folder, the branch `sdlc/<slug>` and commit scopes.

## Feature resolution (when a command takes `[slug]`)

First remove flags (words starting with `--`, e.g. `--fix`) from the arguments; what
remains is the slug argument.

Features live on their branches, so discover them from git, not only from the current
checkout: every branch `sdlc/<slug>` is a feature; read its state with
`git show sdlc/<slug>:docs/sdlc/<slug>/state.md` (use the working copy for the branch
that is checked out). Active = `feature: active`.

1. Slug argument given → normalize it with the slug rule; branch `sdlc/<slug>` must
   exist (else list features and stop).
2. No argument → if the current branch is `sdlc/<slug>`, use that feature. Otherwise,
   exactly one active feature → use it. Otherwise list them (or say there are none) and
   stop.

## Branch match

A writing command works only on its feature's branch. If the current branch is not
`sdlc/<slug>`, stop and print `git switch sdlc/<slug>` as the fix (preflight step 2).

## Repo config

Read the `## SDLC` section of the repo-root `CLAUDE.md` (format:
`templates/claude-md-sdlc-section.md` next to this file). Keys: `default_branch`,
`test`, `test_single` (with a `{file}` placeholder), `analyze`, `format`, `run`,
`conventions`, and optional `generated` (comma-separated paths/globs that tooling
regenerates). Never guess a command that the section doesn't give. If the section is
missing, every command except `/sdlc-research` and `/sdlc-status` stops and says to run
`/sdlc-research`, which proposes it.

## Preflight (before any command that writes)

Run in order; on the first failure print what's wrong and the exact fix, then stop:

1. Inside a git repo (`git rev-parse --show-toplevel`); work from its root.
2. Current branch is `sdlc/<slug>` (so never `default_branch`). Fix:
   `git switch sdlc/<slug>`. (`/sdlc-research` for a new feature is exempt: it creates
   the branch. `/sdlc-status` writes nothing.)
3. Working tree clean (`git status --porcelain -uall`) apart from:
   - `docs/sdlc/<slug>/`;
   - when re-running a wave or fix-wave that is `in-progress` or `blocked`: that wave's
     owned files (this is the unfinished work of that wave);
   - when re-running a `blocked`/`in-progress` test stage: test files;
   - paths matching `generated`.
   Name any other path. Fix: the user commits or stashes it. Never stash, reset,
   checkout or delete files yourself.

## state.md

Format: `templates/state.md`. One row per stage, in pipeline order; wave rows
(`wave-1`…) are added by `/sdlc-plan-review` when its verdict is pass, fix-wave rows
by `/sdlc-implement --fix`. Columns: `stage | status | date | loops | notes`.
Dates are `YYYY-MM-DD`. The `feature:` line is `active` or `done`.

Statuses: `todo`, `in-progress`, `awaiting-approval`, `approved`, `done`, `revise`,
`blocked`, `stale`.

Set a stage `in-progress` when its command starts working and write the final status
when it ends. A command that stops early leaves `blocked` with the reason in `notes`.
A stage found `in-progress` when a command starts was interrupted: treat it exactly
like `blocked` (its own command re-runs it; nothing else may skip past it).

## Prerequisites

A command refuses to run unless these hold, and names the command to run instead:

| command | requires |
|---|---|
| `/sdlc-research` | none (re-run allowed: applies the stale rule) |
| `/sdlc-frame` | research `done` |
| `/sdlc-plan` | frame `approved`; when re-run after review, plan-review `revise`/`blocked` or user asked |
| `/sdlc-plan-review` | plan `done` |
| `/sdlc-implement` | plan-review `approved`; no stage `awaiting-approval`; every wave before the chosen one `approved` |
| `/sdlc-implement --fix` | impl-review `revise`/`blocked` (or a fix wave still `todo`/`blocked`/`in-progress`); no stage `awaiting-approval`; every fix wave before the chosen one `approved` |
| `/sdlc-impl-review` | every wave and fix-wave `approved`; impl-review `todo`/`stale`/`blocked`/`in-progress` |
| `/sdlc-test` | impl-review `approved` |
| `/sdlc-approve` | exactly one stage `awaiting-approval`; its stage file has no uncommitted changes |

`stale` never satisfies a prerequisite. `blocked` must be resolved by re-running that
stage's command after the user fixes the cause.

**Next command** (used by `/sdlc-status` and every report): if a stage is
`awaiting-approval` → `/sdlc-approve <slug>`. Else take the first stage (in table order)
that is not `approved`/`done`: plan-review `revise`/`blocked` → `/sdlc-plan <slug>`;
impl-review `revise`/`blocked`, or any fix-wave not approved → `/sdlc-implement <slug>
--fix`; anything else → that stage's own command with `<slug>`. Always print the slug.

## Gates

Gate stages end in `awaiting-approval`: frame; plan-review (on pass); each wave and
fix-wave; impl-review (on pass); test (on pass). Only `/sdlc-approve` moves a gate
stage to `approved` (test → `done`, and `feature: done`; the last fix wave of a round also resets impl-review to `todo`). Running the next command is
never approval. Never mark a gate approved because the user said so in chat — tell
them to run `/sdlc-approve`.

## Stale rule

Applies only when the user re-runs **research, frame or plan** after it was already
completed (their output changed). Then every later stage whose status is not `todo`
becomes `stale` (notes: `input changed YYYY-MM-DD`) — **except** wave and fix-wave rows
whose commit exists (`git log --grep "sdlc(<slug>): wave N"` / `fix wave N`): committed
waves stay `approved`. Re-running a review inside a revise loop, re-running a blocked
or interrupted stage, and running fix waves never stale anything.

Re-planning after waves were committed: the planner keeps committed units unchanged
and marked `(committed)`, and puts all new or changed work in new units in later waves.

## Loop rule

Each `revise` verdict increments that review stage's `loops`. One loop = one review
followed by one revision or fix round. When a review would set `revise` with `loops`
already 2, set `blocked` instead (still write and commit the review file) and stop:
summarize the remaining findings and ask the user how to proceed. If the user then
runs the revising command anyway (`/sdlc-plan` for plan-review, `/sdlc-implement --fix`
for impl-review), that is their override: reset `loops` to 0 with notes
`loop limit overridden YYYY-MM-DD` and proceed as for `revise`.

## Commits

- Stage file: `git add -- <paths>` then `git commit -m "sdlc(<slug>): <stage>" -- <paths>`
  (paths = the stage file and `state.md`). Never `git add -A`.
- Wave: `sdlc(<slug>): wave N - WU-a, WU-b` (fix wave: `fix wave N - WU-F1, …`), with the
  code, `05-implementation.md` and `state.md`.
- Tests added in the test stage: `sdlc(<slug>): test coverage`.
- Approval: `sdlc(<slug>): approve <stage>` with `state.md` only.
- Paths matching `generated` never block a stage and are committed only when a unit
  lists them as owned files; otherwise leave them uncommitted and mention them.
- Never push, merge, rebase or amend. Use the user's git identity; add the session's
  co-author trailer if one is configured.

## Findings format (both reviews)

```
### [blocking|major|minor] <short title>
Where: <file:line, unit id, or AC id>
Why: <what goes wrong, concretely>
Suggested fix: <one or two lines>
```

Last line of the review file: `Verdict: pass` (no blocking or major findings) or
`Verdict: revise`.

## Reporting

Every command ends by printing: what it did (one or two lines), the stage file path,
the stage's new status, and the next command to run. Then stop. Never continue into the
next stage on your own.
