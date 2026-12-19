#!/usr/bin/env node
// What a feature cost: tokens and lines written per agent, read from Claude Code's own session
// transcripts. Local only — it reads files and prints a table; nothing is sent anywhere.
//
// Usage:
//   node tools/tokens.mjs <transcript.jsonl>...            one or more session transcripts
//   node tools/tokens.mjs --repo <path> [--branch sdlc/x]  every session of that repo
//   add --json for machine-readable output
//
// Each agent type is one row, so the stages show up as their agents (sdlc-researcher, sdlc-planner,
// sdlc-implementer, …) and `main` is the conversation itself. `--branch` keeps only what happened
// while that branch was checked out, which is one feature when the branch is sdlc/<slug>.
//
// The transcript format is internal to Claude Code and can change between versions: when a number
// looks wrong, check that first.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const TYPES = ['input', 'output', 'cache_read', 'cache_write_5m', 'cache_write_1h']
// Price relative to an uncached input token, the same ratios for every Claude model. Without the
// weights the cheap cache reads drown everything else.
const WEIGHT = { input: 1, output: 5, cache_read: 0.1, cache_write_5m: 1.25, cache_write_1h: 2 }

const usageOf = usage => {
  const split = usage.cache_creation && typeof usage.cache_creation === 'object' ? usage.cache_creation : null
  return {
    input: usage.input_tokens || 0,
    output: usage.output_tokens || 0,
    cache_read: usage.cache_read_input_tokens || 0,
    cache_write_5m: split ? split.ephemeral_5m_input_tokens || 0 : usage.cache_creation_input_tokens || 0,
    cache_write_1h: split ? split.ephemeral_1h_input_tokens || 0 : 0,
  }
}

/** Lines an Edit / Write result changed, or null when the entry is not one. */
const linesWritten = result => {
  if (!result || typeof result !== 'object' || !Array.isArray(result.structuredPatch)) return null
  if (result.type === 'create') {
    const content = typeof result.content === 'string' ? result.content.replace(/\n$/, '') : ''
    return { added: content === '' ? 0 : content.split('\n').length, removed: 0 }
  }
  let added = 0
  let removed = 0
  for (const hunk of result.structuredPatch) {
    for (const line of Array.isArray(hunk?.lines) ? hunk.lines : []) {
      if (typeof line !== 'string') continue
      if (line.startsWith('+')) added++
      else if (line.startsWith('-')) removed++
    }
  }
  return { added, removed }
}

export const emptyRow = () => ({ calls: 0, input: 0, output: 0, cache_read: 0, cache_write_5m: 0, cache_write_1h: 0, added: 0, removed: 0 })

export const weighted = row => TYPES.reduce((sum, type) => sum + row[type] * WEIGHT[type], 0)

/**
 * Adds one transcript's usage to `row`. One API response is written as several entries that repeat
 * its usage, so responses are counted once, by message id, at their largest value.
 */
export function scan(text, row, { isMain = false, branch = null } = {}) {
  const seen = new Map()
  for (const line of text.split('\n')) {
    if (line === '') continue
    let entry
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    if (!entry || !entry.message) continue
    if (isMain && entry.isSidechain) continue // older versions inlined subagents in the main file
    if (branch !== null && entry.gitBranch !== branch) continue

    if (entry.type === 'user') {
      const lines = linesWritten(entry.toolUseResult)
      if (lines) {
        row.added += lines.added
        row.removed += lines.removed
      }
      continue
    }
    const usage = entry.message.usage
    if (entry.type !== 'assistant' || !usage || entry.message.model === '<synthetic>') continue
    const now = usageOf(usage)
    const key = entry.message.id || entry.requestId
    const before = key ? seen.get(key) : undefined
    if (!before) row.calls++
    for (const type of TYPES) {
      const counted = before ? before[type] : 0
      if (now[type] > counted) row[type] += now[type] - counted
    }
    if (key) seen.set(key, Object.fromEntries(TYPES.map(t => [t, Math.max(now[t], before ? before[t] : 0)])))
  }
  return row
}

function agentTranscripts(dir) {
  const found = []
  const walk = current => {
    let entries = []
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (/^agent-.*\.jsonl$/.test(entry.name)) found.push(full)
    }
  }
  walk(dir)
  return found
}

/** Rows by agent type for one session: its transcript and every subagent transcript under it. */
export function scanSession(transcript, rows, options = {}) {
  const row = name => (rows[name] ??= emptyRow())
  scan(fs.readFileSync(transcript, 'utf8'), row('main'), { ...options, isMain: true })
  const subagents = path.join(path.dirname(transcript), path.basename(transcript, '.jsonl'), 'subagents')
  for (const file of agentTranscripts(subagents)) {
    let type = 'subagent'
    try {
      const meta = JSON.parse(fs.readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf8'))
      if (typeof meta.agentType === 'string' && meta.agentType !== '') type = meta.agentType
    } catch {}
    // the plugin prefix says nothing: "sdlc:sdlc-planner" and "sdlc-planner" are one agent
    scan(fs.readFileSync(file, 'utf8'), row(type.replace(/^sdlc:/, '')), options)
  }
  return rows
}

/** Where Claude Code keeps a repo's transcripts: the path with every non-alphanumeric as "-". */
export const projectDir = repo =>
  path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects', path.resolve(repo).replace(/[^A-Za-z0-9]/g, '-'))

export function table(rows) {
  const names = Object.keys(rows).filter(n => rows[n].calls > 0 || rows[n].added > 0 || rows[n].removed > 0)
  names.sort((a, b) => weighted(rows[b]) - weighted(rows[a]))
  const total = emptyRow()
  for (const name of names) for (const key of Object.keys(total)) total[key] += rows[name][key]
  const head = ['agent', 'calls', 'input', 'output', 'cache read', 'cache write', 'weighted', '+lines', '-lines']
  const cells = (name, r) => [
    name,
    r.calls,
    r.input,
    r.output,
    r.cache_read,
    r.cache_write_5m + r.cache_write_1h,
    Math.round(weighted(r)),
    r.added,
    r.removed,
  ].map(String)
  const body = [...names.map(n => cells(n, rows[n])), cells('total', total)]
  const width = head.map((h, i) => Math.max(h.length, ...body.map(r => r[i].length)))
  const line = r => r.map((c, i) => (i === 0 ? c.padEnd(width[i]) : c.padStart(width[i]))).join('  ')
  return [line(head), width.map(w => '-'.repeat(w)).join('  '), ...body.map(line)].join('\n')
}

function main(argv) {
  const files = []
  let repo = null
  let branch = null
  let isJson = false
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--repo') repo = argv[++i]
    else if (argv[i] === '--branch') branch = argv[++i]
    else if (argv[i] === '--json') isJson = true
    else files.push(argv[i])
  }
  if (repo) {
    const dir = projectDir(repo)
    if (!fs.existsSync(dir)) {
      console.error(`no transcripts found for ${repo} (looked in ${dir})`)
      return 1
    }
    for (const name of fs.readdirSync(dir)) if (name.endsWith('.jsonl')) files.push(path.join(dir, name))
  }
  if (files.length === 0) {
    console.error('usage: tokens.mjs <transcript.jsonl>... | --repo <path> [--branch <name>] [--json]')
    return 1
  }
  const rows = {}
  for (const file of files) scanSession(file, rows, { branch })
  console.log(isJson ? JSON.stringify(rows, null, 2) : table(rows))
  if (!isJson) console.log('\nweighted = tokens priced relative to an uncached input token (output ×5, cache read ×0.1, cache write ×1.25 / ×2)')
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)))
}
