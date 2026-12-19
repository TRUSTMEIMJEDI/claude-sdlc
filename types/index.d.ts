/** What the row above the prompt shows: where the feature stands and the command that comes next. */
export type Band = { text: string; command: string }

declare module 'claude-code' {
  interface PluginState {
    sdlc: { band: Band | null; isHidden: boolean }
  }
}
