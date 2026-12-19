---
name: sdlc-code-guide
description: Code rules shared by the SDLC implementer, tester and implementation reviewer — keeping a change as small and plain as it can be (reuse, dead code, obsolete code) and writing comments that outlive the session. Use only when an sdlc- command invokes it.
---

# Code rules: simplicity and comments

Implementers and the tester write to these rules; the implementation reviewer checks
them. The repo's own rules win: where `conventions` (the repo's `## SDLC` section) or a
rule file it points to says otherwise, follow the repo.

## Terms

- **Unused** — nothing in the code calls it **and** no later work unit of the plan
  consumes it. A wave-1 unit that adds an interface, type or client for a wave-2 unit
  adds nothing unused.
- **Not provably unused** — code a search cannot prove dead: framework-wired code
  (annotations, dependency-injection registrations, routes, config keys, generated or
  reflective lookups, lazy or dynamic imports, parameters a framework signature
  requires) and public or published contracts (an API, a package other repos may use).
  Treat it as used.

## Simplicity

### Implementer

- **Reuse before you write.** Before adding a helper, mapper, validation, widget, hook
  or test fixture, search the repo for one that already does it (grep the names and
  the logic, not only the file you are in). Use it, or extend it when that is a local
  change that keeps its behaviour. Writing a second one next to the original is the
  most common way a change grows.
- **Leave no dead code.** Nothing unused: exports, parameters, branches, flags, files.
  Nothing commented out "for later"; the history keeps it.
- **Delete what your change made obsolete, in the files you own.** When the change
  replaces an approach, remove the old one in the same change: the code, its
  now-unused imports, its tests and the comments that described it, once a search
  shows nothing else uses it. Code that is not provably unused is not obsolete: keep
  it and say so in your report. Obsolete code in a file you don't own is not yours to
  delete: name it in your report.
- **Stay inside the unit.** Simplifying code the unit does not touch is separate work;
  mention it in your report instead.

### Reviewer

Look at what the diff adds or changes and ask what could be removed without changing
behaviour.

**Blocking:**

- **Logic duplicated without a reason** — a helper, mapper, validation or business rule
  written next to an equivalent one in the repo. Name both places
  (`file:line` ↔ `file:line`). Duplication can be right (separate domains, avoiding a
  wrong abstraction, copies meant to diverge): when the reason is stated, it is not a
  finding.
- **Dead code the diff adds** — an unused export, parameter, branch or file;
  commented-out code.
- **Obsolete code the diff leaves behind** — the approach it replaced, still there and
  now unused.

**Never blocking on doubt.** When you cannot prove something is unused, it is a
non-blocking note at most.

**Non-blocking:** a shorter or plainer way to write code that is already correct;
simplifications in code the diff touches but did not introduce; local duplication that
is arguably cheaper than a shared abstraction.

Don't manufacture findings to show diligence. A change that is already as simple as it
should be gets none.

## Comments

A comment is for whoever opens the file in two years with no access to this session,
this plan or this review. This applies to every committed file: product code, tests,
build files, configuration, docs.

### The floor

- **Every identifier a comment cites must be resolvable from the repository alone,
  after the feature is merged.** A file, class, function, config key or issue-tracker
  id resolves. These do not: a work-unit id (`WU-3`), an acceptance-criterion id
  (`AC-2`), a finding title, a review loop, "the plan", "as discussed". The
  `docs/sdlc/` files may not survive the merge, and nobody opening the file later
  will look there. If the reason behind a decision is worth a comment, state the
  reason in one self-contained sentence, not its id. The same goes for names: no
  `WU-`/`AC-` ids in identifiers or test names.
- **A change leaves no comment contradicting the code.** Update or delete the comments
  that describe what you altered: above the lines, in the doc comment, in the file
  header, in a README the change makes inaccurate.

### Keep and cut

**Keep** the non-obvious *why*: why this branch exists, which obvious alternative was
rejected and what breaks if someone takes it, a failure the signature hides, a
constraint from outside the file (a protocol, a platform limit, another service).

**Cut:**

- development narrative — what was tried first, which test caught it;
- a bare appeal to authority: "as agreed", "per review", "see discussion";
- restating the code, or narrating a block step by step;
- restating the requirement ("users can now pull to refresh");
- anything addressed to the reviewer of this change;
- commented-out code.

The test: delete the comment. If a maintainer who never saw this feature loses nothing
they could not read from the code, it should not have been written.

### Reviewer

- **Blocking:** the floor — a reference that will not resolve, and a comment the diff
  left contradicting the code.
- **Non-blocking:** comments that are merely redundant.
