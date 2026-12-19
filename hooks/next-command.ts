import type { Band } from '../types'

/*
 * The "Next command" rule of skills/sdlc-core/SKILL.md, in code, for the row above the prompt.
 * The skill is the rule; this follows it. A change there changes this file and its tests.
 */

export type Row = { stage: string; status: string; notes: string }
export type State = { isDone: boolean; rows: Row[] }

/** The `feature:` line and the stage table of a state.md; null when it has no table. */
export function parseState(text: string): State | null {
  const rows: Row[] = []
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split('|').map(cell => cell.trim())
    if (cells.length < 6 || cells[0] !== '') continue
    const [, stage = '', status = '', , , notes = ''] = cells
    if (stage === '' || stage === 'stage' || /^:?-+:?$/.test(stage)) continue
    rows.push({ stage, status, notes })
  }
  if (rows.length === 0) return null
  return { isDone: /^feature:\s*done\s*$/m.test(text), rows }
}

const isFinished = (row: Row) => row.status === 'approved' || row.status === 'done'

/** The stage the feature is at, and the command to run for it; null when nothing is left. */
export function nextStep(state: State, slug: string): { row: Row; command: string } | null {
  const waiting = state.rows.find(row => row.status === 'awaiting-approval')
  if (waiting) return { row: waiting, command: `/sdlc-approve ${slug}` }
  const row = state.rows.find(one => !isFinished(one))
  if (state.isDone || !row) return null

  const own = /^fix-wave-\d+$/.test(row.stage)
    ? `/sdlc-implement ${slug} --fix`
    : /^wave-\d+$/.test(row.stage)
      ? `/sdlc-implement ${slug}`
      : `/sdlc-${row.stage} ${slug}`
  // An environment block is no verdict on the work: the stage's own command runs it again.
  const isEnvironment = row.status === 'blocked' && row.notes.startsWith('environment:')
  const isSentBack = (row.status === 'revise' || row.status === 'blocked') && !isEnvironment
  if (row.stage === 'plan-review' && isSentBack) return { row, command: `/sdlc-plan ${slug}` }
  if (row.stage === 'impl-review' && isSentBack) return { row, command: `/sdlc-implement ${slug} --fix` }
  return { row, command: own }
}

/** The row for the feature whose branch is checked out; null when it is finished or unreadable. */
export function featureBand(stateMd: string, slug: string): Band | null {
  const state = parseState(stateMd)
  const step = state === null ? null : nextStep(state, slug)
  if (step === null) return null
  return { text: `sdlc ${slug} · ${step.row.stage} ${step.row.status}`, command: step.command }
}
