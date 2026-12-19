// Run with `node --test tests/`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { emptyRow, scan, scanSession, weighted } from '../tools/tokens.mjs'
import { duration, gateOf, gateWaits } from '../tools/gates.mjs'
import { validate } from '../tools/validate.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

const assistant = (id, usage, extra = {}) =>
  JSON.stringify({ type: 'assistant', message: { id, model: 'claude-x', usage }, gitBranch: 'sdlc/demo', ...extra })
const edit = (lines, extra = {}) =>
  JSON.stringify({ type: 'user', message: { content: [] }, toolUseResult: { filePath: 'a.dart', structuredPatch: [{ lines }] }, gitBranch: 'sdlc/demo', ...extra })

test('a response written as several entries is counted once, at its largest usage', () => {
  const text = [
    assistant('m1', { input_tokens: 10, output_tokens: 1 }),
    assistant('m1', { input_tokens: 10, output_tokens: 40 }),
    assistant('m2', { input_tokens: 5, output_tokens: 2, cache_read_input_tokens: 100 }),
  ].join('\n')
  const row = scan(text, emptyRow())
  assert.deepEqual([row.calls, row.input, row.output, row.cache_read], [2, 15, 42, 100])
})

test('cache writes are split by lifetime when the transcript says so', () => {
  const text = [
    assistant('m1', { cache_creation_input_tokens: 30, cache_creation: { ephemeral_5m_input_tokens: 10, ephemeral_1h_input_tokens: 20 } }),
    assistant('m2', { cache_creation_input_tokens: 7 }),
  ].join('\n')
  const row = scan(text, emptyRow())
  assert.deepEqual([row.cache_write_5m, row.cache_write_1h], [17, 20])
})

test('output weighs five times an input token and a cache read a tenth', () => {
  assert.equal(weighted({ ...emptyRow(), input: 10, output: 2, cache_read: 100 }), 30)
})

test('Edit and Write patches count as lines written', () => {
  const created = JSON.stringify({ type: 'user', message: {}, toolUseResult: { type: 'create', content: 'a\nb\nc\n', structuredPatch: [] } })
  const row = scan([edit(['+x', '+y', '-z', ' same']), created].join('\n'), emptyRow())
  assert.deepEqual([row.added, row.removed], [5, 1])
})

test('--branch keeps only what happened on that branch, and broken lines are skipped', () => {
  const text = [
    assistant('m1', { input_tokens: 10 }),
    assistant('m2', { input_tokens: 99 }, { gitBranch: 'main' }),
    '{not json',
    edit(['+x'], { gitBranch: 'main' }),
  ].join('\n')
  const row = scan(text, emptyRow(), { branch: 'sdlc/demo' })
  assert.deepEqual([row.calls, row.input, row.added], [1, 10, 0])
})

test('a session is its main transcript plus each subagent, grouped by agent type', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdlc-tokens-'))
  const main = path.join(dir, 'abc.jsonl')
  fs.writeFileSync(main, [assistant('m1', { input_tokens: 1 }), assistant('m9', { input_tokens: 50 }, { isSidechain: true })].join('\n'))
  const sub = path.join(dir, 'abc', 'subagents')
  fs.mkdirSync(sub, { recursive: true })
  for (const [name, type] of [['agent-1', 'sdlc:sdlc-implementer'], ['agent-2', 'sdlc:sdlc-implementer'], ['agent-3', 'sdlc-planner']]) {
    fs.writeFileSync(path.join(sub, `${name}.jsonl`), assistant(name, { input_tokens: 7 }))
    fs.writeFileSync(path.join(sub, `${name}.meta.json`), JSON.stringify({ agentType: type }))
  }
  const rows = scanSession(main, {})
  assert.equal(rows.main.input, 1)
  assert.deepEqual([rows['sdlc-implementer'].calls, rows['sdlc-implementer'].input], [2, 14])
  assert.equal(rows['sdlc-planner'].input, 7)
  fs.rmSync(dir, { recursive: true })
})

test('a stage commit opens its gate', () => {
  assert.equal(gateOf('wave 2 - WU-3, WU-4'), 'wave-2')
  assert.equal(gateOf('fix wave 1 - WU-F1'), 'fix-wave-1')
  assert.equal(gateOf('plan review'), 'plan-review')
  assert.equal(gateOf('wave 2 blocked'), null)
  assert.equal(gateOf('research'), null)
})

test('a gate waits from the latest commit of its stage to its approval', () => {
  const at = (minutes, subject) => ({ time: minutes * 60, subject: `sdlc(demo): ${subject}` })
  const result = gateWaits(
    [
      at(0, 'research'),
      at(10, 'frame'),
      at(15, 'frame'), // changed on request before approval: the wait restarts
      at(45, 'approve frame'),
      at(60, 'plan review'),
      at(61, 'approve plan-review'),
      at(90, 'wave 1 - WU-1'),
      { time: 95 * 60, subject: 'sdlc(other): approve wave-1' },
      at(100, 'impl review'),
      at(130, 'accept impl-review'),
      at(140, 'test'),
    ],
    'demo',
  )
  assert.deepEqual(result.gates.map(g => [g.gate, g.how, g.waitSeconds / 60]), [
    ['frame', 'approve', 30],
    ['plan-review', 'approve', 1],
    ['impl-review', 'accept', 30],
  ])
  assert.deepEqual([result.totalSeconds / 60, result.waitSeconds / 60, result.workSeconds / 60], [140, 61, 79])
  assert.deepEqual(result.pending, ['wave-1', 'test'])
})

test('durations read as minutes, hours or days', () => {
  assert.deepEqual([duration(90), duration(3600 * 3 + 300), duration(3600 * 50), duration(null)], ['2m', '3h 05m', '2d 2h', '?'])
})

test('the plugin itself validates clean', () => {
  assert.deepEqual(validate(ROOT), [])
})

test('the validator catches a broken reference, a writing reviewer and a missing script', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdlc-validate-'))
  for (const name of ['commands', 'skills', 'agents', 'scripts']) fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true })
  const edit = (file, from, to) => {
    const full = path.join(dir, file)
    const text = fs.readFileSync(full, 'utf8')
    assert.ok(text.includes(from), `${file} no longer contains ${from}`)
    fs.writeFileSync(full, text.replace(from, to))
  }
  edit('commands/sdlc-plan.md', '`/sdlc-plan-review <slug>`', '`/sdlc-plan-revue <slug>`')
  edit('agents/sdlc-plan-reviewer.md', 'tools: Read,', 'tools: Write, Read,')
  fs.rmSync(path.join(dir, 'scripts', 'check-plan.mjs'))
  const fails = validate(dir).join('\n')
  assert.match(fails, /sdlc-plan\.md: unknown reference 'sdlc-plan-revue'/)
  assert.match(fails, /sdlc-plan-reviewer\.md: tools contain Write/)
  assert.match(fails, /scripts\/check-plan\.mjs: missing/)
  fs.rmSync(dir, { recursive: true })
})
