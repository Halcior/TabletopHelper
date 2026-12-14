import { t as tr } from '../../features/i18n/locale'
import type { BattleEventInput, BattleSession } from '../../domain/battle/types'
import { useEffect, useRef, useState } from 'react'
import { AppIcon } from '../AppIcon'
import { BattlefieldBoard } from './BattlefieldBoard'
import { doublesForceForPlayer } from '../../domain/battle/doubles'
import type { BattleUnitShortcutProps } from './unitShortcuts'

type ObjectivesPanelProps = BattleUnitShortcutProps & {
  session: BattleSession
  dispatch: (event: BattleEventInput) => void
  liveObjectiveIds?: string[]
  focusObjectiveId?: string | null
  replayRequest?: number
  replayEventId?: string | null
  onEditingChange?: (editing: boolean) => void
  active?: boolean
}

export function ObjectivesPanel(props: ObjectivesPanelProps) {
  const [mode, setMode] = useState<'board' | 'tactical' | 'list'>('board')
  const [focusObjectiveId, setFocusObjectiveId] = useState<string | null>(null)
  useEffect(() => { if (props.replayRequest) setMode(props.replayEventId ? 'tactical' : 'board') }, [props.replayRequest])
  return <div className="objectives-workspace">
    <nav className="objectives-view-switch" aria-label={tr("Objective view")}>
      {([['board', 'objectives', 'Board'], ['tactical', 'movement', 'Tactical Map'], ['list', 'log', 'List']] as const).map(([id, icon, title]) =>
        <button key={id} aria-pressed={mode === id} onClick={() => { setFocusObjectiveId(null); setMode(id) }}>
          <AppIcon name={icon} />{tr(title)}
        </button>
      )}
    </nav>
    <div hidden={mode === 'list'} className="objective-view"><BattlefieldBoard {...props} tactical={mode === 'tactical'} active={props.active !== false && mode !== 'list'} onOpenList={(id) => { setFocusObjectiveId(id); setMode('list') }} /></div>
    {mode === 'list' && <ObjectivesList {...props} focusObjectiveId={focusObjectiveId} />}
  </div>
}

function ObjectivesList({ session, dispatch, liveObjectiveIds = [], focusObjectiveId }: ObjectivesPanelProps) {
  const selectedControl = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!focusObjectiveId) return
    selectedControl.current?.querySelector('summary')?.focus({ preventScroll: true })
    selectedControl.current?.scrollIntoView({ block: 'center' })
  }, [focusObjectiveId])
  const players = session.state.turnOrder.map((id) => session.state.players[id])
  const ocPlayers = session.setup.players.map((player) => session.state.players[player.id])
  const objectives = Object.values(session.state.objectives)
    .sort((left, right) => Number(left.type === 'home') - Number(right.type === 'home'))
  return (
    <div className="objectives-panel">
      <div className="objective-page-heading"><div><span className="eyebrow">{tr("Battlefield")}</span><h2>{tr("Objective control")}</h2></div><p>{tr("Tap a player to change control. Use OC mode only when needed.")}</p></div>
      <ul className="control-totals" aria-label={tr("Objective control")}>
        {players.map((player, index) => <li key={player.id} className={`objective-controller--${index}`}>
          <span>{doublesForceForPlayer(session.setup, player.id)?.name ?? player.name}</span>
          <strong>{objectives.filter(objective => objective.controllerPlayerId === player.id).length}</strong>
        </li>)}
        <li className="objective-controller--none">
          <span>{tr('Uncontrolled')}</span>
          <strong>{objectives.filter(objective => !objective.controllerPlayerId).length}</strong>
        </li>
      </ul>
      <section className="objective-grid" aria-label={tr("Objectives")}>
      {objectives.map((objective) => {
        const controller = objective.controllerPlayerId
          ? doublesForceForPlayer(session.setup, objective.controllerPlayerId)?.name ?? session.state.players[objective.controllerPlayerId]?.name
          : tr('None')
        return (
          <article className={`panel objective-card objective-controller--${objective.controllerPlayerId ? session.state.turnOrder.indexOf(objective.controllerPlayerId) : 'none'}${liveObjectiveIds.includes(objective.id) ? ' objective-control-live' : ''}`} key={objective.id}>
            <div className="objective-card__header">
              <div><span className="eyebrow">{objective.type}</span><h3>{objective.name}</h3></div>
              <strong>{controller}</strong>
            </div>
            <div className="control-choices" role="group" aria-label={tr(`Quick control for ${objective.name}`, "Quick control for {0}")}>
              <button
                disabled={session.state.status !== 'active'}
                className={objective.controllerPlayerId === null ? 'selected' : ''}
                aria-pressed={objective.controllerPlayerId === null}
                onClick={() => dispatch({
                  type: 'OBJECTIVE_CONTROL_CHANGED', payload: { objectiveId: objective.id, controllerPlayerId: null },
                })}
              >{tr("None")}</button>
              {players.map((player) => (
                <button
                  disabled={session.state.status !== 'active'}
                  className={objective.controllerPlayerId === player.id ? 'selected' : ''}
                  aria-pressed={objective.controllerPlayerId === player.id}
                  key={player.id}
                  onClick={() => dispatch({
                    type: 'OBJECTIVE_CONTROL_CHANGED',
                    payload: { objectiveId: objective.id, controllerPlayerId: player.id },
                  })}
                 >{doublesForceForPlayer(session.setup, player.id)?.name ?? player.name}</button>
              ))}
            </div>
            <details className="oc-mode" ref={focusObjectiveId === objective.id ? selectedControl : undefined} open={focusObjectiveId === objective.id ? true : undefined}>
              <summary>{tr("OC mode")}</summary>
              {ocPlayers.map((player) => {
                const oc = objective.playerOC[player.id] ?? 0
                return (
                  <div className="oc-row" key={player.id}>
                    <span>{player.name}</span>
                    <div className="stepper">
                      <button disabled={session.state.status !== 'active'} aria-label={tr(`Reduce ${player.name} OC`, "Reduce {0} OC")} onClick={() => dispatch({
                        type: 'OBJECTIVE_OC_CHANGED',
                        payload: { objectiveId: objective.id, playerId: player.id, oc: Math.max(0, oc - 1) },
                      })}>−</button>
                      <strong>{oc} {tr(" OC")}</strong>
                      <button disabled={session.state.status !== 'active'} aria-label={tr(`Increase ${player.name} OC`, "Increase {0} OC")} onClick={() => dispatch({
                        type: 'OBJECTIVE_OC_CHANGED',
                        payload: { objectiveId: objective.id, playerId: player.id, oc: oc + 1 },
                      })}>+</button>
                    </div>
                  </div>
                )
              })}
            </details>
          </article>
        )
      })}
      </section>
    </div>
  )
}
