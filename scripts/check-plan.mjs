#!/usr/bin/env node
// Plan check for the sdlc plugin: the wave rules of skills/sdlc-plan-guide, in code.
//
// Usage: node scripts/check-plan.mjs <feature-dir> [--max-wave N]
//   <feature-dir> is docs/sdlc/<slug>/ in the target repo (holds 03-plan.md and 02-frame.md).
// Prints "OK: …" and exits 0, or one "FAIL: …" line per problem and exits 1.
// "WARN: …" lines are advice and never change the exit code.
//
// Everything above main() is pure, so tests/check-plan.test.mjs can test it without files.

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const MAX_WAVE = 3
const FIELDS = ['Wave', 'Depends on', 'Serves', 'Owned files', 'Interfaces', 'Tests first', 'Done when', 'Notes']
const FIX_OFFSET = 100000 // fix waves sort after every normal wave

const normPath = p => p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '')
// Two paths that differ only in case are one file on Windows and macOS.
const pathKey = p => normPath(p).toLowerCase()

/** "2" | "wave-2" | "fix-wave-1" → { label, order }, or null when it is not a wave. */
export function parseWave(raw) {
  const m = String(raw).trim().replace(/[`*]/g, '').match(/^(fix-)?(?:wave-)?(\d+)$/i)
  if (!m) return null
  const n = Number(m[2])
  return m[1] ? { label: `fix-wave-${n}`, order: FIX_OFFSET + n } : { label: `wave-${n}`, order: n }
}

const unitIds = text => String(text).match(/WU-F?\d+/g) ?? []

function parseOwned(value, problems, id) {
  const owned = []
  for (const part of value.split(/[,\n]/)) {
    const entry = part.replace(/^\s*[-*]\s*/, '').replace(/`/g, '').trim()
    if (entry === '') continue
    const m = entry.match(/^(.+?)\s*\((create|modify|delete)\)$/)
    if (!m) {
      problems.push(`${id}: owned file "${entry}" has no (create), (modify) or (delete)`)
      continue
    }
    owned.push({ path: normPath(m[1].trim()), mode: m[2] })
  }
  return owned
}

/** The units of 03-plan.md and the rows of its waves tables. Format problems land in `problems`. */
export function parsePlan(text) {
  const problems = []
  const units = []
  const lines = text.split(/\r?\n/)
  let unit = null
  let field = null
  const close = () => {
    if (unit) units.push(unit)
    unit = null
    field = null
  }
  for (const line of lines) {
    const head = line.match(/^###\s+(WU-F?\d+)\s*:?\s*(.*)$/)
    if (head) {
      close()
      unit = { id: head[1], title: head[2].trim(), fields: {} }
      continue
    }
    if (/^#{1,3}\s/.test(line)) {
      close()
      continue
    }
    if (!unit) continue
    // "Wave: 2 · Depends on: WU-1 · Serves: AC-2" is three fields on one line.
    for (const piece of line.split(/\s*·\s*(?=(?:Wave|Depends on|Serves)\s*:)/)) {
      const m = piece.match(new RegExp(`^\\s*\\**(${FIELDS.join('|')})\\**\\s*:\\**\\s*(.*)$`))
      if (m) {
        field = m[1]
        unit.fields[field] = m[2]
      } else if (field) {
        unit.fields[field] += `\n${piece}`
      }
    }
  }
  close()

  const seen = new Set()
  for (const u of units) {
    if (seen.has(u.id)) problems.push(`${u.id}: duplicate unit id`)
    seen.add(u.id)
    for (const name of FIELDS) {
      if (u.fields[name] === undefined || u.fields[name].trim() === '') problems.push(`${u.id}: field "${name}" is missing or empty`)
    }
    u.isFix = /^WU-F/.test(u.id)
    u.isCommitted = /\(committed\)/i.test(u.title)
    u.wave = parseWave(u.fields.Wave ?? '')
    if (u.fields.Wave !== undefined && u.fields.Wave.trim() !== '' && !u.wave) {
      problems.push(`${u.id}: cannot read "Wave: ${u.fields.Wave.trim()}"`)
    }
    if (u.wave && u.isFix !== u.wave.order > FIX_OFFSET) {
      problems.push(`${u.id}: ${u.isFix ? 'a fix unit belongs in a fix-wave-N' : 'only WU-F units go in a fix wave'}`)
    }
    u.dependsOn = unitIds(u.fields['Depends on'] ?? '')
    u.serves = (u.fields.Serves ?? '').match(/AC-\d+/g) ?? []
    u.isInfrastructure = /infrastructure/i.test(u.fields.Serves ?? '')
    u.owned = parseOwned(u.fields['Owned files'] ?? '', problems, u.id)
  }

  // Any table row whose first cell is a wave and whose second cell names units.
  const tableWaves = new Map()
  for (const line of lines) {
    const cells = line.split('|').map(c => c.trim())
    if (cells.length < 4 || cells[0] !== '') continue
    const wave = parseWave(cells[1])
    const ids = unitIds(cells[2])
    if (!wave || ids.length === 0) continue
    tableWaves.set(wave.label, [...(tableWaves.get(wave.label) ?? []), ...ids])
  }
  return { units, tableWaves, problems }
}

/** The acceptance criteria of 02-frame.md: [{ id, isDropped }]. */
export function parseFrame(text) {
  const acs = []
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s*\**(AC-\d+)\**\s*[:.]/)
    if (m && !acs.some(a => a.id === m[1])) acs.push({ id: m[1], isDropped: /\(dropped\)/i.test(line) })
  }
  return acs
}

/** Wave labels whose commit exists, from `git log --format=%s` subjects. */
export function committedWaves(subjects, slug) {
  const done = new Set()
  const prefix = `sdlc(${slug}): `
  for (const subject of subjects) {
    if (!subject.startsWith(prefix)) continue
    const m = subject.slice(prefix.length).match(/^(fix )?wave (\d+) - /)
    if (m) done.add(`${m[1] ? 'fix-' : ''}wave-${m[2]}`)
  }
  return done
}

/**
 * The wave rules. `acs` null skips the coverage rules; `exists` null skips the file rules.
 * `committed` is the set of wave labels already built: their files are on disk by now.
 */
export function checkPlan({ units, tableWaves, acs = null, exists = null, committed = new Set(), maxWave = MAX_WAVE }) {
  const fails = []
  const warns = []
  const byId = new Map(units.map(u => [u.id, u]))
  if (units.length === 0) fails.push('no work units found (expected "### WU-1: <title>" headings)')

  // dependencies: known, earlier wave, no cycles
  for (const u of units) {
    for (const dep of u.dependsOn) {
      const target = byId.get(dep)
      if (dep === u.id) fails.push(`${u.id}: depends on itself`)
      else if (!target) fails.push(`${u.id}: depends on unknown unit ${dep}`)
      else if (u.wave && target.wave && target.wave.order >= u.wave.order) {
        fails.push(`${u.id} (${u.wave.label}) depends on ${dep} (${target.wave.label}): a dependency must be in an earlier wave`)
      }
    }
  }
  const state = new Map()
  const visit = (id, trail) => {
    if (state.get(id) === 'done') return
    if (state.get(id) === 'open') {
      fails.push(`dependency cycle: ${[...trail.slice(trail.indexOf(id)), id].join(' → ')}`)
      return
    }
    state.set(id, 'open')
    for (const dep of byId.get(id).dependsOn) if (byId.has(dep)) visit(dep, [...trail, id])
    state.set(id, 'done')
  }
  for (const u of units) visit(u.id, [])

  // waves: size, disjoint files, earliest possible
  const waves = new Map()
  for (const u of units) {
    if (!u.wave) continue
    if (!waves.has(u.wave.label)) waves.set(u.wave.label, { order: u.wave.order, units: [] })
    waves.get(u.wave.label).units.push(u)
  }
  const ordered = [...waves.entries()].sort((a, b) => a[1].order - b[1].order)
  for (const [label, wave] of ordered) {
    if (wave.units.length > maxWave) {
      fails.push(`${label} has ${wave.units.length} units (${wave.units.map(u => u.id).join(', ')}); at most ${maxWave} — a bigger split is two features`)
    }
    const owner = new Map()
    for (const u of wave.units) {
      for (const file of u.owned) {
        const key = pathKey(file.path)
        if (owner.has(key) && owner.get(key) !== u.id) fails.push(`${label}: ${file.path} is owned by both ${owner.get(key)} and ${u.id}`)
        owner.set(key, u.id)
      }
    }
  }
  const hasCommitted = units.some(u => u.isCommitted || (u.wave && committed.has(u.wave.label)))
  if (!hasCommitted) {
    for (const u of units) {
      if (!u.wave || u.isFix) continue
      const deps = u.dependsOn.map(d => byId.get(d)?.wave?.order ?? 0)
      const earliest = Math.max(0, ...deps) + 1
      if (u.wave.order > earliest) warns.push(`${u.id} is in ${u.wave.label} but its dependencies allow wave-${earliest}`)
    }
  }

  // waves table agrees with the units
  for (const [label, wave] of ordered) {
    const listed = tableWaves.get(label)
    if (!listed) {
      if (wave.order < FIX_OFFSET) fails.push(`the waves table has no row for ${label}`)
      continue
    }
    const actual = wave.units.map(u => u.id).sort()
    if ([...new Set(listed)].sort().join(',') !== actual.join(',')) {
      fails.push(`the waves table lists ${label} as ${listed.join(', ')}, but the units say ${actual.join(', ')}`)
    }
  }
  for (const label of tableWaves.keys()) {
    if (!waves.has(label)) fails.push(`the waves table has a row for ${label}, but no unit is in it`)
  }

  // acceptance criteria
  if (acs !== null) {
    const live = new Set(acs.filter(a => !a.isDropped).map(a => a.id))
    const all = new Set(acs.map(a => a.id))
    if (acs.length === 0) fails.push('02-frame.md has no acceptance criteria (expected "- AC-1: …" lines)')
    for (const id of live) {
      if (!units.some(u => u.serves.includes(id))) fails.push(`${id} is served by no unit`)
    }
    for (const u of units) {
      for (const id of u.serves) {
        if (!all.has(id)) fails.push(`${u.id}: serves ${id}, which the frame does not have`)
        else if (!live.has(id) && !u.isCommitted) fails.push(`${u.id}: serves ${id}, which the frame dropped`)
      }
      if (!u.isFix && u.serves.length === 0 && !u.isInfrastructure) {
        fails.push(`${u.id}: serves no AC (or mark it "Serves: infrastructure for WU-n")`)
      }
    }
  }

  // files: modify exists, create does not — for units that are not built yet
  const creators = new Map()
  for (const u of units) {
    for (const file of u.owned) {
      if (file.mode !== 'create') continue
      const key = pathKey(file.path)
      if (creators.has(key)) fails.push(`${file.path} is created by both ${creators.get(key).id} and ${u.id}`)
      else creators.set(key, u)
    }
  }
  if (exists !== null) {
    for (const u of units) {
      if (u.isCommitted || (u.wave && committed.has(u.wave.label))) continue
      for (const file of u.owned) {
        const creator = creators.get(pathKey(file.path))
        const madeEarlier = creator && creator !== u && creator.wave && u.wave && creator.wave.order < u.wave.order
        const builtAlready = creator && (creator.isCommitted || (creator.wave && committed.has(creator.wave.label)))
        if (file.mode === 'create' && exists(file.path)) fails.push(`${u.id}: ${file.path} is marked (create) but already exists`)
        if (file.mode !== 'create' && !exists(file.path) && !(madeEarlier && !builtAlready)) {
          fails.push(`${u.id}: ${file.path} is marked (${file.mode}) but does not exist`)
        }
      }
    }
  }

  return { fails, warns, waveCount: waves.size }
}

function main(argv) {
  let dir = null
  let maxWave = MAX_WAVE
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--max-wave') maxWave = Number(argv[++i])
    else if (!argv[i].startsWith('--') && dir === null) dir = argv[i]
  }
  if (!dir || !Number.isInteger(maxWave) || maxWave < 1) {
    console.log('FAIL: usage: check-plan.mjs <feature-dir> [--max-wave N]')
    return 1
  }
  const planFile = path.join(dir, '03-plan.md')
  const frameFile = path.join(dir, '02-frame.md')
  if (!fs.existsSync(planFile)) {
    console.log(`FAIL: ${planFile} not found`)
    return 1
  }
  const { units, tableWaves, problems } = parsePlan(fs.readFileSync(planFile, 'utf8'))
  const acs = fs.existsSync(frameFile) ? parseFrame(fs.readFileSync(frameFile, 'utf8')) : null

  // Outside a git repo the file rules and the committed-wave lookup are skipped.
  let root = null
  let subjects = []
  try {
    const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    root = git('rev-parse', '--show-toplevel').trim()
    subjects = git('log', '--format=%s').split('\n')
  } catch {}
  const slug = path.basename(path.resolve(dir))
  const result = checkPlan({
    units,
    tableWaves,
    acs,
    exists: root === null ? null : file => fs.existsSync(path.join(root, file)),
    committed: committedWaves(subjects, slug),
    maxWave,
  })

  const fails = [...problems, ...result.fails]
  if (acs === null) fails.push(`${frameFile} not found`)
  for (const line of result.warns) console.log(`WARN: ${line}`)
  if (root === null) console.log('WARN: not inside a git repo — file existence was not checked')
  for (const line of fails) console.log(`FAIL: ${line}`)
  if (fails.length > 0) return 1
  console.log(`OK: ${units.length} unit${units.length === 1 ? '' : 's'}, ${result.waveCount} wave${result.waveCount === 1 ? '' : 's'}`)
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)))
}
