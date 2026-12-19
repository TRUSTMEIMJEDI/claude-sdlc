---
name: sdlc-plan-guide
description: Method and format for the SDLC plan stage — splitting a framed feature into work units with owned files and grouping them into parallel waves; also the format for fix units. Use only when an sdlc- command invokes it.
---

# Plan stage

Goal: a plan that parallel implementer agents can execute without talking to each
other or to the user. Each unit is done by one agent that sees only that unit's block
and the ACs it serves, so the block must carry every decision it needs.

## Work unit

```
### WU-3: <title>
Wave: 2 · Depends on: WU-1 · Serves: AC-2, AC-4
Owned files: lib/feature/x.dart (modify), test/feature/x_test.dart (create)
Interfaces: <names, signatures, types this unit produces or consumes from other units>
Tests first:
- <test name> — <what it asserts, with concrete values>
Done when: <observable result, incl. which tests pass>
Notes: <pattern to follow (file), pitfalls>
```

Sizing: one unit = one coherent change a single agent can make and test in one go —
typically 1–4 product files plus their tests. Split larger ones; fold trivial setup
into the unit that needs it.

## Strategy

Pick one strategy for the plan and name it in `## Approach`, with one line on why.

| Strategy | When it fits | Shape |
|---|---|---|
| `single` | Most features: the change has no part that could be built on its own. | One unit owning the whole plan. |
| `contract-first` | The change crosses a seam: an interface and its implementations, an API and its client, a type and its consumers. | Wave 1 defines the seam (the interface, the types, the client signature). Wave 2 builds each side in parallel against it. |
| `layer` | The repo is layered or multi-module and the change touches several layers that only meet through existing contracts. | Units follow the layers or modules research found; each owns whole folders, not scattered files. |
| `vertical-slice` | The feature holds several independent use cases or screens. | One unit per use case, end to end. |

Split only where parallel work really exists; never invent units to fill a wave. A
`single` plan is a good plan, and still goes through the same stages.

If the repo has a `.codegraph/` directory, find the seams with
`codegraph explore "<symbols or question>"` (Bash) before grepping.

## Wave rules

1. A unit's wave is one more than the highest wave among its dependencies (no
   dependencies → wave 1).
2. Units in the same wave have **disjoint owned files**. Check every pair.
3. A shared file (router, DI setup, l10n/arb files, barrel exports, pubspec) is owned by
   exactly one unit per wave. If several units need it, give the edits to one unit, or
   make a small unit for it in a later wave.
4. Dependencies only point to earlier waves; no cycles.
5. Every non-dropped AC is served by at least one unit; every unit serves at least one
   AC (or is marked `Serves: infrastructure for WU-n`).
6. A unit that changes an interface lists every consumer, and those consumers depend on
   it.
7. Prefer fewer, fuller waves; don't add a wave just to separate unrelated units.
8. At most 3 units in a wave. A plan that needs more is two features: say so in your
   reply instead of writing the fourth unit.

## Plan check

Rules 1–6 and 8 are checked by a script, so nobody has to compare file lists by eye:

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-plan.mjs" docs/sdlc/<slug>
```

It reads `03-plan.md` and `02-frame.md` and prints `OK: …` or one `FAIL: …` line per
problem (missing fields, duplicate ids, unknown or circular dependencies, a dependency
in the same or a later wave, a file owned twice in one wave, more than 3 units in a
wave, an AC nobody serves, a waves table that disagrees with the units, a `modify`
file that does not exist, a `create` file that does). `WARN:` lines are advice. Run it
before you finish and fix every `FAIL`. If `${CLAUDE_PLUGIN_ROOT}` does not resolve, the
script is `scripts/check-plan.mjs` in the plugin's root, two folders above this
skill's. If `node` is not installed, check the same rules by hand, listing each wave's
owned files.

## Output: `03-plan.md`

```
# Plan: <title>
Date: YYYY-MM-DD · Feature: <slug> · Frame: 02-frame.md
ACs covered: AC-1 … AC-n

## Approach
Strategy: <single | contract-first | layer | vertical-slice> — <one line: why>
<3–6 lines: the shape of the solution, key decisions, what is reused>

## Units
### WU-1: …

## Waves
| wave | units |
|---|---|

## AC coverage
| AC | units |
|---|---|
```

## Revising after review

Read `04-plan-review.md`. Address every blocking finding: change the plan, or, if it
should stand, say so in your reply (the command appends your responses to
`04-plan-review.md` under `## Author responses, loop <n>`). Never write responses or
arguments into `03-plan.md`: the next reviewer reads the plan and must judge it on its
own. Non-blocking findings: apply if cheap, otherwise mention them in your reply.

If told that some waves are committed, keep those units unchanged and mark their
titles `(committed)`; put new or changed work in new units in later waves.

## Fix units (after impl-review `revise`)

Append a `## Fix units` section (or extend it) with units `WU-F1`, `WU-F2`, … in the
same format. `Serves:` names the finding titles from `06-impl-review.md` (and ACs). The
same wave rules apply among fix units; their waves are named `fix-wave-1`, … and
continue numbering across fix rounds. Do not edit approved units.

Fix units come from the latest loop's `[blocking]` findings, minus those listed under
`## Settled findings`. Non-blocking findings get a unit only when the fix is trivial
and sits in a file a fix unit already owns.

**Rebutting a finding.** If, after reading the code, you believe a blocking finding is
wrong, don't write a unit for it: rebut it in your reply, once, with a technical
justification that names the code (`file:line`) proving it. The command has a reviewer
check the rebuttal; if the reviewer re-asserts the finding, the user decides. You may
not rebut:
- a finding under `## From test stage` (a failing test is a fact);
- a finding that `## Author responses` shows was already rebutted in an earlier loop.

Reply format for each rebuttal: `REBUT <finding title> — <justification>`.
