import { PlayerFactionMarks } from '../../features/factionVisuals/components'
import { t as tr } from '../../features/i18n/locale'
import { Link } from 'react-router-dom'
import { doublesForceForPlayer } from '../../domain/battle/doubles'
import { totalScore } from '../../domain/battle/selectors'
import type { BattleSession } from '../../domain/battle/types'
import { duelBattleReadyVp, isDuelPrimary } from '../../rulesets/cauldronFFA3/duelPrimary'

type BattleSummaryProps = {
  session: BattleSession
  logOpen: boolean
  onToggleLog: () => void
  onRestoreSession: () => void
  canRestoreSession?: boolean
  restoreDisabledReason?: string
}

function competitionRank(totals: readonly number[], index: number): number {
  if (index <= 0) return 1
  return totals[index] === totals[index - 1]
    ? competitionRank(totals, index - 1)
    : index + 1
}

export function BattleSummary({
  session,
  logOpen,
  onToggleLog,
  onRestoreSession,
  canRestoreSession = true,
  restoreDisabledReason,
}: BattleSummaryProps) {
  // Doubles keeps four armies, but only the two captains hold shared scores.
  const sides = session.setup.doubles
    ? session.state.turnOrder.map((id) => session.state.players[id])
    : Object.values(session.state.players)
  const players = sides
    .map((player) => {
      const force = doublesForceForPlayer(session.setup, player.id)
      return {
        player,
        total: totalScore(player),
        name: force?.name ?? player.name,
        detail: force
          ? force.memberPlayerIds.map((id) => session.state.players[id].name).join(' + ')
          : player.faction ?? tr('Army'),
      }
    })
    .sort((left, right) => right.total - left.total)
  const totals = players.map(({ total }) => total)
  const highest = players[0]?.total ?? 0
  const winners = players.filter(({ total }) => total === highest)
  const completed = session.state.status === 'completed'
  const officialDuel = session.setup.rulesetId === 'cauldron-ffa-3' && isDuelPrimary(session)

  return <section className="panel battle-summary">
    <div className="battle-summary__heading">
      <span className="eyebrow">{completed ? tr('Battle complete') : tr('Session closed')}</span>
      <h2>{completed ? tr('Final result') : tr('Battle abandoned')}</h2>
      <p>{completed
        ? winners.length > 1
          ? tr(`Tie: ${winners.map(({ name }) => name).join(' · ')}`, "Tie: {0}")
          : winners[0] ? tr(`${winners[0].name} finishes on top.`, "{0} finishes on top.") : tr('Final scores preserved.')
        : tr('Progress was retained, but this session is not counted as a completed battle.')}</p>
    </div>

    <div className="battle-summary__ranking">
      {players.map(({ player, total, name, detail }, index) => <article
        className={`battle-summary__player${completed && total === highest ? ' battle-summary__player--winner' : ''}`}
        key={player.id}
      >
        <span>{completed ? tr(`#${competitionRank(totals, index)}`, "#{0}") : tr('Current')}</span>
        <div><PlayerFactionMarks session={session} playerId={player.id}/><strong>{name}</strong><small>{detail}</small></div>
        <strong className="battle-summary__total">{total}<small> {tr(" VP")}</small></strong>
        <div className="battle-summary__breakdown">
          <span>{tr("Primary ")}<strong>{player.score.primary}</strong></span>
          <span>{tr("Secondary ")}<strong>{player.score.secondary}</strong></span>
          {!officialDuel && <span>{tr("Plan ")}<strong>{player.score.plan}</strong></span>}
          {officialDuel && <span>{tr("Battle Ready ")}<strong>{duelBattleReadyVp(session, player.id)}</strong></span>}
          {player.score.adjustment - (officialDuel ? duelBattleReadyVp(session, player.id) : 0) !== 0 && <span>{tr("Adjustment ")}<strong>{player.score.adjustment - (officialDuel ? duelBattleReadyVp(session, player.id) : 0)}</strong></span>}
        </div>
      </article>)}
    </div>

    <div className="battle-summary__actions">
      <button type="button" disabled={!canRestoreSession} title={!canRestoreSession ? restoreDisabledReason : undefined} onClick={onRestoreSession}>{completed ? tr('Undo end battle') : tr('Restore active session')}</button>
      <button type="button" onClick={onToggleLog}>{logOpen ? tr('Hide battle log') : tr('View battle log')}</button>
      <Link className="button" to="/">{tr("Return home")}</Link>
    </div>
    {!canRestoreSession && restoreDisabledReason && <p className="context-note">{restoreDisabledReason}</p>}
  </section>
}
