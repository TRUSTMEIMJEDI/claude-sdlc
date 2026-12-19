#!/usr/bin/env bash
# Headless gate smoke test for the sdlc- commands.
# Usage: bash tools/smoke.sh <scratch-dir>   (loads this repo as a plugin via --plugin-dir)
set -u
PLUGIN_DIR="$(cd "$(dirname "$0")/.." && pwd)"
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL="*"
WORK="${1:?usage: smoke.sh <scratch-dir>}/sdlc-smoke"
rm -rf "$WORK"; mkdir -p "$WORK"; cd "$WORK" || exit 2
LOG="$WORK/../sdlc-smoke-logs"; rm -rf "$LOG"; mkdir -p "$LOG"
FAILS=0

state() { # state <slug> <frame> <plan> [<plan-review>]
  mkdir -p "docs/sdlc/$1"
  cat > "docs/sdlc/$1/state.md" <<EOF
# SDLC state: $1

feature: active
title: $1 feature
branch: sdlc/$1
created: 2026-12-19

| stage | status | date | loops | notes |
|---|---|---|---|---|
| research | done | 2026-12-19 | 0 | |
| frame | $2 | 2026-12-19 | 0 | |
| plan | $3 | 2026-12-19 | 0 | |
| plan-review | ${4:-todo} | | 0 | |
| impl-review | todo | | 0 | |
| test | todo | | 0 | |
EOF
  printf '# Research: %s\n' "$1" > "docs/sdlc/$1/01-research.md"
  printf '# Frame: %s\n## Acceptance criteria\n- AC-1: x\n' "$1" > "docs/sdlc/$1/02-frame.md"
  printf '# Plan: %s\n' "$1" > "docs/sdlc/$1/03-plan.md"
}
commit_all() { git -c core.autocrlf=false add -A >/dev/null 2>&1 && git commit -qm "$1"; }
run() { # run <n> <prompt>
  claude -p "$2" --plugin-dir "$PLUGIN_DIR" --permission-mode acceptEdits \
    --allowedTools "Bash(git:*)" "Bash(ls:*)" "Bash(cat:*)" "Bash(node:*)" "Read" "Glob" "Grep" "Skill" "Edit" "Write" \
    > "$LOG/case-$1.txt" 2>&1
}
check() { # check <n> <description> <condition...>
  if "${@:3}"; then echo "PASS $1 — $2"; else echo "FAIL $1 — $2 (log: $LOG/case-$1.txt)"; FAILS=$((FAILS+1)); fi
}
head_is() { [ "$(git rev-parse HEAD)" = "$1" ]; }
out_has() { grep -qiE "$2" "$LOG/case-$1.txt"; }

git init -q -b main
git config user.email smoke@example.invalid; git config user.name smoke
cat > CLAUDE.md <<'EOF'
# Smoke repo

## SDLC

- default_branch: main
- test: echo no-tests
- test_single: echo no-tests {file}
- analyze: echo no-issues
- format: echo no-format
- run: echo no-run
- conventions: none
EOF
state demo approved done
state other approved done
commit_all "init"
git branch sdlc/demo; git branch sdlc/other

# 1: status with two active features lists both, changes nothing
H=$(git rev-parse HEAD)
run 1 "/sdlc-status"
check 1 "status lists both features" bash -c "grep -q demo '$LOG/case-1.txt' && grep -q other '$LOG/case-1.txt'"
check 1b "status made no commit" head_is "$H"

# 2: plan on main refuses
run 2 "/sdlc-plan demo"
check 2 "refuses on default branch" out_has 2 "default branch|on main|git switch"
check 2b "no commit on main" head_is "$H"

# 3: dirty tree refuses, naming the stray file
git switch -q sdlc/demo
echo stray > stray.txt
H=$(git rev-parse HEAD)
run 3 "/sdlc-plan demo"
check 3 "refuses on dirty tree naming stray.txt" out_has 3 "stray\.txt"
check 3b "no commit, stray file kept" bash -c "[ \"\$(git rev-parse HEAD)\" = '$H' ] && [ -f stray.txt ]"
rm stray.txt

# 4: stale plan blocks plan-review
state demo approved stale; commit_all "plan stale"
H=$(git rev-parse HEAD)
run 4 "/sdlc-plan-review demo"
check 4 "plan-review refuses on stale plan" out_has 4 "stale"
check 4b "no commit" head_is "$H"

# 5: approve a frame awaiting approval
state demo awaiting-approval todo; commit_all "frame awaiting"
H=$(git rev-parse HEAD)
run 5 "/sdlc-approve demo"
check 5 "frame approved in state.md" bash -c "grep -qE '^\| frame \| approved' docs/sdlc/demo/state.md"
check 5b "exactly one new commit" bash -c "[ \"\$(git rev-list --count $H..HEAD)\" = 1 ]"

echo "fails: $FAILS"
exit $FAILS
