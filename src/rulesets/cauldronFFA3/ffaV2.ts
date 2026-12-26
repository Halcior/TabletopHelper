import type { BattleSession } from '../../domain/battle/types'
import type { OfficialSecondaryId } from './secondaryTypes'

export function usesFfaV2(session: BattleSession): boolean {
  const c = session.setup.rulesetConfig
  return session.setup.players.length === 3 && !!c && typeof c === 'object'
    && 'officialPrimaryBalance' in c && c.officialPrimaryBalance === 'balanced-v2'
    && 'primaryDeck' in c && c.primaryDeck === 'chapter-approved-ffa'
    && 'secondaryDeck' in c && c.secondaryDeck === 'chapter-approved'
}

export function nextOpponent(session: BattleSession, playerId: string) {
  const order = session.state.turnOrder
  return order[(order.indexOf(playerId) + 1) % order.length]
}

export function temptingTargets(session: BattleSession, playerId: string) {
  const zone = session.setup.players.find(p => p.id === playerId)?.deploymentZone
  return ['CENTER', ...['AB', 'AC', 'BC'].filter(pair => zone && pair.includes(zone)).map(pair => pair + '-NEUTRAL')]
    .filter(id => session.state.objectives[id])
}

export const v2Text: Partial<Record<OfficialSecondaryId, string>> = {
  OFFICIAL_A_GRIEVOUS_BLOW: 'Destroy a unit of either enemy with Starting Strength 13+. Tactical 5 VP, Fixed 4 per unit. Redraw if neither enemy has a target.',
  OFFICIAL_ASSASSINATION: 'Destroy a CHARACTER from either army for 5 VP, or personally eliminate all CHARACTER models of both armies. Fixed 3 VP per model, +1 for Wounds 4+.',
  OFFICIAL_BRING_IT_DOWN: 'Destroy a model of either enemy with Wounds 10+. Tactical 5 VP, Fixed 4 per model. Redraw if neither enemy has a target.',
  OFFICIAL_NO_PRISONERS: '2 VP per enemy unit your army destroyed this turn, up to 5 VP.',
  OFFICIAL_OVERWHELMING_FORCE: '3 VP per enemy unit your army destroyed this turn that started the turn in range of an objective, up to 5 VP.',
  OFFICIAL_A_TEMPTING_TARGET: 'Control the randomly drawn objective at your turn end for 5 VP. The draw includes CENTER and both adjacent neutral objectives.',
  OFFICIAL_BEHIND_ENEMY_LINES: '3 VP per qualifying unit wholly in either enemy deployment zone at your turn end, up to 5 VP. Exclude AIRCRAFT and Battle-shocked units. Optional round-one redraw.',
  OFFICIAL_FORWARD_POSITION: 'Control either enemy HOME or CENTER and one adjacent neutral at your turn end for 5 VP. Optional round-one redraw.',
  OFFICIAL_BEACON: 'Lock one unit on the battlefield or embarked. After the next opponent or at battle end, score 3 VP outside your deployment zone or 5 VP wholly outside your territory.',
  OFFICIAL_BURDEN_OF_TRUST: 'Assign guards when drawn or at your turn start. After the next opponent or at battle end score 2 VP per objective still controlled with its guard in range, up to 5 VP.',
  OFFICIAL_DEFEND_STRONGHOLD: 'From round 2 after the next opponent or at battle end, score 3 VP for your HOME and +2 if neither enemy is in your deployment zone.',
  OFFICIAL_DISPLAY_OF_MIGHT: 'Have more eligible units wholly in NML than either opponent separately. Score 2 VP after your turn or 5 VP after the next opponent.',
}
