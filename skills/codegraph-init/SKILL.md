---
name: codegraph-init
description: "Bootstraps CodeGraph (https://github.com/colbymchenry/codegraph) in the repo you are currently in — a per-repo code-graph index that Claude queries through the `codegraph_explore` MCP tool (or `codegraph explore` on the command line) instead of grepping; the SDLC research and plan stages use it when a repo has one. Installs the CLI if missing, wires the MCP server into Claude Code once per machine, indexes THIS repo, and verifies the result with a real query. Re-runnable: on a repo that is already set up it verifies and repairs instead of re-indexing. Invoked explicitly via /codegraph-init — run it once in each repo you want indexed."
argument-hint: "[--force]  (--force = wipe and rebuild this repo's index; also overrides the unsupported-language refusal)"
disable-model-invocation: true
allowed-tools:
  - Bash
  - Read
---

# codegraph-init — per-repo CodeGraph bootstrap

Get CodeGraph working **in the repo the user is currently in**, and prove it works
before reporting success. Nothing is ever committed, and no file in the repo's
tracked tree is modified.

CodeGraph has **two scopes**, and conflating them is the main way this goes wrong:

| scope | command | frequency | touches |
|---|---|---|---|
| machine | `codegraph install` | once per developer | `~/.claude.json`, `~/.claude/CLAUDE.md`, `~/.claude/settings.json` |
| repo | `codegraph init` | once per repo | `<repo>/.codegraph/` |

Work through the steps in order. **Detect before acting** at every step — a re-run
on a healthy repo must be a fast, read-mostly ✓ report, not a re-index.

`--force` changes exactly two things: it rebuilds this repo's index from scratch
(Step 6) and it overrides the unsupported-language refusal (Step 5). It never
re-does the machine-level install.

## Step 0 — preflight

```bash
ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"
```

- **Not a git repo** (empty/non-zero) → **abort**: CodeGraph indexes a git
  working tree; there is nothing to index here.
- `ROOT` is `$HOME` or a filesystem root → **abort**. CodeGraph itself refuses
  these without `--force`, and indexing a home directory is never what the user
  meant.
- The user may have invoked this from a subdirectory. That is fine — everything
  below operates on `ROOT`. **Say so in the report** ("indexing the repo root
  `<ROOT>`, not the current directory") so it is never a surprise.

## Step 1 — the CLI

```bash
codegraph version
```

Missing → install it. This skill **does** install the CLI, because a per-repo
bootstrap that stops to ask is useless:

```bash
npm i -g @colbymchenry/codegraph
npm audit signatures
```

- npm failure (`EACCES`, a root-owned global prefix, no npm) → **abort** with the
  actual error and the fix: use a node version manager, or set a user-writable
  npm prefix. Never re-run with `sudo`.
- `npm audit signatures` failing is a **`⚠`**, not an abort — report it and
  continue.

Then check for a shadowed binary:

```bash
which -a codegraph      # Windows: where codegraph
```

More than one hit → **`⚠`**. CodeGraph's own installer warns about this: a
previous `curl | sh` install leaves `~/.local/bin/codegraph` earlier on `PATH`,
which keeps running its own pinned bundle so `codegraph version` disagrees with
what npm just installed. Fix in the report: `npm rm -g @colbymchenry/codegraph`
to keep the bundle, or remove the bundle with
`curl -fsSL https://raw.githubusercontent.com/colbymchenry/codegraph/main/install.sh | sh -s -- --uninstall`.

## Step 2 — machine-level wiring (once per developer)

Detect first — this is the same signal CodeGraph's own installer uses:

```bash
jq -e '.mcpServers.codegraph' ~/.claude.json >/dev/null 2>&1
```

**Not wired** → first-time install. `--target=claude` is **required**, not
cosmetic: `--yes` on its own means `--target=auto`, which configures *every*
detected agent (Cursor, Copilot, Gemini, Kiro…), and we only speak for Claude
Code here.

```bash
codegraph install --yes --target=claude --location=global
```

That writes the MCP entry to `~/.claude.json`, the `mcp__codegraph__*` auto-allow
into `~/.claude/settings.json` (**keep it** — it spares everyone a permission
prompt on a read-only tool), and a marker-fenced `## CodeGraph` block into
`~/.claude/CLAUDE.md`. We write none of those ourselves.

**Already wired** → repair with `--refresh` instead. It is undocumented but is
exactly right for a repair pass: it skips unconfigured targets, **never writes
permissions and never touches the prompt hook**, and restores a hand-deleted
`CLAUDE.md` block. Plain `install --yes` here would re-add the prompt hook that
Step 3 removed.

```bash
codegraph install --refresh --target=claude --location=global
```

## Step 3 — quiet defaults (first install only)

Three deliberate deviations from CodeGraph's defaults. Name each one in the final
report, with the command that undoes it. **Apply these only on a
first-time install** (Step 2 took the "not wired" branch). On a re-run, *report*
drift and leave it alone — a developer who deliberately re-enabled something
should not have that silently undone every time they bootstrap an unrelated repo.

**1. Telemetry off.**

```bash
codegraph telemetry off
```

*Why:* CodeGraph POSTs anonymous usage stats (random machine id, OS, connecting
agent name + version, command and language names — never code, paths, or queries)
to a third-party endpoint, **on by default**, documented only in its source. No
developer opted into that by running this skill. `codegraph telemetry on`
re-enables it. Note `install --yes` skips the telemetry question entirely rather
than answering it, so this call is what actually decides.

**2. The `UserPromptSubmit` prompt hook, removed — and kept out.**

*Why:* `install --yes` forces on a hook that runs `codegraph prompt-hook` on
every prompt shaped like how/where/trace/impact, in **every repo on the machine**
— including the majority with no `.codegraph/` index. It is a per-prompt tax for
a benefit the `CLAUDE.md` block already delivers. There is **no flag to decline
it**.

Removing it from `~/.claude/settings.json` is not enough on its own: the next
`codegraph upgrade` runs a self-heal that silently puts it back. So do both.

- Prune the hook from `~/.claude/settings.json`. Match a `command` string
  *containing* `codegraph prompt-hook` or `codegraph.cmd prompt-hook` under
  `hooks.UserPromptSubmit[].hooks[]`. Prune upward: drop the command object; if
  its group's `hooks` array is now empty drop the group; if `UserPromptSubmit` is
  now empty drop the key; if `hooks` is now `{}` drop that too.
- Set the env kill-switch in the **same file**, so it survives an upgrade:

  ```json
  { "env": { "CODEGRAPH_NO_PROMPT_HOOK": "1" } }
  ```

  Merge into any existing `env` block; do not clobber it.

**3. `.codegraph/` ignored per-developer, not per-repo** — see Step 4.

Edit `~/.claude/settings.json` by parsing it and writing it back whole, to a temp
file first and then over the original — with `jq`, or with `node -e` where `jq` is
not installed (Step 2's check works the same way). Never splice text by hand. It is
the user's live Claude Code config: if the edit fails, leave the file untouched and
report it.

## Step 4 — keep `git status` clean (every run)

`codegraph init` writes `.codegraph/.gitignore` containing `*` and `!.gitignore`,
so the database, WAL, `daemon.pid`, sockets and logs are already ignored — the
repo's own `.gitignore` needs **no** `.codegraph/` entry for that. But that
`!.gitignore` line leaves `.codegraph/.gitignore` itself *untracked*, so
`.codegraph/` would show up in `git status` forever.

Fix it in the one place that is per-developer and invisible to git:

```bash
grep -qxF '.codegraph/' "$ROOT/.git/info/exclude" || printf '.codegraph/\n' >> "$ROOT/.git/info/exclude"
```

*Why here:* this is repo-level and mechanical, so **always repair it**, including
on re-runs. And `.git/info/exclude` needs no commit, so the skill's promise —
*it commits nothing and leaves nothing for teammates to pull* — stays literally
true. Editing the repo's tracked `.gitignore` instead would mean a commit in
every repo, from every developer.

## Step 5 — will CodeGraph help in this repo at all?

CodeGraph indexes **only** files whose extension maps to a supported language.
Everything else is skipped silently, which means a YAML/Markdown/config repo
indexes to an empty graph and every later `explore` answers nothing — while
reporting success.

Scan the tracked tree cheaply and compare against the supported set:

```bash
git -C "$ROOT" ls-files | sed -n 's/.*\(\.[^./]*\)$/\1/p' | sort | uniq -c | sort -rn | head -30
```

Supported extensions (as of CodeGraph 1.5; newer versions may add more): `.ts .tsx .js .jsx .mjs .py .go .rs .java .cs
.php .rb .c .h .cpp .hpp .cc .m .mm .swift .kt .kts .scala .sc .dart .svelte
.vue .astro .liquid .pas .dpr .dpk .lpr .lua .R .r .luau .ets .metal .cu .cuh
.cfc .cfm .cfs .cbl .cob .cpy .vb .erl .hrl .escript .sol .tf .tfvars .tofu
.nix`. Objective-C (`.m .mm`) is *partial* support. Note **YAML, JSON, XML,
Markdown and shell are not indexable** — so a configuration, infrastructure-as-YAML
or documentation repo is correctly refused here.

Then judge on **share, not presence**. A stray `.py` script in a docs repo is a
supported extension and tells you nothing: a repo with two scripts among fifty
`.md` files must still be refused. So count indexable tracked files against total
tracked files:

- **zero indexable files → refuse.** Explain what CodeGraph indexes, name the
  top extensions actually found, and stop.
- **under ~5% of tracked files, or fewer than ~10 files → say so and ask before
  indexing.** Give the real numbers ("14 indexable files out of 402 — mostly
  `.yaml` and `.md`"). Most of the time the honest answer is that this repo is
  not a CodeGraph repo.
- otherwise proceed.

A green report over an empty graph is worse than a refusal, and indexing costs
minutes. `--force` skips this gate entirely for the genuinely curious.

## Step 6 — index this repo

`codegraph init` creates `.codegraph/` **and** builds the full graph in one step.
It can take real time — roughly 100 s for a 27k-file repo, and over ten minutes
for something kernel-sized — so **run it in the background and poll**, rather
than betting on a foreground timeout.

```bash
codegraph init "$ROOT"        # backgrounded
codegraph status --json       # poll
```

Poll `.index.state` until it settles: `complete` (done) · `partial` (files were
dropped — a `⚠`, keep going) · `indexing` (still working, or a previous run was
killed) · `failed` · `null` (predates the marker).

**`--force`** — rebuild from scratch using CodeGraph's own commands. Never
`rm -rf` a path from this skill:

```bash
codegraph uninit "$ROOT" && codegraph init "$ROOT"
```

**Stale lock.** `status --json` has no lock field, so check the file directly:

```bash
test -f "$ROOT/.codegraph/codegraph.lock"
```

A lock plus a `state` that is **not advancing between polls** (file/node counts
static) means a killed indexer. Only then:

```bash
codegraph unlock "$ROOT"
```

**`unlock` deletes the lock with no liveness check**, so running it while another
session is genuinely indexing corrupts that run. Confirm progress has stalled
first; if in doubt, report the lock instead of clearing it.

Also check `.worktreeMismatch` in the JSON: non-null means `status` resolved an
index belonging to a *different* git working tree (common with `git worktree`).
Report it — the numbers describe a different checkout.

## Step 7 — verify, then report

Read the final `codegraph status --json`:

`.initialized` · `.fileCount` · `.nodeCount` · `.edgeCount` · `.languages`
(string array) · `.index.state` · `.index.reindexRecommended` ·
`.index.pendingRefs` (non-zero at rest = an interrupted resolution pass; the next
sync sweeps it) · `.dbSizeBytes` / `.walSizeBytes`.

**A trivial graph is a failure, not a success.** If the index completed but
`nodeCount` is ~0 or no supported language shows up in `.languages`, say plainly
that CodeGraph will not help in this repo and offer to undo it
(`codegraph uninit "$ROOT"`).

**Smoke-test with a real query.** `codegraph explore` is documented as producing
byte-identical output to the `codegraph_explore` MCP tool, so this proves what
Claude will actually receive — and needs no restart:

```bash
codegraph explore "<a real question about a symbol you saw in this repo>"
```

Derive the question from something real in the tree (a service, a controller, a
hook) rather than a generic string. Output that names actual symbols and call
paths = pass; empty or irrelevant output = `⚠`, whatever `status` claimed.

Then print one report, one line per item, marked ✓ / ⚠ / ✗:

- `✓` CLI (version) · machine wiring · quiet defaults · exclude line · index
  (files/nodes/edges + languages) · smoke test
- `⚠` with the exact command to fix, for: shadowed binary, `partial` index,
  non-zero `pendingRefs`, `reindexRecommended`, worktree mismatch, a quiet default
  found changed on a re-run
- `✗` only for the aborts in Steps 0/1/2

Close with the two things the user needs to know:

1. **Restart Claude Code** — the `codegraph` MCP server only appears in a fresh
   session. Until then `codegraph explore` on the command line is the way in.
2. **Freshness is automatic.** The MCP server runs a native file watcher (~2 s
   debounce) plus a per-project daemon, prefixes answers about edited files with
   a staleness warning, and reconciles at connect time after a `git pull`. There
   is nothing to schedule, and this plugin ships no re-index hook.

## Never

- **Commit anything**, create a branch, or open a pull request. Report the changes
  and let the developer decide.
- Touch the repo's tracked `.gitignore`, its `CLAUDE.md`, or write a `.mcp.json`
  into it. Machine-level config (`--location=global`) means teammates are
  unaffected by this run.
- Write a `codegraph.json`. It is meant to be committed and shared, so it is a
  team decision, not a per-developer bootstrap. CodeGraph already honours the
  repo's `.gitignore`, which covers `target/`, `node_modules/` and `dist/`.
- Set `CODEGRAPH_MCP_TOOLS`. Only `codegraph_explore` is exposed by default;
  setting that variable **replaces** the default list rather than extending it,
  and `explore` is the documented front door.
- Run `codegraph uninstall`. It is machine-wide, and `--yes` without
  `--keep-cli` deletes the CLI binary — including `npm uninstall -g`.
- Re-run `sudo npm i -g` after an `EACCES`. Report the permission problem.
