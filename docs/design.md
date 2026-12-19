# SDLC workflow (10xDevs-style) — design

Date: 2026-12-18 · Status: awaiting user approval

## Intent

A repeatable, user-level workflow for Claude Code that takes a feature through
**research → frame → plan → plan-review → implement → impl-review → test**, with the
plan split into **work units** grouped into **waves** (units in a wave run in parallel,
waves run in order). It must work in any repo (first user: a Flutter app),
keep every stage's output on disk so work can stop and resume across sessions, and
keep reviews independent of the author's reasoning.

## Goals

- One command per stage, typed by the user; each stage's method lives in one skill;
  isolated work is done by dedicated agents.
- Every stage reads the previous stage's file and writes its own; nothing important
  lives only in chat.
- Implementation runs wave by wave, one agent per work unit, test-first.
- The user approves at clear gates and can re-run any single stage.

## Non-goals

- No automatic merging, pushing or PR creation (the user's existing `/ship` covers that).
- No stack-specific logic baked into the user-level files (stack details come from the repo).
- Not a replacement for Superpowers; the two coexist.

## Anti-goals (failure even if it "works")

- Reviewers that rubber-stamp because they saw the author's reasoning.
- Parallel implementers editing the same file, or committing over each other.
- A pipeline that silently skips a gate or runs a stage on a missing/unapproved input.
- Stage files so long or templated nobody reads them.

## Constraints

- User-level: everything in `~/.claude/` (commands, skills, agents).
- Built-in `/plan` and `/review` exist → all commands use the `sdlc-` prefix.
- Superpowers is installed and its skills trigger eagerly → each SDLC skill's
  description says it is used only when an `sdlc-` command invokes it.
- Windows host (PowerShell + Git Bash); file paths in templates must be repo-relative.

## Approaches considered

- **A. Per-stage commands + skills + agents (chosen by the user).** Commands are thin
  entry points; skills hold each stage's method; agents do isolated work. Most files,
  but each stage is small and can be changed or re-run alone.
- B. Single `/sdlc` conductor command + orchestrator skill + agents. Enforces order,
  fewer things to remember; re-running one stage is clumsy and the skill grows large.
- C. Commands + agents only, instructions inline. Fewest files; method duplicated;
  drops the skills the user wants.

A was chosen; B's convenience is recovered by `/sdlc-status` (shows next step) and by
each command checking its prerequisites.

## Design

### Files (all under `~/.claude/`)

| Stage | Command (`commands/`) | Skill (`skills/<name>/SKILL.md`) | Agent (`agents/`) |
|---|---|---|---|
| — | `sdlc-status.md`, `sdlc-approve.md` | `sdlc-core` (shared conventions, state file, gates, branch rules) | — |
| Research | `sdlc-research.md` | `sdlc-research` | `sdlc-researcher` |
| Frame | `sdlc-frame.md` | `sdlc-frame` | — (main session, it's a conversation with the user) |
| Plan | `sdlc-plan.md` | `sdlc-plan` (work units + waves rules) | `sdlc-planner` |
| Plan review | `sdlc-plan-review.md` | `sdlc-plan-review` | `sdlc-plan-reviewer` |
| Implement | `sdlc-implement.md` | `sdlc-implement` | `sdlc-implementer` (one per unit) |
| Impl review | `sdlc-impl-review.md` | `sdlc-impl-review` | `sdlc-impl-reviewer` |
| Test | `sdlc-test.md` | `sdlc-test` | `sdlc-tester` |

Commands: parse `$ARGUMENTS` (feature slug, optional wave number), load `sdlc-core` and
the stage skill, check prerequisites, dispatch the agent, update state, report and stop.

### Per-feature artifacts (in the target repo)

`docs/sdlc/<feature-slug>/`:

```
state.md            stage table: status (todo/done/approved/blocked), date, notes
01-research.md      current code, constraints, risks, open questions
02-frame.md         problem, users, goals/non-goals, acceptance criteria (numbered AC-n), scope
03-plan.md          work units and waves
04-plan-review.md   findings + verdict
05-implementation.md  per-wave log: units, files changed, tests, commit sha
06-impl-review.md   findings + verdict
07-test-report.md   suite results, AC coverage matrix, manual checks
```

### Project specifics

Each repo's `CLAUDE.md` holds an `## SDLC` section: test, lint/analyze, format, run
commands and conventions. `/sdlc-research` checks for it; if missing, it detects the
stack and proposes the section for the user to approve (written once, then reused).

### Work units and waves (sdlc-plan skill)

Each unit: `WU-n`, goal, **owned files** (create/modify), depends-on, acceptance
criteria it serves (AC-n), tests to write first, done-definition.
Wave rules: a unit goes in the earliest wave after all its dependencies; units in the
same wave must have disjoint owned files; shared files (e.g. a router, l10n file) get
their own unit or are assigned to exactly one unit. Every AC maps to ≥1 unit.
A plan names one strategy (`single`, `contract-first`, `layer`, `vertical-slice`);
most features are a single unit, and a wave holds at most 3 units. The mechanical
rules are checked by `scripts/check-plan.mjs` (Node, no dependencies) wherever the
plan is written, reviewed or extended with fix units; without `node` they are checked
by hand.

### Gates (user approval required before the next stage runs)

1. After frame (user approves `02-frame.md`).
2. After plan-review passes (user approves the plan).
3. After each wave (user approves before the next wave).
4. After impl-review passes (before testing).

Approval is explicit: **`/sdlc-approve <feature>`** (one more command, no agent) records
the approval of the stage currently awaiting it in `state.md`, with date. Running the
next command does **not** count as approval. `state.md` records approvals; a command
refuses to run if its input stage isn't `approved`/`done` as required, and says which
command to run instead. A 5th gate closes the pipeline: approving `07-test-report.md`
marks the feature `done`.

**Re-running a stage** (builder call): redoing any stage marks every later stage
`stale`; a stale stage must be redone and re-approved, and a stale approval never
satisfies a prerequisite. Re-running an already-committed wave is not supported; use
the fix path instead.

### Branch and commits

`/sdlc-research` creates and checks out `sdlc/<feature-slug>`; every `sdlc-` command
refuses to run on the repo's default branch. `docs/sdlc/<feature>/` files are committed:
stage files from research/frame/plan/review stages get a `sdlc(<feature>): <stage>`
commit when the stage completes; wave commits include the updated
`05-implementation.md` and `state.md`. Nothing is pushed.

### Reviews

Reviewer agents get only file paths (frame, plan, diff range), never the conversation.
Findings are `blocking` / `non-blocking`, each with location and reason; a doubt the
files cannot settle is a `question`, answered by the user and then either blocking or
gone. Two levels, because the only decision a severity drives is whether the stage
stops. Verdict: `pass` (no blocking), `revise`. On `revise`, the command routes back
(plan-review → `/sdlc-plan` revision; impl-review → fix units via `/sdlc-implement --fix`).
After two revise loops on the same stage, stop and ask the user. One loop = one
review followed by one revision/fix round.

**Ways out of a stuck review.** Another round (the loop override), a re-plan, or
**accept**: `/sdlc-approve <slug> --accept <reason>` takes the open findings as they
are, records the reason in the review file and approves the stage. It is typed by the
user, so the rule that only `/sdlc-approve` passes a gate still holds. A failing plan
check, build or test suite is never accepted.

**Rebuttal.** In a fix round the planner may rebut a blocking finding once instead of
writing a unit for it. A fresh reviewer, given only the finding and the justification,
withdraws or re-asserts it. A re-asserted finding does not loop: the user decides
between fix and drop. Withdrawn and dropped findings are listed as settled and the
next impl-review is told not to raise them again — the one thing a reviewer is told
about earlier loops.

**Checks.** `analyze` and `test` runs write their full output to log files outside the
repo and get one verdict: `GREEN`, `RED` (the code is wrong) or `ENVIRONMENT` (the run
could not judge the code). `ENVIRONMENT` blocks the stage without using up a retry or
a loop. Impl-review runs the checks once before dispatching the reviewer: on `RED` no
reviewer is dispatched, on `GREEN` the reviewer reads the logs instead of running the
suite again.

**Code rules.** `sdlc-code-guide` holds the rules implementers write to and the
reviewer checks: reuse before writing, no dead or obsolete code, and comments that
resolve from the repository alone (no `WU-`/`AC-` ids in code — `docs/sdlc/` may not
survive the merge).

**Impl-review timing and fixes** (builder call): impl-review runs once, after all waves,
over the diff from the branch point. `--fix` appends fix units `WU-F1, WU-F2…` to
`03-plan.md` (same format, same owned-files/disjoint-wave rules, no new plan-review),
runs them as a fix wave with its own commit and gate, then impl-review runs again.

### Implementation

`/sdlc-implement <feature> [wave]` runs the next pending wave: dispatches one
`sdlc-implementer` per unit in parallel. Implementers work test-first, touch only their
owned files (asking via their report if they need another), and **do not commit**.
Implementers run **only their own unit's tests** (targeted test files) and report the
tests run and their results; analyzer and full suite run **only in the main session**
after the wave, so parallel agents don't contend for build state (builder call). The
main session then runs full test/analyze once, makes one commit per wave
(`sdlc(<feature>): wave N — WU-a, WU-b`), logs it in `05-implementation.md`, and stops at
the gate. No git worktrees.

**Wave failure** (builder call): if the post-wave check fails, the failing unit is sent
back to its implementer once with the failure output. If it still fails, or a unit needs
a file it doesn't own, the wave is marked `blocked` and the command stops for the user.
The main session never patches code itself.

### Test stage

`sdlc-tester` runs the full suite and analyzer, builds an AC → test matrix, writes
missing tests for uncovered ACs, and lists manual checks (with the repo's run command)
for things automated tests can't cover. Output: `07-test-report.md`.
Tests it adds are committed separately (`sdlc(<feature>): test coverage`). Failing tests
or an unmet AC route back to `/sdlc-implement --fix` (builder call). The feature is
`done` when the user approves the test report via `/sdlc-approve`.

### Coexistence with Superpowers

SDLC skills are described as "used only by sdlc- commands". Agents may follow
Superpowers' TDD and verification discipline but must not start brainstorming or
writing-plans flows.

## Left to the builder

- Exact wording of skills/agents/commands and templates, within the rules above.
- Agent tool lists (reviewers read-only; implementer/tester full), model defaults (inherit).
- `/sdlc-status` output format.

## Status row

A hooks module (`hooks/register.tsx`) draws one row above the prompt: the stage and
status of the feature on the checked-out branch, and the next command as a button that
fills the prompt box without running it. It reads `state.md` at session start and after
every turn. `hooks/next-command.ts` is the core skill's "Next command" rule in code;
the skill stays the rule, and a change there changes that file and its tests.

## Tooling

Scripts are plain Node `.mjs`: no dependencies, no build step, tests with `node --test`.
`scripts/` runs in the user's repo (the plan check); `tools/` is for working on the
plugin (`validate.mjs`, `smoke.sh`) and for measuring a feature locally (`tokens.mjs`
per agent from the session transcripts, `gates.mjs` from the branch's commit times).
Nothing is sent anywhere. The workflow is tracker-agnostic: no issue-tracker
integration is built in.

## Validation

Dry-run on a real repo with a small real feature: run all stages, confirm gates block,
waves don't collide on files, reviewers flag a planted issue, and resume works from
a fresh session.
