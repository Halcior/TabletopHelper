import { isOfficialBoard } from '../battlefield/layouts'
import { mapEntry } from '../battlefield/unitTracking'
import { quickCorrectionOutcomes } from './correctionGuard'
import { doublesForceForPlayer } from './doubles'
import type { BattleSetup, GameState } from './types'

// Eligibility on the physical table (including transport status) still needs
// confirmation. The roster may have been imported before the ability existed.
export function strategicCommander(setup: BattleSetup, state: GameState) {
  if (state.status !== 'active' || state.phase !== 'COMMAND' || !isOfficialBoard(setup)) return
  const side = state.activePlayerId
  const chosen = doublesForceForPlayer(setup, side)?.warlord
  const ownerId = chosen?.playerId ?? side
  const owner = state.players[ownerId]
  const roster = owner?.armyId ? setup.armies[owner.armyId] : undefined
  const candidates = roster?.units.filter(unit => chosen ? unit.id === chosen.unitId : unit.isWarlord)
  if (candidates?.length !== 1) return
  const warlord = candidates[0]
  const unit = owner.units[warlord.id]
  if (!unit || unit.destroyed || unit.inReserve || !unit.modelsAlive) return
  if (state.unitTracking?.enabled && mapEntry(state, ownerId, warlord.id)?.status === 'reserves') return
  const start = state.events.map(event => event.type).lastIndexOf('TURN_STARTED')
  if (start < 0) return
  const { revertedActionIds } = quickCorrectionOutcomes(state.events)
  const turnId = state.events[start].id
  const claimed = state.events.slice(start + 1).some(event =>
    event.type === 'CP_GAINED' && event.payload.source === 'strategic-commander'
      && event.payload.turnId === turnId && event.payload.playerId === side
      && !revertedActionIds.has(event.actionId))
  if (claimed) return
  return {
    name: warlord.name,
    listed: warlord.abilities.some(ability => /^strategic commander$/i.test(ability.name.trim())),
    event: { type: 'CP_GAINED', payload: { playerId: side, amount: 1, source: 'strategic-commander', turnId } } as const,
  }
}
