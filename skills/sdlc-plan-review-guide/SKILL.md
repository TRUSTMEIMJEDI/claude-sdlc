---
name: sdlc-plan-review-guide
description: Checklist and grading for the SDLC plan review (an independent read of 03-plan.md against the frame and the code). Use only when an sdlc- command invokes it.
---

# Plan review

You review a plan you did not write, from files only. Assume the author was capable
and rushed. Your job is to find what would make parallel implementers fail, collide, or
build the wrong thing — not to restyle the plan.

## Checklist

1. **AC coverage.** Every non-dropped AC in `02-frame.md` is served by a unit, and the
   unit's tests-first would actually demonstrate it. An AC "covered" only by a unit
   that doesn't test it is a finding.
2. **Scope.** Nothing outside the frame's scope boundaries or goals; nothing listed as a
   non-goal.
3. **Wave rules** (from the plan skill, `sdlc-plan-guide`). Run the plan check and
   report every `FAIL` line as a blocking finding:
   `node "${CLAUDE_PLUGIN_ROOT}/scripts/check-plan.mjs" docs/sdlc/<slug>`
   (if `${CLAUDE_PLUGIN_ROOT}` does not resolve: `scripts/check-plan.mjs` in the
   plugin's root; without `node`, recompute each wave's owned files by hand). The
   script cannot see a shared file hidden behind two different paths, or a dependency
   the plan forgot to declare: look for those yourself.
4. **Files are real.** Every `modify` file exists; every `create` file doesn't; paths
   follow the repo's layout and conventions.
5. **Interfaces.** Where one unit consumes what another produces, names and types match
   across both blocks. A consumer in the same wave as its producer is a blocking
   finding.
6. **Testability.** Tests-first are concrete (names, inputs, expected values) and would
   fail before the change. "Add tests" without content is a finding.
7. **Self-sufficiency.** Could an agent that sees only this unit block and its ACs do the
   work without guessing a decision that matters? Name the missing decision.
8. **Size and split.** Units too big for one agent, or trivially small ones that
   should be folded. The named strategy fits the change: units invented where no
   parallel work exists, or a seam that two units build against without a unit in an
   earlier wave defining it, are findings.
9. **Risks from research** that no unit addresses (migrations, platform differences,
   data loss).

## Grading

- `blocking`: implementers would collide, build something wrong, be unable to finish,
  or produce work that is likely to be redone (file overlap in a wave, missing AC,
  wrong dependency, non-existent file, untestable unit, missing error state,
  mismatched interface).
- `non-blocking`: clarity or polish.

Use the findings format, its rules and the `Verdict:` line from `sdlc-core`. A decision
only the user can make, which the frame and research leave open, is a `[question]`.
Don't pad: no findings is a valid result. Don't rewrite the plan.
