# claude-sdlc

A gated SDLC workflow for [Claude Code](https://code.claude.com), packaged as a plugin:
9 slash commands, 8 skills and 6 subagents that take a feature from research to a tested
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
| `/sdlc-status` | where each feature stands and the next command |

As a plugin the commands are also available fully qualified, e.g. `/sdlc:sdlc-status`.

On first use in a repo, `/sdlc-research` proposes a `## SDLC` section for the repo's
`CLAUDE.md` (default branch, test/analyze/format commands, conventions) — see
`skills/sdlc-core/templates/claude-md-sdlc-section.md`.

## Layout

```
.claude-plugin/   plugin.json, marketplace.json
commands/         the 9 /sdlc-* commands
skills/           sdlc-core (shared rules + templates) and one guide per stage
agents/           researcher, planner, plan-reviewer, implementer, impl-reviewer, tester
tools/            validate.py (structural checks), smoke.sh (headless gate tests)
docs/design.md    design spec
```

## Development

```
python tools/validate.py          # frontmatter, cross-references, read-only reviewers
bash tools/smoke.sh <scratch-dir> # runs claude -p against a throwaway repo (uses API calls)
```

## License

MIT
