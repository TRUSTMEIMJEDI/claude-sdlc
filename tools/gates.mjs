#!/usr/bin/env node
// How long each gate of a feature waited for its approval, read from the feature branch's commits:
// the time between a stage's commit ("sdlc(<slug>): wave 2 - …") and its approval
// ("sdlc(<slug>): approve wave-2"). Local only; needs nothing but git.
//
// Usage: node tools/gates.mjs [<slug>] [--repo <path>] [--json]
//   no slug → every sdlc/<slug> branch of the repo.

import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/** The gate a stage commit opens ("wave 2 - WU-1" → "wave-2"), or null for other commits. */
export function gateOf(rest) {
  const wave = rest.match(/^(fix )?wave (\d+) - /)
  if (wave) return `${wave[1] ? 'fix-' : ''}wave-${wave[2]}`
  if (rest === 'frame') return 'frame'
  if (rest === 'plan review') return 'plan-review'
  if (rest === 'impl review') return 'impl-review'
  if (rest === 'test') return 'test'
  return null
}

/**
 * `commits` oldest first: [{ time (epoch s), subject }]. Returns the feature's elapsed time and one
 * row per approval or acceptance, with how long the stage's latest commit had been waiting for it.
 */
export function gateWaits(commits, slug) {
  const prefix = `sdlc(${slug}): `
  const opened = new Map()
  const gates = []
  let first = null
  let last = null
  for (const { time, subject } of commits) {
    if (!subject.startsWith(prefix)) continue
    first ??= time
    last = time
    const rest = subject.slice(prefix.length)
    const closed = rest.match(/^(approve|accept) (.+)$/)
    if (closed) {
      const since = opened.get(closed[2])
      gates.push({ gate: closed[2], how: closed[1], waitSeconds: since === undefined ? null : time - since })
      opened.delete(closed[2])
      continue
    }
    const gate = gateOf(rest)
    if (gate) opened.set(gate, time)
  }
  const waitSeconds = gates.reduce((sum, g) => sum + (g.waitSeconds ?? 0), 0)
  const totalSeconds = first === null ? 0 : last - first
  return { slug, gates, waitSeconds, totalSeconds, workSeconds: totalSeconds - waitSeconds, pending: [...opened.keys()] }
}

export function duration(seconds) {
  if (seconds === null) return '?'
  const m = Math.round(seconds / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return h < 48 ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${Math.floor(h / 24)}d ${h % 24}h`
}

export function report(feature) {
  const lines = [`${feature.slug}: ${duration(feature.totalSeconds)} from first to last commit — ${duration(feature.waitSeconds)} waiting at gates, ${duration(feature.workSeconds)} between them`]
  const width = Math.max(4, ...feature.gates.map(g => g.gate.length))
  for (const g of feature.gates) lines.push(`  ${g.gate.padEnd(width)}  ${duration(g.waitSeconds).padStart(8)}${g.how === 'accept' ? '  (accepted with open findings)' : ''}`)
  if (feature.pending.length > 0) lines.push(`  waiting now: ${feature.pending.join(', ')}`)
  return lines.join('\n')
}

function main(argv) {
  let repo = '.'
  let slug = null
  let isJson = false
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--repo') repo = argv[++i]
    else if (argv[i] === '--json') isJson = true
    else slug = argv[i]
  }
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  let slugs
  try {
    slugs = slug
      ? [slug]
      : git('for-each-ref', '--format=%(refname:short)', 'refs/heads/sdlc/').split('\n').filter(Boolean).map(b => b.replace(/^sdlc\//, ''))
  } catch (error) {
    console.error(`not a git repo: ${repo} (${String(error.message).split('\n')[0]})`)
    return 1
  }
  if (slugs.length === 0) {
    console.error('no sdlc/<slug> branches in this repo')
    return 1
  }
  const features = []
  for (const name of slugs) {
    let log
    try {
      log = git('log', '--reverse', '--format=%ct%x09%s', `sdlc/${name}`)
    } catch {
      console.error(`no branch sdlc/${name}`)
      return 1
    }
    const commits = log.split('\n').filter(Boolean).map(line => {
      const at = line.indexOf('\t')
      return { time: Number(line.slice(0, at)), subject: line.slice(at + 1) }
    })
    features.push(gateWaits(commits, name))
  }
  console.log(isJson ? JSON.stringify(features, null, 2) : features.map(report).join('\n\n'))
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)))
}
