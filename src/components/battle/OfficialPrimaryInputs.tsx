import { usesFfaV2 } from '../../rulesets/cauldronFFA3/ffaV2'
import { t as tr } from '../../features/i18n/locale'
import type { BattleSession } from '../../domain/battle/types'
import {
  getOfficialPrimaryId, getOfficialPrimaryMarkers, getOfficialPrimaryRival, officialPrimaryActionTargets,
} from '../../rulesets/cauldronFFA3/officialPrimary'
import type { OfficialPrimaryConfirmation } from '../../rulesets/cauldronFFA3/types'
import { officialPlayerUnits } from '../../rulesets/cauldronFFA3/officialSecondaryFFA'
import { missionUnitChoices } from './missionChoices'

export function OfficialPrimaryInputs({ session, playerId, value, onChange }: {
  session: BattleSession
  playerId: string
  value: OfficialPrimaryConfirmation
  onChange: (value: OfficialPrimaryConfirmation) => void
}) {
  const missionId = getOfficialPrimaryId(session, playerId)
  const v2 = usesFfaV2(session)
  const rival = getOfficialPrimaryRival(session, playerId)
  function confirm(patch: Partial<OfficialPrimaryConfirmation>) {
    onChange({ ...value, ...patch, rivalPlayerId: v2 ? undefined : rival.playerId })
  }
  if (missionId === 'meatgrinder') return <div className="official-primary-inputs">
    <p>{v2 ? tr("Count your kills and losses against both armies combined.") : <>{tr("Current Rival: ")}{rival.name}{tr(". Count that Rival's units destroyed this turn and your units destroyed by that same Rival since your previous turn. Confirm both counts at the table.")}</>}</p>
    <label>{tr(v2 ? "Enemy units your army destroyed this turn" : "Current Rival units destroyed this turn")}<input type="number" min="0" step="1" value={value.enemyUnitsDestroyedThisTurn ?? 0}
      onChange={(event) => confirm({ enemyUnitsDestroyedThisTurn: Number(event.target.value) })} /></label>
    {session.state.round >= 2 && <label>{tr(v2 ? "Your losses to both enemies since your previous turn" : "Own units destroyed by current Rival since your previous turn")}<input type="number" min="0" step="1" value={value.friendlyUnitsDestroyedSinceLastTurn ?? 0}
      onChange={(event) => confirm({ friendlyUnitsDestroyedSinceLastTurn: Number(event.target.value) })} /></label>}
  </div>
  if (missionId !== 'gather-intel' && missionId !== 'sabotage') return null
  if (missionId === 'gather-intel' && session.state.round === 1) return null
  const targets = officialPrimaryActionTargets(session, playerId)
  const markers = getOfficialPrimaryMarkers(session, playerId)
  const actions = value.actions ?? []
  const hasRoster = officialPlayerUnits(session, playerId).length > 0
  const unitChoices = missionUnitChoices(session, playerId, true)
  return <div className="official-primary-inputs">
    <p>{tr("Confirm actions started in your Shooting phase and completed while the acting unit controlled its objective at turn end. Use a different unit and objective for each action.")}</p>
    {markers.length > 0 && missionId === 'gather-intel' && <small>{tr("Already marked: ")}{markers.join(', ')}</small>}
    {targets.length === 0 && <small>{tr("No eligible controlled objectives. Update control on the Objectives tab if needed.")}</small>}
    {targets.map((objective) => {
      const action = actions.find((entry) => entry.objectiveId === objective.id)
      const replace = (patch: Partial<NonNullable<typeof action>>) => confirm({ actions: actions.map((entry) => entry.objectiveId === objective.id ? { ...entry, ...patch } : entry) })
      const selectedUnitId = action?.unitId ?? unitChoices.find((unit) => unit.label === action?.unitName)?.value
      const available = unitChoices.filter((unit) => unit.value === selectedUnitId ||
        !actions.some((entry) => entry !== action && (entry.unitId ? entry.unitId === unit.value : entry.unitName === unit.label)))
      return <div className="official-primary-action" key={objective.id}>
        <label className="review-check-row"><input type="checkbox" checked={Boolean(action)} onChange={(event) => confirm({ actions: event.target.checked
          ? [...actions, { objectiveId: objective.id, unitName: '', enemyTerritory: false }]
          : actions.filter((entry) => entry.objectiveId !== objective.id) })} /><span>{tr("Completed at ")}{objective.name}</span></label>
        {action && <label>{tr("Acting unit")}{hasRoster
          ? <select value={selectedUnitId ?? ''} onChange={(event) => {
            const selected = available.find((unit) => unit.value === event.target.value)
            replace({ unitId: selected?.value, unitName: selected?.label ?? '' })
          }}>
            <option value="">{tr("Choose a qualifying own unit")}</option>
            {selectedUnitId && !available.some((unit) => unit.value === selectedUnitId) && <option value={selectedUnitId} disabled>{action.unitName}</option>}
            {available.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
          </select>
          : <input value={action.unitName} onChange={(event) => replace({ unitName: event.target.value })} placeholder={tr("Unit name")} />}
        </label>}
        {action && missionId === 'sabotage' && (objective.type !== 'home'
          ? <label className="review-check-row"><input type="checkbox" checked={Boolean(action.enemyTerritory)} onChange={(event) => replace({ enemyTerritory: event.target.checked })} /><span>{v2 ? tr("Enemy territory (+2 VP once per turn)") : <>{tr("This objective is in current Rival territory (")}{rival.name}{tr(") (+2 VP)")}</>}</span></label>
          : <small>{v2 ? tr("Enemy territory (+2 VP once per turn)") : objective.id === rival.homeObjectiveId ? tr('Current Rival HOME · +2 VP territory bonus.') : tr('No Rival territory bonus at this HOME.')}</small>)}
      </div>
    })}
  </div>
}
