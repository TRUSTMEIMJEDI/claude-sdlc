# claude-sdlc

A gated SDLC workflow for [Claude Code](https://code.claude.com), packaged as a plugin:
9 slash commands, 10 skills and 6 subagents that take a feature from research to a tested
branch, with an explicit approval gate between stages.

```
research → frame → plan → plan-review → wave-1 … wave-N → impl-review
(→ fix waves → impl-review) → test → done
```

Each feature lives on its own branch `sdlc/<slug>` with its artifacts in
`docs/sdlc/<slug>/` (`state.md`, `01-research.md`, `02-frame.md`, `03-plan.md`, …).

## Install

```
/plugin marketplace add TRUSTMEIMJEDI/claude-sdlc
/plugin install sdlc@claude-sdlc
```

Or try it without installing: `claude --plugin-dir path/to/claude-sdlc`.

## Commands

| command | stage |
|---|---|
| `/sdlc-research <feature>` | 1 — research the codebase, create branch and state |
| `/sdlc-frame` | 2 — problem, scope, numbered acceptance criteria (with you) |
| `/sdlc-plan` | 3 — work units grouped into parallel waves |
| `/sdlc-plan-review` | 4 — independent plan review |
| `/sdlc-implement [--fix]` | 5 — implement the next wave in parallel, test-first |
| `/sdlc-impl-review` | 6 — independent review of the branch diff |
| `/sdlc-test` | 7 — full suite, AC-to-test matrix, gap tests, manual checks |
| `/sdlc-approve` | approve the stage waiting at a gate (the only way past one) |
| `/sdlc-approve --accept <reason>` | take a review's open findings as they are, with the reason on record |
| `/sdlc-status` | where each feature stands and the next command |

As a plugin the commands are also available fully qualified, e.g. `/sdlc:sdlc-status`.

Two extras:

- **Status row.** In a repo with `sdlc/<slug>` branches, a row above the prompt shows
  where the checked-out feature stands and the next command, e.g.
  `sdlc sleep-timer · wave-2 awaiting-approval  /sdlc-approve sleep-timer`. Pressing
  the command puts it in the prompt box; it never runs it, so a gate is still passed
  only by a command you send. `hide` removes the row for the session.
- **`/codegraph-init [--force]`** sets up [CodeGraph](https://github.com/colbymchenry/codegraph)
  for the repo you are in: installs the CLI if missing, wires it into Claude Code once
  per machine, indexes the repo and proves the index answers a real query. The research
  and plan stages use the index when a repo has one. Nothing is committed.

## Reviews

- Findings are `blocking` or `non-blocking`; a doubt the files cannot settle is a
  `question`, put to you instead of guessed at.
- A review that returns `revise` twice stops. You choose: another round, a re-plan, or
  `/sdlc-approve --accept <reason>`. A failing build or test suite is never accepted.
- The author of a fix round may rebut a finding once. An independent reviewer checks
  the rebuttal; if it is re-asserted, you decide whether it is fixed or dropped.
- The wave rules (no file owned twice in a wave, dependencies in earlier waves, at most
  3 units per wave, every acceptance criterion served) are checked by
  `scripts/check-plan.mjs`, not by eye. It needs `node`; without it the same rules are
  checked by hand.

On first use in a repo, `/sdlc-research` proposes a `## SDLC` section for the repo's
`CLAUDE.md` (default branch, test/analyze/format commands, conventions) — see
`skills/sdlc-core/templates/claude-md-sdlc-section.md`.

## Layout

```
.claude-plugin/   plugin.json, marketplace.json
commands/         the 9 /sdlc-* commands
skills/           sdlc-core (shared rules + templates), sdlc-code-guide (simplicity and
                  comment rules), one guide per stage, and codegraph-init
hooks/            the status row above the prompt (register.tsx, next-command.ts)
types/            the hooks module's state contract
agents/           researcher, planner, plan-reviewer, implementer, impl-reviewer, tester
scripts/          check-plan.mjs — run by the commands in your repo (plan check)
tools/            for working on the plugin and measuring it: validate.mjs, tokens.mjs,
                  gates.mjs, smoke.sh
tests/            node --test suite for scripts/ and tools/
docs/design.md    design spec
```

## Development

```
node tools/validate.mjs           # frontmatter, cross-references, read-only reviewers
node --test tests/                # the plan check, the validator and the measuring tools
claude plugin validate .          # the manifest and the hooks module, as the engine reads them
claude plugin test .              # the status row (hooks/register.test.tsx)
bash tools/smoke.sh <scratch-dir> # runs claude -p against a throwaway repo (uses API calls)
```

The scripts are plain Node (`.mjs`), with no dependencies and no build step. The
status row is a TypeScript hooks module that Claude Code loads as it is.

## Measuring a feature

Both tools are local: they read files and print a table, and send nothing anywhere.

```
node tools/tokens.mjs --repo <repo> --branch sdlc/<slug>   # tokens and lines written, per agent
node tools/gates.mjs <slug> --repo <repo>                  # how long each gate waited for approval
```

`tokens.mjs` reads Claude Code's session transcripts, whose format is internal and may
change between versions. `gates.mjs` needs only the feature branch's commits.

## License

MIT
