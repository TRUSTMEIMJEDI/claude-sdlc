---
name: sdlc-research-guide
description: Method and output format for the SDLC research stage (what to investigate, how to write 01-research.md, how to propose the repo's SDLC config). Use only when an sdlc- command invokes it.
---

# Research stage

Goal: before anyone frames or plans, know how the relevant part of the codebase works
today, what constrains the change, and what is still unknown. Research describes; it
does not design the solution or decide scope.

## What to investigate

1. The request, restated in one paragraph.
2. Entry points: the screens, commands, routes or APIs the feature touches. Follow them
   into models, services, state management, persistence and tests.
3. Patterns to reuse: how similar features are built here (naming, folder layout, state
   handling, localization, theming, tests). Point to one concrete example file per
   area the feature touches. Where the repo has none, write
   `no exemplar found — the planner must decide` and list it under Risks; a guessed
   pattern sends every later stage the wrong way.
4. Constraints: platform targets, dependencies and versions, data migrations, existing
   tests that will break, conventions from `CLAUDE.md` / rule files.
5. Risks: what could go wrong or is expensive (data loss, migrations, platform
   differences, performance, accessibility).
6. Open questions only the user can answer (who it's for, behaviour choices, scope).
   Each with why the answer matters.
7. External facts only when the code can't answer them (a package's API, a platform
   limit); cite the URL.

Read code; don't guess. Every claim about the code names the file (and line when
useful). If the repo has a `.codegraph/` directory, start with
`codegraph explore "<symbols or question>"` (Bash): it returns the relevant source and
the call paths in one call. Without one, use grep and reading; never index a repo
yourself (that is the user's `/codegraph-init`).

## Output: `01-research.md`

```
# Research: <title>
Date: YYYY-MM-DD · Feature: <slug>

## Request
## Current state
- `path/to/file` — what it does for this feature (one line each)
## Patterns to reuse
## Constraints
## Risks
## Open questions
1. <question> — why it matters
## Suggested scope
<smallest version that delivers the request; what could be left out>
```

Keep it under ~150 lines. No solution design, no work units.

## Proposing the `## SDLC` config

If the repo's `CLAUDE.md` has no `## SDLC` section, detect the stack from manifest
files (`pubspec.yaml`, `package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, …) and
CI config, and fill in every key of the core template
(`sdlc-core/templates/claude-md-sdlc-section.md`) with commands that work in this repo.
Verify `default_branch` with `git symbolic-ref refs/remotes/origin/HEAD` or, failing
that, the branch the user started on. Point `conventions` at the repo's existing rule
files. Return the section text; the command shows it to the user before writing it.
