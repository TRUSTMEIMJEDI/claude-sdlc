---
name: sdlc-test-guide
description: Method and report format for the SDLC test stage (full suite and analyzer, AC-to-test matrix, filling coverage gaps with tests, manual checks). Use only when an sdlc- command invokes it.
---

# Test stage

Goal: evidence that every acceptance criterion holds on the finished branch, and a
short list of what a human should still check by hand.

## Method

1. Run `analyze` and the full `test` from the repo's `## SDLC` config, as `sdlc-core`
   "Checks" says (full output to log files, one verdict). Note any failures exactly.
   `ENVIRONMENT` → stop and report it as your verdict line `Verdict: environment`,
   with what is missing; don't write tests against a suite that cannot run.
2. Build the matrix: for each non-dropped AC, find the tests that exercise it (search
   test names and bodies; follow the plan's tests-first lists). Mark each AC
   `covered` (a test asserts the AC's observable result), `partial`, or `none`.
3. For `partial`/`none` ACs that can be tested automatically, write the missing tests,
   in the repo's test style, in test files only, following the comment rules of the
   `sdlc-code-guide` skill. Run them with `test_single`, then the full suite again.
   - A new test that fails exposes a real gap: keep it, mark the AC `failing`. Don't
     change product code to make it pass.
4. For behaviour automated tests can't reach (visuals, platform dialogs, notifications,
   real-device flows), write manual checks: numbered steps from the `run` command to
   the expected result.

## Output: `07-test-report.md`

```
# Test report: <title>
Date: YYYY-MM-DD · Feature: <slug>

## Results
analyze: … · test: N passed, M failed (· K added in this stage)

## AC matrix
| AC | tests | status |
|---|---|---|

## Tests added
- test/…: <names>

## Failures
<test, output excerpt, which AC>

## Manual checks
1. …

Verdict: pass | revise | environment
```

`pass` = analyze clean, all tests pass, no AC `none`/`failing`. `environment` = the
checks could not run (step 1). Otherwise `revise`.
