import { expect, test } from 'claude-code/testing'

import { featureBand, nextStep, parseState } from './next-command'

const BAND = {
  plugin: 'sdlc',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 1, bodyColumns: 100, scroll: { offset: 0, bodyRows: 1 }, view: {} },
} as const

/** What `$.process.run` resolves for a command that printed `stdout`. */
const ran = (stdout: string, exitCode = 0) => ({
  value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
})

const state = (rows: [string, string, string?][], feature = 'active') => `# SDLC state: demo

feature: ${feature}
title: demo
branch: sdlc/demo

| stage | status | date | loops | notes |
|---|---|---|---|---|
${rows.map(([stage, status, notes = '']) => `| ${stage} | ${status} | 2026-12-19 | 0 | ${notes} |`).join('\n')}
`

const command = (rows: [string, string, string?][], feature?: string) => {
  const parsed = parseState(state(rows, feature))
  return parsed === null ? null : (nextStep(parsed, 'demo')?.command ?? null)
}

test('the next command follows the core rule', async () => {
  expect(command([['research', 'todo']])).toBe('/sdlc-research demo')
  expect(command([['research', 'done'], ['frame', 'todo']])).toBe('/sdlc-frame demo')
  // a stage waiting at its gate wins over everything else
  expect(command([['research', 'done'], ['frame', 'awaiting-approval'], ['plan', 'todo']])).toBe('/sdlc-approve demo')
  expect(command([['frame', 'approved'], ['plan', 'done'], ['plan-review', 'todo']])).toBe('/sdlc-plan-review demo')
  // a review that sent the work back names the command that revises it
  expect(command([['plan', 'done'], ['plan-review', 'revise']])).toBe('/sdlc-plan demo')
  expect(command([['plan-review', 'approved'], ['wave-1', 'approved'], ['wave-2', 'blocked']])).toBe('/sdlc-implement demo')
  expect(command([['wave-1', 'approved'], ['impl-review', 'blocked', 'loop limit']])).toBe('/sdlc-implement demo --fix')
  expect(command([['impl-review', 'approved'], ['fix-wave-1', 'todo']])).toBe('/sdlc-implement demo --fix')
  expect(command([['impl-review', 'stale']])).toBe('/sdlc-impl-review demo')
  // an environment block is run again by the stage's own command
  expect(command([['wave-1', 'approved'], ['impl-review', 'blocked', 'environment: no SDK']])).toBe('/sdlc-impl-review demo')
  expect(command([['impl-review', 'approved'], ['test', 'todo']])).toBe('/sdlc-test demo')
})

test('a finished feature and a file with no table give no row', async () => {
  expect(command([['research', 'done'], ['test', 'done']], 'done')).toBe(null)
  expect(command([['research', 'done'], ['test', 'done']])).toBe(null)
  expect(parseState('# nothing here')).toBe(null)
  expect(featureBand(state([['frame', 'awaiting-approval']]), 'demo')).toEqual({
    text: 'sdlc demo · frame awaiting-approval',
    command: '/sdlc-approve demo',
  })
})

test('on a feature branch the row names the stage, fills the prompt with the next command, and hides', async ($, on) => {
  const filled: string[] = []
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', (_, e) => ran(e.argv.includes('--abbrev-ref') ? '/repo\nsdlc/demo\n' : ''))
  on('fs.read', (_, e) => {
    expect(e.path).toBe('/repo/docs/sdlc/demo/state.md')
    return { value: state([['research', 'done'], ['frame', 'awaiting-approval']]) }
  })
  on('prompt.fill', (_, e) => {
    filled.push(e.text)
    return { isFilled: true }
  })

  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /sdlc demo/ }))?.text).toBe('sdlc demo · frame awaiting-approval')
    await ui.press({ key: 'next' })
    await ui.unmount()
  }
  expect(filled).toEqual(Array(4).fill('/sdlc-approve demo '))

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await ui.press({ key: 'hide' })
  expect(await ui.find({ type: 'Text', text: /sdlc demo/ })).toBeUndefined()
  await ui.unmount()
})

test('on another branch the row only offers the overview; with no features there is no row', async ($, on) => {
  let branches = 'sdlc/demo\nsdlc/other\n'
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('process.run', (_, e) => ran(e.argv.includes('--abbrev-ref') ? '/repo\nmain\n' : branches))

  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /sdlc/ }))?.text).toBe('sdlc · 2 feature branches')
  expect(await ui.find({ key: 'next' })).toBeDefined()
  await ui.unmount()

  // the row is read again after a turn
  branches = ''
  await $.turn.complete({ answer: 'done', reason: 'answer', durationMs: 1, isAborted: false, turnId: 't1' })
  ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /sdlc/ })).toBeUndefined()
  await ui.unmount()
})

test('outside a git repo there is no row', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', () => ran('', 128))

  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /sdlc/ })).toBeUndefined()
  await ui.unmount()
})
