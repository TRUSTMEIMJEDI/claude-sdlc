"""Structural validator for the plugin's sdlc- commands, skills and agents.

Usage: python tools/validate.py   -> exit 0 "OK: ..." or exit 1 with FAIL lines.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COMMANDS = ["status", "approve", "research", "frame", "plan", "plan-review",
            "implement", "impl-review", "test"]
SKILLS = ["core", "research-guide", "frame-guide", "plan-guide", "plan-review-guide",
          "implement-guide", "impl-review-guide", "test-guide"]
AGENTS = ["researcher", "planner", "plan-reviewer", "implementer",
          "impl-reviewer", "tester"]
TEMPLATES = ["state.md", "claude-md-sdlc-section.md"]
STAGE_AGENT = {"research": "researcher", "plan": "planner",
               "plan-review": "plan-reviewer", "implement": "implementer",
               "impl-review": "impl-reviewer", "test": "tester"}
READ_ONLY = ["plan-reviewer", "impl-reviewer"]
SKILL_MARKER = "Use only when an sdlc- command invokes it."

fails = []


def fail(path, reason):
    fails.append(f"FAIL: {path.relative_to(ROOT).as_posix()}: {reason}")


def parse(path):
    """Return (frontmatter dict, body) or None if the file is missing."""
    if not path.exists():
        fail(path, "missing")
        return None
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n(.*)$", text, re.S)
    if not m:
        fail(path, "no frontmatter")
        return {}, text
    fm = {}
    for line in m.group(1).splitlines():
        if ":" in line and not line.startswith((" ", "\t")):
            k, v = line.split(":", 1)
            fm[k.strip()] = v.strip().strip('"').strip("'")
    return fm, m.group(2)


def need(path, fm, keys):
    for k in keys:
        if not fm.get(k):
            fail(path, f"frontmatter '{k}' missing or empty")


names = ({f"sdlc-{c}" for c in COMMANDS} | {f"sdlc-{s}" for s in SKILLS}
         | {f"sdlc-{a}" for a in AGENTS})
texts = {}

for c in COMMANDS:
    p = ROOT / "commands" / f"sdlc-{c}.md"
    r = parse(p)
    if r is None:
        continue
    fm, body = r
    texts[p] = body
    need(p, fm, ["description"])
    if c not in ("status", "approve") and "argument-hint" not in fm:
        fail(p, "frontmatter 'argument-hint' missing")
    if "sdlc-core" not in body:
        fail(p, "body does not load sdlc-core")
    if f"{c}-guide" in SKILLS and f"`sdlc-{c}-guide`" not in body:
        fail(p, f"body does not load skill sdlc-{c}-guide")
    if c in STAGE_AGENT and f"sdlc-{STAGE_AGENT[c]}" not in body:
        fail(p, f"body does not dispatch agent sdlc-{STAGE_AGENT[c]}")

for s in SKILLS:
    p = ROOT / "skills" / f"sdlc-{s}" / "SKILL.md"
    r = parse(p)
    if r is None:
        continue
    fm, body = r
    texts[p] = body
    need(p, fm, ["name", "description"])
    if fm.get("name") and fm["name"] != f"sdlc-{s}":
        fail(p, f"name '{fm['name']}' != folder 'sdlc-{s}'")
    if SKILL_MARKER not in fm.get("description", ""):
        fail(p, "description lacks the sdlc-only marker")

for t in TEMPLATES:
    p = ROOT / "skills" / "sdlc-core" / "templates" / t
    if not p.exists():
        fail(p, "missing")
    else:
        texts[p] = p.read_text(encoding="utf-8")

for a in AGENTS:
    p = ROOT / "agents" / f"sdlc-{a}.md"
    r = parse(p)
    if r is None:
        continue
    fm, body = r
    texts[p] = body
    need(p, fm, ["name", "description", "tools"])
    if fm.get("name") and fm["name"] != f"sdlc-{a}":
        fail(p, f"name '{fm['name']}' != file stem 'sdlc-{a}'")
    tools = {t.strip() for t in fm.get("tools", "").split(",")}
    if "Skill" not in tools:
        fail(p, "tools lack Skill (agent cannot load its sdlc skill)")
    if a in READ_ONLY:
        for bad in ("Write", "Edit"):
            if bad in tools:
                fail(p, f"tools contain {bad} (reviewer must be read-only)")

# Skill names must not collide with command names (a skill shadows the command).
for s in SKILLS:
    if s in COMMANDS:
        fails.append(f"FAIL: skills/sdlc-{s}: skill name collides with command /sdlc-{s}")

# Every sdlc-xxx token must name something that exists (catches typos).
# Allowed non-file tokens: branch prefix and commit/scope words.
ALLOWED = {"sdlc-section"}
for p, body in texts.items():
    for tok in set(re.findall(r"(?<![\w/.-])/?(sdlc-[a-z]+(?:-[a-z]+)*)", body)):
        if tok not in names and tok not in ALLOWED:
            fail(p, f"unknown reference '{tok}'")

if fails:
    print("\n".join(sorted(fails)))
    sys.exit(1)
print(f"OK: {len(COMMANDS)} commands, {len(SKILLS)} skills, {len(AGENTS)} agents")
