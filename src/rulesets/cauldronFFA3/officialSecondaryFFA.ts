import { usesFfaV2, temptingTargets } from './ffaV2'
import { buildBattleChronicle } from '../../domain/battle/chronicle'
import { quickCorrectionOutcomes } from '../../domain/battle/correctionGuard'
import type { UnitDefinition } from '../../domain/army/types'
import type { BattleSession } from '../../domain/battle/types'
import { getUnitDefinition } from '../../domain/battle/missionActions'
import { getCauldronEventData } from './events'
import { getCurrentRivalPlayerId } from './rivalRotation'
import { getSecondaryState, isOfficialSecondary } from './secondary'
import { secondaryStrategyFor } from './sessionConfig'
import type { OfficialSecondaryConfirmation, OfficialSecondaryId } from './secondaryTypes'

export function isOfficialFfa(session: BattleSession): boolean {
  return isOfficialSecondary(session) && session.setup.players.length === 3
}

export function getOfficialSecondaryRival(session: BattleSession, playerId: string, cardId: OfficialSecondaryId): string {
  return getSecondaryState(session)[playerId]?.active.find((card) => card.cardId === cardId)?.secondaryRivalPlayerId
    ?? getCurrentRivalPlayerId(session, playerId)
}

export function officialPlayerUnits(session: BattleSession, playerId: string): UnitDefinition[] {
  const armyId = session.setup.players.find((player) => player.id === playerId)?.armyId
  return armyId ? session.setup.armies[armyId]?.units ?? [] : []
}

export function officialHomeId(session: BattleSession, playerId: string): string {
  return `${session.setup.players.find((player) => player.id === playerId)?.deploymentZone}-HOME`
}

export function officialPairwiseNeutral(session: BattleSession, playerId: string, rivalId: string): string | undefined {
  const pair = [playerId, rivalId].map((id) => session.setup.players.find((player) => player.id === id)?.deploymentZone).sort().join('')
  const named = `${pair}-NEUTRAL`
  // Keep the objective IDs in existing saves; display the pairwise names alongside them.
  const legacy = ({ AB: 'N1', AC: 'N2', BC: 'N3' } as Record<string, string>)[pair]
  return session.state.objectives[named] ? named : session.state.objectives[legacy] ? legacy : undefined
}

export function officialTemptingTargets(session: BattleSession, playerId: string): string[] {
  if (usesFfaV2(session)) return temptingTargets(session, playerId)
  const rivalId = getOfficialSecondaryRival(session, playerId, 'OFFICIAL_A_TEMPTING_TARGET')
  if (!isOfficialFfa(session)) return session.setup.objectives.filter((objective) => objective.type === 'neutral').map((objective) => objective.id)
  return [officialPairwiseNeutral(session, playerId, rivalId), session.state.objectives.CENTER ? 'CENTER' : undefined]
    .filter((id): id is string => Boolean(id))
}

export function officialNmlObjectives(session: BattleSession): string[] {
  return session.setup.objectives.filter((objective) => objective.type === 'neutral').map((objective) => objective.id)
}

export function officialHasTrait(unit: UnitDefinition, trait: string): boolean {
  return [...unit.categories, ...unit.keywords].some((value) => value.toUpperCase() === trait)
}

export type OfficialKill = {
  eventId: string
  killerPlayerId?: string
  targetPlayerId: string
  unitId: string
  round: number
  turnPlayerId: string
  modelsDestroyed: number
  unitDestroyed: boolean
}

/** Replay only model counts: partial kills count for model cards, the last model for unit cards. */
export function officialKillLedger(session: BattleSession): OfficialKill[] {
  const { revertedActionIds } = quickCorrectionOutcomes(session.state.events)
  return buildBattleChronicle(session).flatMap((entry): OfficialKill[] => {
    if (revertedActionIds.has(entry.event.actionId)) return []
    const change = entry.unitChange
    if (!change || change.correction || change.modelsBefore <= change.modelsAfter) return []
    return [{ eventId: entry.id, killerPlayerId: change.attackerPlayerId, targetPlayerId: change.target.playerId,
      unitId: change.target.unitId, round: entry.round, turnPlayerId: entry.turnPlayerId,
      modelsDestroyed: change.modelsBefore - change.modelsAfter, unitDestroyed: !change.destroyedBefore && change.destroyedAfter }]
  })
}

export function officialRivalKills(session: BattleSession, playerId: string, cardId: OfficialSecondaryId, thisTurn = true): OfficialKill[] {
  const rivalId = usesFfaV2(session) ? undefined : getOfficialSecondaryRival(session, playerId, cardId)
  return officialKillLedger(session).filter((kill) => kill.killerPlayerId === playerId && (rivalId ? kill.targetPlayerId === rivalId : kill.targetPlayerId !== playerId)
    && (!thisTurn || (kill.round === session.state.round && kill.turnPlayerId === session.state.activePlayerId)))
}

export function officialFfaAwards(session: BattleSession, playerId: string, cardId: OfficialSecondaryId, input: OfficialSecondaryConfirmation): number[] {
  const card = getSecondaryState(session)[playerId]?.active.find((entry) => entry.cardId === cardId)
  if (!card) return []
  const rivalId = usesFfaV2(session) ? undefined : getOfficialSecondaryRival(session, playerId, cardId)
  if (input.secondaryRivalPlayerId && input.secondaryRivalPlayerId !== rivalId) return []
  const enemies = session.setup.players.filter((player) => player.id !== playerId)
  const targets = rivalId ? [rivalId] : enemies.map(p => p.id)
  const specific = card.cardSpecificState
  const fixed = secondaryStrategyFor(session, playerId) === 'fixed'
  const controlled = (id?: string) => Boolean(id && session.state.objectives[id]?.controllerPlayerId === playerId)
  const awards = (points: number) => points > 0 ? [Math.min(fixed ? 20 : 5, points)] : []
  const kills = () => officialRivalKills(session, playerId, cardId)
  switch (cardId) {
    case 'OFFICIAL_A_GRIEVOUS_BLOW': {
      const count = kills().filter((kill) => kill.unitDestroyed && (getUnitDefinition(session, kill.targetPlayerId, kill.unitId)?.startingModels ?? 0) >= 13).length
      return awards(fixed ? count * 4 : count ? 5 : 0)
    }
    case 'OFFICIAL_BRING_IT_DOWN': {
      const count = kills().reduce((total, kill) => total + ((getUnitDefinition(session, kill.targetPlayerId, kill.unitId)?.stats?.wounds ?? 0) >= 10 ? kill.modelsDestroyed : 0), 0)
      return awards(fixed ? count * 4 : count ? 5 : 0)
    }
    case 'OFFICIAL_ASSASSINATION': {
      const characters = targets.flatMap(id => officialPlayerUnits(session, id)
        .filter(unit => officialHasTrait(unit, 'CHARACTER')).map(unit => ({ id, unit })))
      const characterKills = kills().filter(kill => characters.some(({ id, unit }) => id === kill.targetPlayerId && unit.id === kill.unitId))
      if (fixed) return awards(characterKills.reduce((total, kill) => total + kill.modelsDestroyed * (3 + ((getUnitDefinition(session, kill.targetPlayerId, kill.unitId)?.stats?.wounds ?? 0) >= 4 ? 1 : 0)), 0))
      const allKills = officialRivalKills(session, playerId, cardId, false)
      const allByOwner = characters.length > 0 && characters.every(({ id, unit }) => session.state.players[id].units[unit.id]?.destroyed
        && allKills.filter((kill) => kill.targetPlayerId === id && kill.unitId === unit.id).reduce((count, kill) => count + kill.modelsDestroyed, 0) >= unit.startingModels)
      return characterKills.length || allByOwner ? [5] : []
    }
    case 'OFFICIAL_NO_PRISONERS': return awards(kills().filter((kill) => kill.unitDestroyed).length * 2)
    case 'OFFICIAL_OVERWHELMING_FORCE': return awards(kills().filter((kill) => kill.unitDestroyed && input.overwhelmingForceUnitIds?.includes(rivalId ? kill.unitId : kill.eventId)).length * 3)
    case 'OFFICIAL_A_TEMPTING_TARGET': return controlled(specific?.officialTargetObjectiveId ?? specific?.lastConfirmation) ? [5] : []
    case 'OFFICIAL_FORWARD_POSITION': {
      return targets.some(id => controlled(officialHomeId(session, id)) || (controlled(officialPairwiseNeutral(session, playerId, id)) && controlled('CENTER'))) ? [5] : []
    }
    case 'OFFICIAL_SECURE_NO_MANS_LAND': return officialNmlObjectives(session).filter(controlled).length >= 2 ? [5] : []
    case 'OFFICIAL_BEACON': {
      const selected = specific?.officialTargetUnitId ?? officialPlayerUnits(session, playerId).find((unit) => unit.name === specific?.lastConfirmation)?.id
      const unit = selected ? session.state.players[playerId].units[selected] : undefined
      if (!unit || unit.destroyed || unit.inReserve) return []
      return input.unitWhollyOutsideOwnTerritory ? [5] : input.beaconOutsideOwnDeployment ? [3] : []
    }
    case 'OFFICIAL_BURDEN_OF_TRUST': {
      const count = Object.entries(specific?.officialGuardAssignments ?? {}).filter(([objectiveId, unitId]) => controlled(objectiveId)
        && !session.state.players[playerId].units[unitId]?.destroyed && !session.state.players[playerId].units[unitId]?.inReserve
        && input.guardingObjectiveIdsInRange?.includes(objectiveId)).length
      return awards(count * 2)
    }
    case 'OFFICIAL_CENTRE_GROUND': {
      if (!input.ownUnitWithin3OfCenter || !enemies.every((enemy) => input.enemyCenterDistanceByPlayer?.[enemy.id])) return []
      if (enemies.some((enemy) => input.enemyCenterDistanceByPlayer?.[enemy.id] === 'within-3')) return []
      return [enemies.every((enemy) => input.enemyCenterDistanceByPlayer?.[enemy.id] === 'outside-6') ? 5 : 3]
    }
    case 'OFFICIAL_DEFEND_STRONGHOLD': {
      if (!controlled(officialHomeId(session, playerId))) return []
      return [enemies.every((enemy) => input.enemyInOwnDeploymentByPlayer?.[enemy.id] === false) ? 5 : 3]
    }
    case 'OFFICIAL_DISPLAY_OF_MIGHT': {
      const counts = input.qualifyingNmlUnitsByPlayer
      if (!session.setup.players.every((player) => Number.isInteger(counts?.[player.id]) && counts![player.id] >= 0)) return []
      return counts![playerId] > Math.max(...enemies.map((enemy) => counts![enemy.id])) ? [session.state.activePlayerId === playerId ? 2 : 5] : []
    }
    case 'OFFICIAL_BEHIND_ENEMY_LINES': return awards(Math.max(0, Math.floor(input.behindEnemyLinesUnitCount ?? 0)) * 3)
    case 'OFFICIAL_OUTFLANK': return input.unitWhollyOutsideOwnTerritory && input.outflankUnitNearEdge ? [input.outflankOppositeEdges ? 5 : 3] : []
    case 'OFFICIAL_ENGAGE_ON_ALL_FRONTS': return input.qualifyingQuarterCount === 4 ? [fixed ? 4 : 5] : input.qualifyingQuarterCount === 3 ? [fixed ? 2 : 3] : []
    case 'OFFICIAL_CLEANSE': {
      const count = getCauldronEventData<{ playerId: string; cardId: string; turnKey: string; target: string; unit: string }>(session, 'SECONDARY_OFFICIAL_ACTION_STARTED')
        .filter((action) => action.playerId === playerId && action.cardId === cardId && action.turnKey === `${session.state.round}:${session.state.activePlayerId}`
          && controlled(action.target) && input.completedCleanseObjectiveIds?.includes(action.target)
          && !session.state.players[playerId].units[action.unit]?.destroyed && !session.state.players[playerId].units[action.unit]?.inReserve
          && !session.state.players[playerId].units[action.unit]?.battleShocked).length
      return count >= 2 ? [5] : count === 1 ? [2] : []
    }
    case 'OFFICIAL_PLUNDER': return getCauldronEventData<{ playerId: string; cardId: string; turnKey: string; terrainWhollyOutsideOwnTerritory?: boolean }>(session, 'SECONDARY_OFFICIAL_ACTION_STARTED')
      .some((action) => action.playerId === playerId && action.cardId === cardId && action.turnKey === `${session.state.round}:${session.state.activePlayerId}` && action.terrainWhollyOutsideOwnTerritory === true) ? [5] : []
  }
}
