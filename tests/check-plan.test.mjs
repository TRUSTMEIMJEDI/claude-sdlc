// Run with `node --test tests/`.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkPlan, committedWaves, parseFrame, parsePlan, parseWave } from '../scripts/check-plan.mjs'

const unit = (id, wave, { deps = '—', serves = 'AC-1', owned = `lib/${id}.dart (create)`, title = id } = {}) => `### ${id}: ${title}
Wave: ${wave} · Depends on: ${deps} · Serves: ${serves}
Owned files: ${owned}
Interfaces: none
Tests first:
- a test — asserts 1
Done when: the tests pass
Notes: none
`

const plan = (units, rows) => `# Plan: demo

## Units
${units.join('\n')}
## Waves
| wave | units |
|---|---|
${rows.map(([wave, ids]) => `| ${wave} | ${ids} |`).join('\n')}
`

const FRAME = `# Frame: demo
## Acceptance criteria
- AC-1: first
- AC-2: second
- AC-3: gone (dropped)
`

const check = (text, extra = {}) => {
  const parsed = parsePlan(text)
  return { ...checkPlan({ ...parsed, acs: parseFrame(FRAME), ...extra }), problems: parsed.problems }
}

test('a wave is read from a number, wave-N or fix-wave-N', () => {
  assert.deepEqual(parseWave('2'), { label: 'wave-2', order: 2 })
  assert.equal(parseWave('wave-3').label, 'wave-3')
  assert.equal(parseWave('fix-wave-1').label, 'fix-wave-1')
  assert.ok(parseWave('fix-wave-1').order > parseWave('99').order)
  assert.equal(parseWave('soon'), null)
})

test('the frame gives its criteria and marks the dropped ones', () => {
  assert.deepEqual(parseFrame(FRAME), [
    { id: 'AC-1', isDropped: false },
    { id: 'AC-2', isDropped: false },
    { id: 'AC-3', isDropped: true },
  ])
})

test('a unit is parsed with its fields, dependencies and owned files', () => {
  const { units, problems } = parsePlan(unit('WU-2', 2, { deps: 'WU-1', serves: 'AC-1, AC-2', owned: 'lib/a.dart (modify), `test/a_test.dart` (create)' }))
  assert.deepEqual(problems, [])
  assert.equal(units[0].wave.label, 'wave-2')
  assert.deepEqual(units[0].dependsOn, ['WU-1'])
  assert.deepEqual(units[0].serves, ['AC-1', 'AC-2'])
  assert.deepEqual(units[0].owned, [
    { path: 'lib/a.dart', mode: 'modify' },
    { path: 'test/a_test.dart', mode: 'create' },
  ])
})

test('owned files may be a list, one per line', () => {
  const text = unit('WU-1', 1, { owned: '\n- lib/a.dart (modify)\n- lib/b.dart (create)' })
  assert.deepEqual(parsePlan(text).units[0].owned.map(f => f.path), ['lib/a.dart', 'lib/b.dart'])
})

test('a good two-wave plan passes', () => {
  const result = check(plan([unit('WU-1', 1), unit('WU-2', 2, { deps: 'WU-1', serves: 'AC-2' })], [[1, 'WU-1'], [2, 'WU-2']]))
  assert.deepEqual(result.problems, [])
  assert.deepEqual(result.fails, [])
  assert.equal(result.waveCount, 2)
})

test('a missing field and an owned file without a mode are format problems', () => {
  const text = unit('WU-1', 1, { owned: 'lib/a.dart' }).replace(/Done when:.*\n/, '')
  const { problems } = parsePlan(text)
  assert.ok(problems.some(p => p.includes('"Done when" is missing')))
  assert.ok(problems.some(p => p.includes('lib/a.dart')))
})

test('a duplicate id is reported', () => {
  assert.ok(parsePlan(unit('WU-1', 1) + unit('WU-1', 1)).problems.some(p => p.includes('duplicate')))
})

test('a file owned twice in one wave fails, even when only the case differs', () => {
  const text = plan(
    [unit('WU-1', 1, { owned: 'lib/Router.dart (modify)' }), unit('WU-2', 1, { serves: 'AC-2', owned: 'lib/router.dart (modify)' })],
    [[1, 'WU-1, WU-2']],
  )
  assert.ok(check(text).fails.some(f => f.includes('owned by both WU-1 and WU-2')))
})

test('the same file in two different waves is fine', () => {
  const text = plan(
    [unit('WU-1', 1, { owned: 'lib/router.dart (modify)' }), unit('WU-2', 2, { deps: 'WU-1', serves: 'AC-2', owned: 'lib/router.dart (modify)' })],
    [[1, 'WU-1'], [2, 'WU-2']],
  )
  assert.deepEqual(check(text).fails, [])
})

test('a dependency in the same wave, an unknown one and a cycle fail', () => {
  const same = plan([unit('WU-1', 1), unit('WU-2', 1, { deps: 'WU-1', serves: 'AC-2' })], [[1, 'WU-1, WU-2']])
  assert.ok(check(same).fails.some(f => f.includes('must be in an earlier wave')))

  const unknown = plan([unit('WU-1', 1, { deps: 'WU-9', serves: 'AC-1, AC-2' })], [[1, 'WU-1']])
  assert.ok(check(unknown).fails.some(f => f.includes('unknown unit WU-9')))

  const cycle = plan([unit('WU-1', 1, { deps: 'WU-2' }), unit('WU-2', 2, { deps: 'WU-1', serves: 'AC-2' })], [[1, 'WU-1'], [2, 'WU-2']])
  assert.ok(check(cycle).fails.some(f => f.startsWith('dependency cycle')))
})

test('more than 3 units in a wave fails, and the cap can be raised', () => {
  const units = [1, 2, 3, 4].map(n => unit(`WU-${n}`, 1, { serves: n === 1 ? 'AC-1' : 'AC-2' }))
  const text = plan(units, [[1, 'WU-1, WU-2, WU-3, WU-4']])
  assert.ok(check(text).fails.some(f => f.includes('at most 3')))
  assert.deepEqual(check(text, { maxWave: 4 }).fails, [])
})

test('an unserved criterion fails; a dropped one need not be served', () => {
  const text = plan([unit('WU-1', 1)], [[1, 'WU-1']])
  assert.deepEqual(check(text).fails, ['AC-2 is served by no unit'])
})

test('serving a dropped or unknown criterion fails; infrastructure units serve none', () => {
  const text = plan(
    [unit('WU-1', 1, { serves: 'AC-1, AC-2, AC-3, AC-7' }), unit('WU-2', 1, { serves: 'infrastructure for WU-1' })],
    [[1, 'WU-1, WU-2']],
  )
  const { fails } = check(text)
  assert.ok(fails.some(f => f.includes('AC-3, which the frame dropped')))
  assert.ok(fails.some(f => f.includes('AC-7, which the frame does not have')))
  assert.ok(!fails.some(f => f.startsWith('WU-2')))
})

test('the waves table must agree with the units', () => {
  const text = plan([unit('WU-1', 1), unit('WU-2', 2, { deps: 'WU-1', serves: 'AC-2' })], [[1, 'WU-1, WU-2']])
  const { fails } = check(text)
  assert.ok(fails.some(f => f.includes('lists wave-1 as WU-1, WU-2')))
  assert.ok(fails.some(f => f.includes('no row for wave-2')))
})

test('modify must exist and create must not, for units not built yet', () => {
  const text = plan(
    [unit('WU-1', 1, { owned: 'lib/old.dart (modify), lib/new.dart (create)' }), unit('WU-2', 2, { deps: 'WU-1', serves: 'AC-2', owned: 'lib/new.dart (modify)' })],
    [[1, 'WU-1'], [2, 'WU-2']],
  )
  assert.deepEqual(check(text, { exists: f => f === 'lib/old.dart' }).fails, [])
  const { fails } = check(text, { exists: f => f === 'lib/new.dart' })
  assert.ok(fails.some(f => f.includes('lib/old.dart is marked (modify) but does not exist')))
  assert.ok(fails.some(f => f.includes('lib/new.dart is marked (create) but already exists')))
})

test('a committed wave is not checked against the disk', () => {
  const text = plan(
    [unit('WU-1', 1, { owned: 'lib/new.dart (create)' }), unit('WU-2', 2, { deps: 'WU-1', serves: 'AC-2', owned: 'lib/new.dart (modify)' })],
    [[1, 'WU-1'], [2, 'WU-2']],
  )
  const committed = committedWaves(['sdlc(demo): wave 1 - WU-1', 'sdlc(demo): wave 2 blocked', 'sdlc(other): wave 2 - WU-2'], 'demo')
  assert.deepEqual([...committed], ['wave-1'])
  assert.deepEqual(check(text, { exists: f => f === 'lib/new.dart', committed }).fails, [])
})

test('fix units live in fix waves, depend on built units and need no criterion', () => {
  const text = plan(
    [
      unit('WU-1', 1, { serves: 'AC-1, AC-2' }),
      unit('WU-F1', 'fix-wave-1', { deps: 'WU-1', serves: 'null check missing in save', owned: 'lib/WU-1.dart (modify)' }),
    ],
    [[1, 'WU-1']],
  )
  assert.deepEqual(check(text).fails, [])
  const wrong = plan([unit('WU-1', 1, { serves: 'AC-1, AC-2' }), unit('WU-F1', 2, { serves: 'x' })], [[1, 'WU-1'], [2, 'WU-F1']])
  assert.ok(parsePlan(wrong).problems.some(p => p.includes('fix unit belongs in a fix-wave-N')))
})

test('a unit placed later than its dependencies need is a warning, not a failure', () => {
  const text = plan([unit('WU-1', 1), unit('WU-2', 3, { serves: 'AC-2' })], [[1, 'WU-1'], [3, 'WU-2']])
  const result = check(text)
  assert.deepEqual(result.fails, [])
  assert.ok(result.warns.some(w => w.includes('allow wave-1')))
})
