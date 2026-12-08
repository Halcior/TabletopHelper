import type { BattleEvent, BattleSession } from './types'

/** Older saves have no source. Their Core CP was still a single action with
 * exactly one +1 for each opposing scorekeeper. Separate manual gains never
 * constitute that action, even when both players have taken a bonus. */
export function isPairedCoreCpAction(events: readonly BattleEvent[], recipients: readonly string[]): boolean {
  const first = events[0]
  if (recipients.length !== 2 || events.length !== 2 || first.type !== 'CP_GAINED') return false
  const source = first.payload.source
  return (source === undefined || source === 'core')
    && recipients.every(id => events.some(event => event.type === 'CP_GAINED'
      && event.actionId === first.actionId && event.payload.source === source
      && event.payload.playerId === id && event.payload.amount === 1))
}

export function commandCpRecordedThisTurn(session: BattleSession): boolean {
  const { events, turnOrder, activePlayerId } = session.state
  const config = session.setup.rulesetConfig
  const paired = config && typeof config === 'object' && 'primaryDeck' in config
    && config.primaryDeck === 'chapter-approved-duel'
  const groups = new Map<string, BattleEvent[]>()
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]
    if (event.type === 'TURN_STARTED') break
    if (!paired) {
      if (event.type === 'CP_GAINED' && event.payload.playerId === activePlayerId) return true
      continue
    }
    const group = groups.get(event.actionId)
    if (group) group.push(event)
    else groups.set(event.actionId, [event])
  }
  return [...groups.values()].some(group => isPairedCoreCpAction(group, turnOrder))
}
