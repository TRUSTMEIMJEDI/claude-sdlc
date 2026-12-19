#!/usr/bin/env node
// Structural validator for the plugin's sdlc- commands, skills, agents and scripts.
//
// Usage: node tools/validate.mjs   -> exit 0 "OK: ..." or exit 1 with FAIL lines.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const COMMANDS = ['status', 'approve', 'research', 'frame', 'plan', 'plan-review', 'implement', 'impl-review', 'test']
const SKILLS = ['core', 'code-guide', 'research-guide', 'frame-guide', 'plan-guide', 'plan-review-guide', 'implement-guide', 'impl-review-guide', 'test-guide']
// Skills the user starts by name; the model never loads them on its own.
const USER_SKILLS = ['codegraph-init']
const AGENTS = ['researcher', 'planner', 'plan-reviewer', 'implementer', 'impl-reviewer', 'tester']
const TEMPLATES = ['state.md', 'claude-md-sdlc-section.md']
// Scripts the commands and skills run on the user's machine.
const SCRIPTS = ['check-plan.mjs']
const STAGE_AGENT = {
  research: 'researcher',
  plan: 'planner',
  'plan-review': 'plan-reviewer',
  implement: 'implementer',
  'impl-review': 'impl-reviewer',
  test: 'tester',
}
const READ_ONLY = ['plan-reviewer', 'impl-reviewer']
// Agents that write or judge code load the shared code rules.
const CODE_RULES = ['implementer', 'impl-reviewer', 'tester']
const SKILL_MARKER = 'Use only when an sdlc- command invokes it.'
// Tokens that look like a name but are not one.
const ALLOWED = new Set(['sdlc-section'])

/** Every problem found under `root`, as "FAIL: <path>: <reason>" lines, sorted. */
export function validate(root = ROOT) {
  const fails = []
  const rel = file => path.relative(root, file).split(path.sep).join('/')
  const fail = (file, reason) => fails.push(`FAIL: ${rel(file)}: ${reason}`)

  /** { fm, body }, or null when the file is missing. */
  const parse = file => {
    if (!fs.existsSync(file)) {
      fail(file, 'missing')
      return null
    }
    const text = fs.readFileSync(file, 'utf8')
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
    if (!m) {
      fail(file, 'no frontmatter')
      return { fm: {}, body: text }
    }
    const fm = {}
    for (const line of m[1].split(/\r?\n/)) {
      const at = line.indexOf(':')
      if (at < 0 || /^[ \t]/.test(line)) continue
      fm[line.slice(0, at).trim()] = line.slice(at + 1).trim().replace(/^(["'])(.*)\1$/, '$2')
    }
    return { fm, body: m[2] }
  }
  const need = (file, fm, keys) => {
    for (const key of keys) if (!fm[key]) fail(file, `frontmatter '${key}' missing or empty`)
  }

  const names = new Set([...COMMANDS, ...SKILLS, ...AGENTS].map(n => `sdlc-${n}`))
  const texts = new Map()

  for (const c of COMMANDS) {
    const file = path.join(root, 'commands', `sdlc-${c}.md`)
    const parsed = parse(file)
    if (parsed === null) continue
    const { fm, body } = parsed
    texts.set(file, body)
    need(file, fm, ['description'])
    if (c !== 'status' && !('argument-hint' in fm)) fail(file, "frontmatter 'argument-hint' missing")
    if (!body.includes('sdlc-core')) fail(file, 'body does not load sdlc-core')
    if (SKILLS.includes(`${c}-guide`) && !body.includes(`\`sdlc-${c}-guide\``)) fail(file, `body does not load skill sdlc-${c}-guide`)
    if (c in STAGE_AGENT && !body.includes(`sdlc-${STAGE_AGENT[c]}`)) fail(file, `body does not dispatch agent sdlc-${STAGE_AGENT[c]}`)
  }

  for (const s of SKILLS) {
    const file = path.join(root, 'skills', `sdlc-${s}`, 'SKILL.md')
    const parsed = parse(file)
    if (parsed === null) continue
    const { fm, body } = parsed
    texts.set(file, body)
    need(file, fm, ['name', 'description'])
    if (fm.name && fm.name !== `sdlc-${s}`) fail(file, `name '${fm.name}' != folder 'sdlc-${s}'`)
    if (!(fm.description ?? '').includes(SKILL_MARKER)) fail(file, 'description lacks the sdlc-only marker')
    // A skill shadows a command of the same name.
    if (COMMANDS.includes(s)) fail(file, `skill name collides with command /sdlc-${s}`)
  }

  for (const s of USER_SKILLS) {
    const file = path.join(root, 'skills', s, 'SKILL.md')
    const parsed = parse(file)
    if (parsed === null) continue
    const { fm, body } = parsed
    texts.set(file, body)
    need(file, fm, ['name', 'description'])
    if (fm.name && fm.name !== s) fail(file, `name '${fm.name}' != folder '${s}'`)
    if (fm['disable-model-invocation'] !== 'true') fail(file, "frontmatter 'disable-model-invocation: true' missing (a user-invoked skill)")
  }

  // Every folder under skills/ is one this file knows about.
  const known = new Set([...SKILLS.map(s => `sdlc-${s}`), ...USER_SKILLS])
  const skillsDir = path.join(root, 'skills')
  for (const entry of fs.existsSync(skillsDir) ? fs.readdirSync(skillsDir, { withFileTypes: true }) : []) {
    if (entry.isDirectory() && !known.has(entry.name)) fail(path.join(skillsDir, entry.name), 'skill folder not listed in tools/validate.mjs')
  }

  for (const t of TEMPLATES) {
    const file = path.join(root, 'skills', 'sdlc-core', 'templates', t)
    if (!fs.existsSync(file)) fail(file, 'missing')
    else texts.set(file, fs.readFileSync(file, 'utf8'))
  }

  for (const a of AGENTS) {
    const file = path.join(root, 'agents', `sdlc-${a}.md`)
    const parsed = parse(file)
    if (parsed === null) continue
    const { fm, body } = parsed
    texts.set(file, body)
    need(file, fm, ['name', 'description', 'tools'])
    if (fm.name && fm.name !== `sdlc-${a}`) fail(file, `name '${fm.name}' != file stem 'sdlc-${a}'`)
    const tools = new Set((fm.tools ?? '').split(',').map(t => t.trim()))
    if (!tools.has('Skill')) fail(file, 'tools lack Skill (agent cannot load its sdlc skill)')
    if (READ_ONLY.includes(a)) {
      for (const bad of ['Write', 'Edit']) if (tools.has(bad)) fail(file, `tools contain ${bad} (reviewer must be read-only)`)
    }
    if (CODE_RULES.includes(a) && !body.includes('sdlc-code-guide')) fail(file, 'body does not load sdlc-code-guide')
  }

  for (const s of SCRIPTS) {
    const file = path.join(root, 'scripts', s)
    if (!fs.existsSync(file)) fail(file, 'missing')
  }

  for (const [file, body] of texts) {
    // Every sdlc-xxx token must name something that exists (catches typos).
    for (const [, token] of new Set(body.matchAll(/(?<![\w/.-])\/?(sdlc-[a-z]+(?:-[a-z]+)*)/g))) {
      if (!names.has(token) && !ALLOWED.has(token)) fail(file, `unknown reference '${token}'`)
    }
    // Every script a text runs must be one the plugin ships.
    for (const [, script] of body.matchAll(/scripts\/([\w.-]+\.mjs)/g)) {
      if (!SCRIPTS.includes(script)) fail(file, `unknown script 'scripts/${script}'`)
    }
  }

  return [...new Set(fails)].sort()
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fails = validate()
  if (fails.length > 0) {
    console.log(fails.join('\n'))
    process.exit(1)
  }
  console.log(`OK: ${COMMANDS.length} commands, ${SKILLS.length + USER_SKILLS.length} skills, ${AGENTS.length} agents, ${SCRIPTS.length} script`)
}
