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

## Output: `03-plan.md`

```
# Plan: <title>
Date: YYYY-MM-DD · Feature: <slug> · Frame: 02-frame.md
ACs covered: AC-1 … AC-n

## Approach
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

Read `04-plan-review.md`. Address every blocking and major finding: change the plan,
or, if it should stand, say so in your reply (the command appends your responses to
`04-plan-review.md` under `## Author responses, loop <n>`). Never write responses or
arguments into `03-plan.md`: the next reviewer reads the plan and must judge it on its
own. Minor findings: apply if cheap, otherwise mention them in your reply.

If told that some waves are committed, keep those units unchanged and mark their
titles `(committed)`; put new or changed work in new units in later waves.

## Fix units (after impl-review `revise`)

Append a `## Fix units` section (or extend it) with units `WU-F1`, `WU-F2`, … in the
same format. `Serves:` names the finding titles from `06-impl-review.md` (and ACs). The
same wave rules apply among fix units; their waves are named `fix-wave-1`, … and
continue numbering across fix rounds. Do not edit approved units.
