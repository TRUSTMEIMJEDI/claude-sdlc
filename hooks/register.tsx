import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Band } from '../types'
import { featureBand } from './next-command'

/*
 * One row above the prompt: where the SDLC feature on the checked-out branch stands, and the
 * command that comes next. Pressing the command puts it in the prompt box and never runs it, so
 * a gate is still passed only by a command the person sends.
 *
 * The row is read again when the session starts and after every turn (a stage command just ran,
 * or the branch changed). It shows nothing outside a repo with sdlc/<slug> branches.
 */

const band = atom({ plugin: 'sdlc', key: 'band' } as const, null)
const isHidden = atom({ plugin: 'sdlc', key: 'isHidden' } as const, false)

async function git($: EngineInterface, ...args: string[]): Promise<string | null> {
  const ran = await $.process.run(['git', ...args], { timeoutMs: 5000 }).catch(() => null)
  return ran !== null && ran.exitCode === 0 ? ran.stdout.trim() : null
}

/** What the row should say for the session's directory as it stands now. */
async function lookUp($: EngineInterface): Promise<Band | null> {
  const where = await git($, 'rev-parse', '--show-toplevel', '--abbrev-ref', 'HEAD')
  if (where === null) return null
  const [root, branch = ''] = where.split('\n')
  const slug = branch.match(/^sdlc\/(.+)$/)?.[1]
  if (slug !== undefined) {
    const stateMd = await $.fs.read(`${root}/docs/sdlc/${slug}/state.md`).then(String).catch(() => null)
    return stateMd === null ? null : featureBand(stateMd, slug)
  }
  // On another branch: only say that features exist, and offer the overview.
  const branches = await git($, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/sdlc/')
  const count = branches === null || branches === '' ? 0 : branches.split('\n').length
  if (count === 0) return null
  return { text: `sdlc · ${count} feature ${count === 1 ? 'branch' : 'branches'}`, command: '/sdlc-status' }
}

async function refresh($: EngineInterface) {
  const now = await lookUp($).catch(() => null)
  await update($, band, () => now)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    if (e.isInteractive) await refresh($)
    return started
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    await refresh($)
    return done
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, band)
    if (e.props.hasSurvey || now === null || (await read($, isHidden))) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box gap="sm">
        <Text dimColor>{now.text}</Text>
        <Button key="next" label={now.command} onPress={() => $.prompt.fill({ text: `${now.command} ` })} />
        <Button key="hide" label="hide" onPress={() => update($, isHidden, () => true)} />
      </Box>
    )
  })
}
