import { chronicleCopy } from '../../features/i18n/chronicleCopy'
import { t as tr } from '../../features/i18n/locale'
import { ClockStatistics } from '../../features/battleClock/ClockStatistics'
import { ChronicleIdentity } from '../../features/factionVisuals/components'
import { useMemo, useState } from 'react'
import { buildBattleChronicle, type ChronicleCategory } from '../../domain/battle/chronicle'
import { buildScoringAudit } from '../../domain/battle/scoringAudit'
import type { BattleSession } from '../../domain/battle/types'
import { AppIcon, type AppIconName } from '../AppIcon'
import { buildBattlefieldReplay } from '../../domain/battlefield/replay'
import { importantChronicleEntry, leadChangeEventIds } from './reportPresentation'
import { QuickUndoAction } from './QuickUndoAction'

type Filter = 'highlights' | 'full' | 'combat' | 'kills' | 'objectives' | 'vp' | 'movement'
const ICONS: Record<ChronicleCategory, AppIconName> = { kills: 'eliminate', combat: 'target', objectives: 'objectives', vp: 'host', actions: 'mission', stratagems: 'cards', flow: 'next', movement: 'army', other: 'log' }
const TITLES: Record<ChronicleCategory, string> = { kills: 'Casualty recorded', combat: 'Combat update', objectives: 'Objective control', vp: 'Score recorded', actions: 'Mission action', stratagems: 'Archived tactic', flow: 'Battle progression', movement: 'Unit position', other: 'Table update' }

// Chronicle styling is derived from recorded events; it never invents damage
// or an elimination simply because an event belongs to the combat category.
function eventKind(entry: ReturnType<typeof buildBattleChronicle>[number]): string {
  const change = entry.unitChange
  if (change && !change.destroyedBefore && change.destroyedAfter) return 'elimination'
  if (change && change.modelsAfter < change.modelsBefore) return 'casualties'
  if (change && (change.woundsHealed || change.modelsAfter > change.modelsBefore)) return 'recovery'
  if (change && change.effectiveWoundsLost && change.effectiveWoundsLost > 0) return 'damage'
  if (entry.category === 'objectives') return 'objective-control'
  if (entry.category === 'vp') return 'scoring'
  return 'standard'
}

function eventTitle(entry: ReturnType<typeof buildBattleChronicle>[number]): string {
  switch (eventKind(entry)) {
    case 'elimination': return 'Unit eliminated'
    case 'casualties': return 'Models lost'
    case 'recovery': return 'Unit recovered'
    case 'damage': return 'Wounds recorded'
    case 'objective-control': return 'Objective control changed'
    case 'scoring': return 'Victory points recorded'
    default: return TITLES[entry.category]
  }
}

function eventIcon(entry: ReturnType<typeof buildBattleChronicle>[number]): AppIconName {
  switch(entry.event.type) {
    case 'CP_SPENT': return 'cards'
    case 'CP_GAINED': return 'host'
    case 'ABILITY_USED': return 'book'
    case 'ROUND_STARTED': return 'replay'
    case 'PHASE_CHANGED': return 'next'
  }
  switch (eventKind(entry)) {
    case 'elimination': return 'eliminate'
    case 'casualties': return 'army'
    case 'damage': return 'target'
    case 'recovery': return 'undo'
    default: return ICONS[entry.category]
  }
}

export function BattleLog({ session, onShowMap }: { session: BattleSession; onShowMap?: (eventId: string) => void }) {
  const [filter, setFilter] = useState<Filter>('highlights')
  const [playerId, setPlayerId] = useState('all')
  const [round, setRound] = useState('all')
  const [limit, setLimit] = useState(80)
  const entries = useMemo(() => buildBattleChronicle(session), [session])
  const scoring = useMemo(() => buildScoringAudit(session), [session])
  const leadChanges = useMemo(() => leadChangeEventIds(buildBattlefieldReplay(session)), [session])
  const matching = entries.filter((entry) => (filter === 'full' || (filter === 'highlights' ? entry.highlight : filter === 'combat' ? entry.category === 'combat' || entry.category === 'kills' : entry.category === filter))
    && (playerId === 'all' || entry.playerIds.includes(playerId)) && (round === 'all' || entry.round === Number(round))).reverse()
  const visible = matching.slice(0, limit)
  const filtered = playerId !== 'all' || round !== 'all' || filter !== 'full'
  function clearFilters() {
    setPlayerId('all')
    setRound('all')
    setFilter('full')
    setLimit(80)
  }
  return <section className="panel log-panel chronicle-panel">
    <div className="section-heading">
      <div><h2>{tr("Battle Chronicle")}</h2><small role="status">{matching.length} / {entries.length} {tr(" events")}</small></div>
      {filtered && <button className="chronicle-clear" onClick={clearFilters}>{tr('Clear')}</button>}
    </div>
    {session.battleClock && <details><summary>{tr("Battle Clock · statistics")}</summary><ClockStatistics session={session} /></details>}
    <div className="chronicle-filters" role="group" aria-label={tr("Chronicle filters")}>{([['highlights', 'Highlights'], ['full', 'Full History'], ['combat', 'Combat'], ['kills', 'Kills'], ['objectives', 'Objectives'], ['vp', 'VP'], ['movement', 'Movement']] as const).map(([value, title]) => <button key={value} aria-pressed={filter === value} onClick={() => { setFilter(value); setLimit(80) }}>{tr(title)}</button>)}</div>
    <div className="report-filters"><label><span>{tr("Chronicle player")}</span><select value={playerId} onChange={(event) => { setPlayerId(event.target.value); setLimit(80) }}><option value="all">{tr("All players")}</option>{session.setup.players.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label><label><span>{tr("Battle Round")}</span><select value={round} onChange={(event) => { setRound(event.target.value); setLimit(80) }}><option value="all">{tr("All rounds")}</option>{[...new Set(entries.map((entry) => entry.round))].map((value) => <option key={value} value={value}>{tr("Round ")}{value}</option>)}</select></label></div>
    <details className="scoring-audit" open={session.state.status !== 'active'}><summary>{tr("Scoring audit ")}<span>{scoring.length} {tr(" entries")}</span></summary>{scoring.length === 0 ? <p>{tr("No scoring has been recorded yet.")}</p> : <ol>{[...scoring].reverse().map((entry) => <li key={entry.id}><span><strong>{session.state.players[entry.playerId]?.name ?? entry.playerId}</strong><small>{tr("Round ")}{entry.round} · {tr(entry.category)} · {tr(entry.label)}</small></span><strong>{entry.setTo !== undefined ? tr(`set ${entry.setTo}`, "set {0}") : tr(`${(entry.points ?? 0) >= 0 ? '+' : ''}${entry.points}`, "{0}{1}")} {tr(" VP")}</strong></li>)}</ol>}</details>
    <ol className="chronicle-timeline">{visible.map((entry, index) => <li key={entry.id} className={`chronicle-entry chronicle-entry--${entry.category} chronicle-entry--${eventKind(entry)}${importantChronicleEntry(entry, leadChanges) ? ' chronicle-entry--important' : ' chronicle-entry--quiet'}`}>
      {(index === 0 || visible[index - 1].round !== entry.round) && <h3 className="chronicle-round">{tr("Battle Round ")}{entry.round}</h3>}
      <div className="chronicle-entry__body"><span className="chronicle-entry__icon"><AppIcon name={eventIcon(entry)} /></span><div><div className="chronicle-entry__meta"><span>R{entry.round} · {tr(entry.phase.replace('_', ' '))}</span><time dateTime={entry.event.timestamp}>{new Date(entry.event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div><ChronicleIdentity session={session} entry={entry} /><strong className="chronicle-entry__title">{tr(eventTitle(entry))}</strong><p>{chronicleCopy(entry, session.state.players)}</p>{entry.unitChange && !entry.unitChange.correction && (entry.unitChange.modelsBefore !== entry.unitChange.modelsAfter || Boolean(entry.unitChange.effectiveWoundsLost) || Boolean(entry.unitChange.woundsHealed)) && <div className="chronicle-entry__impact" aria-label={tr("Combat effects")}>
        {entry.unitChange.modelsBefore > entry.unitChange.modelsAfter && <span>{entry.unitChange.modelsBefore - entry.unitChange.modelsAfter} {tr(" models lost")}</span>}
        {entry.unitChange.modelsBefore < entry.unitChange.modelsAfter && <span>{entry.unitChange.modelsAfter - entry.unitChange.modelsBefore} {tr(" models restored")}</span>}
        {Boolean(entry.unitChange.effectiveWoundsLost) && <span>{entry.unitChange.effectiveWoundsLost} {tr(" effective W logged")}</span>}
        {Boolean(entry.unitChange.woundsHealed) && <span>{entry.unitChange.woundsHealed} {tr(" W healed")}</span>}
        {entry.unitChange.destroyedAfter && !entry.unitChange.destroyedBefore && <span>{tr("Unit eliminated")}</span>}
        {entry.unitChange.modelsBefore > entry.unitChange.modelsAfter && <span>{tr("Source: ")}{entry.unitChange.attacker ? tr(`${entry.unitChange.attacker.name} · ${session.state.players[entry.unitChange.attacker.playerId]?.name ?? entry.unitChange.attacker.playerId}`, "{0} · {1}") : entry.unitChange.attackerPlayerId ? tr(`${session.state.players[entry.unitChange.attackerPlayerId]?.name ?? entry.unitChange.attackerPlayerId} · unit unknown`, "{0} · unit unknown") : tr('unknown')}</span>}
      </div>}{entry.spatialCombat && <div className="chronicle-spatial"><small>{tr(entry.spatialCombat.attacker?.position && entry.spatialCombat.target.position ? 'Combat positions recorded' : 'Position data incomplete')}</small>{onShowMap && <button onClick={() => onShowMap(entry.id)}>{tr('Show on Tactical Map')}</button>}</div>}{entry.category === 'movement' && onShowMap && <button onClick={() => onShowMap(entry.id)}>{tr('Show on Tactical Map')}</button>}{entry.note && <p className="chronicle-entry__note">{entry.note}</p>}<details><summary>{tr("Event details")}</summary><small>{entry.event.type} · {entry.playerIds.map((id) => session.state.players[id]?.name ?? id).join(' / ') || tr('Battle')}</small><code>{entry.id}</code></details><QuickUndoAction session={session} eventId={entry.id} /></div></div>
    </li>)}</ol>
    {matching.length === 0 && <div className="chronicle-empty">
      <AppIcon name="log" />
      <p className="context-note">{tr("No recorded events match these filters.")}</p>
      {filtered && entries.length > 0 && <button onClick={clearFilters}>{tr("All rounds")} · {tr("All players")}</button>}
    </div>}
    {matching.length > limit && <button className="chronicle-load" onClick={() => setLimit((current) => current + 80)}>{tr("Show 80 more events")}</button>}
  </section>
}
