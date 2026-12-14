import { AppIcon } from '../components/AppIcon'
import { WarChronicle } from '../features/warChronicle/WarChronicle'
import { activeCampaignBattles, type Campaign } from '../features/campaigns/model'
import { cloudCampaigns } from '../features/campaigns/repository'
import { useRemote } from '../features/social/hooks'
import { setBattlePresetPinned, useBattlePresets } from '../features/battleLegacy/presets'
import { database } from '../persistence/storage'
import { useEffect, useMemo, useRef, useState } from 'react'
import { liveQuery } from 'dexie'
import { Link, useParams } from 'react-router-dom'
import { t as tr } from '../features/i18n/locale'
import { useRosterScope } from '../features/armyLibrary/scope'
import { archiveFacts, aggregateUnits, playerResults, playerStatistics, rivalryResults, setParticipant, type ArchiveRecord, type BattleFormat } from '../features/battleLegacy/archive'
import { importDeviceArchive, listArchive, prepareArchive, resolveArchiveConflict, saveArchiveMetadata, syncArchive } from '../features/battleLegacy/repository'
import { BattleReport } from '../components/battle/BattleReport'
import { BattleLog } from '../components/battle/BattleLog'
import { BattlefieldBoard } from '../components/battle/BattlefieldBoard'
import { social, errorText, type Friend } from '../features/social/api'
import '../features/battleLegacy/legacy.css'

export default function BattleArchive() {
  const account = useRosterScope(s => s.userId)
  const owner = account ?? 'guest'
  const self = account ?? 'local:self'
  const { archiveId } = useParams()
  const participants = useRef<HTMLElement>(null)
  const [loaded, setLoaded] = useState(false)
  const [records, setRecords] = useState<ArchiveRecord[]>([])
  const [localCampaigns, setLocalCampaigns] = useState<Campaign[]>([])
  const remoteCampaigns = useRemote(async () => ({ forOwner:owner, items:await cloudCampaigns(owner) }), [owner], true)
  const { presets, error: presetError } = useBattlePresets(owner)
  const [friends, setFriends] = useState<Friend[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [section, setSection] = useState<'archive' | 'statistics' | 'rivalries'>('archive')
  const [format, setFormat] = useState<BattleFormat>('1v1')
  const [identity, setIdentity] = useState(self)
  const [opponent, setOpponent] = useState('')
  const [view, setView] = useState<'report' | 'chronicle' | 'replay' | 'war'>('report')
  const [mapRequest, setMapRequest] = useState({ eventId: '', request: 0 })
  useEffect(() => {
    setLoaded(false); setRecords([]); setError(''); setIdentity(self)
    void prepareArchive(owner).catch(e => setError(errorText(e)))
    const campaignSub = liveQuery(() => database.campaigns.where('ownerId').equals(owner).toArray()).subscribe(setLocalCampaigns)
    const sub = liveQuery(() => listArchive(owner)).subscribe({ next: rows => { setRecords(rows); setLoaded(true) }, error: e => { setError(errorText(e)); setLoaded(true) } })
    return () => { sub.unsubscribe(); campaignSub.unsubscribe() }
  }, [owner])
  useEffect(() => {
    setFriends([])
    let active = true
    if (account) void social<Friend[]>(account, 'friends').then(rows => { if (active) setFriends(rows.filter(row => row.status === 'accepted')) }).catch(() => {})
    return () => { active = false }
  }, [account])
  async function act(action: () => Promise<unknown>) { setBusy(true); setError(''); try { await action() } catch (e) { setError(errorText(e)) } finally { setBusy(false) } }
  const campaigns = [...localCampaigns.filter(c => c.ownerId === owner), ...(remoteCampaigns.data?.forOwner === owner ? remoteCampaigns.data.items : []).filter(c => !localCampaigns.some(l => l.id === c.id))]
  const campaignLinks = (battleId:string) => campaigns.filter(c => activeCampaignBattles(c).some(e => e.battleId === battleId)).map(c => <Link key={c.id} to={`/campaigns/${c.id}`}>{c.name}</Link>)
  const selected = records.find(record => record.id === archiveId)
  const identities = useMemo(() => new Map([[self, tr('Me')], ...friends.map(f => [f.user_id, f.display_name] as [string, string]), ...records.flatMap(row => Object.values(row.identities).map(i => [i.id, i.label] as [string, string]))]), [records, friends, self])
  const results = useMemo(() => playerResults(records, identity, format), [records, identity, format])
  const rivalry = useMemo(() => rivalryResults(records, identity, opponent, format), [records, identity, opponent, format])
  const rows = section === 'rivalries' ? rivalry : results
  const stats = playerStatistics(rows)
  const units = aggregateUnits(rows)
  const number = (value: number | null) => value === null ? '—' : value.toFixed(1)
  const resultTable = (items: typeof results) => <div className="legacy-table"><table><thead><tr><th>{tr('Date')}</th><th>{tr('Result')}</th><th>VP</th><th>{tr('VP difference')}</th><th>{tr('Faction')}</th></tr></thead><tbody>{items.map(row => <tr key={row.record.id}><td><Link to={`/archive/${encodeURIComponent(row.record.id)}`}>{new Date(row.date).toLocaleDateString()}</Link></td><td>{tr(row.result)}</td><td>{row.vp}</td><td>{row.margin}</td><td>{row.faction}</td></tr>)}</tbody></table></div>
  return <main className="page-shell legacy-page">
    <header className="legacy-hero">
      <div>
        <span className="eyebrow"><AppIcon name="log" />{tr('Battles')} · {loaded ? records.length : '…'}</span>
        <h1>{tr('Battle Archive')}</h1>
        <small>{tr('Private to this account; guests keep their archive on this device. Sync is explicit.')}</small>
      </div>
      <div className="legacy-actions">
        <Link className="button" to="/campaigns"><AppIcon name="mission" />{tr("Narrative Campaigns")}</Link>
        {account && <button disabled={busy} onClick={() => void act(() => importDeviceArchive(owner))}>{tr('Import device archive into this account')}</button>}
        {account && <button disabled={busy} onClick={() => void act(() => syncArchive(owner))}>{tr('Sync private archive')}</button>}
      </div>
    </header>
    {error && <p role="alert">{tr(error)}</p>}
    {records.filter(record => record.cloudConflict).map(record => <section className="panel" key={record.id}><h2>{tr('Archive sync conflict')}</h2><p>{record.session.setup.players.map(p => p.name).join(' · ')}</p><p>{tr('Local identities')}: {Object.values(record.identities).map(i => i.label).join(' / ') || '—'} · {tr(record.withdrawn ? 'Withdrawn' : 'Completed')}</p><p>{tr('Cloud identities')}: {Object.values(record.cloudConflict!.record.identities).map(i => i.label).join(' / ') || '—'} · {tr(record.cloudConflict!.record.withdrawn ? 'Withdrawn' : 'Completed')}</p><div className="legacy-actions"><button disabled={busy} onClick={() => void act(() => resolveArchiveConflict(owner, record.id, 'cloud'))}>{tr('Use cloud version')}</button><button disabled={busy} onClick={() => void act(() => resolveArchiveConflict(owner, record.id, 'local'))}>{tr('Keep local version for next sync')}</button></div></section>)}
    {!loaded ? <p role="status">{tr('Battle Archive')}…</p> : selected ? <>
      <div className="legacy-actions legacy-rematch">
        <Link to="/archive">{tr('All battles')}</Link>
        <button onClick={() => {
          participants.current?.focus({ preventScroll: true })
          participants.current?.scrollIntoView({ block: 'start' })
        }}>{tr('Participants')}</button>
        <Link className="button button--gold" to={`/battle/setup?rematch=${encodeURIComponent(selected.id)}`}>{tr("Play Rematch")}</Link>
        <div className="legacy-actions">{campaignLinks(selected.id)}</div>
      </div>
      {!archiveFacts(selected).reliable && <p className="context-note">{tr('Incomplete historical data. This battle is excluded from statistics.')}</p>}
      <nav className="legacy-actions" aria-label={tr('Archived battle view')}>{(['report', 'chronicle', 'replay', 'war'] as const).map(value => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>{tr(value === 'report' ? 'Battle Report' : value === 'chronicle' ? 'Chronicle' : value === 'war' ? 'War Chronicle 2.0' : 'Tactical Replay')}</button>)}</nav>
      {view === 'war' && <WarChronicle key={selected.id} record={selected} campaigns={campaigns} />}
      {view === 'report' && <BattleReport session={archiveFacts(selected).session} />}
      {view === 'chronicle' && <BattleLog session={archiveFacts(selected).session} onShowMap={eventId => { setMapRequest(current => ({ eventId, request: current.request + 1 })); setView('replay') }} />}
      {view === 'replay' && <BattlefieldBoard key={selected.id} session={archiveFacts(selected).session} dispatch={() => {}} tactical replayRequest={mapRequest.request} replayEventId={mapRequest.eventId} />}
      <section className="panel legacy-identities" ref={participants} tabIndex={-1}><h2>{tr('Participants')}</h2><p>{tr('Link identities explicitly to include a battle in statistics. Names alone never identify a person.')}</p>
        {selected.session.setup.players.map(player => <div key={player.id} className="legacy-participant"><strong>{player.name}</strong><select aria-label={`${tr('Identity')} · ${player.name}`} value={selected.identities[player.id]?.id ?? ''} disabled={busy} onChange={event => void act(() => saveArchiveMetadata(setParticipant(selected, player.id, event.target.value, identities.get(event.target.value) ?? event.target.value)))}><option value="">{tr('Unlinked')}</option>{[...identities].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select><form onSubmit={event => { event.preventDefault(); const input = new FormData(event.currentTarget).get('label')?.toString().trim() ?? ''; if (input) void act(() => saveArchiveMetadata(setParticipant(selected, player.id, `local:${input.toLocaleLowerCase()}`, input))) }}><input name="label" maxLength={100} aria-label={`${tr('Local identity')} · ${player.name}`} placeholder={tr('Local identity')} /><button disabled={busy}>{tr('Link')}</button></form></div>)}
      </section>
    </> : archiveId ? <p role="status">{tr('Battle not found in this account archive.')}</p> : <>
      <nav className="legacy-actions" aria-label={tr('Archive navigation')}>{(['archive', 'statistics', 'rivalries'] as const).map(value => <button key={value} aria-pressed={section === value} onClick={() => setSection(value)}>{tr(value === 'archive' ? 'Battles' : value === 'statistics' ? 'Player Statistics' : 'Rivalries — Head to Head')}</button>)}</nav>
      {section === 'archive' && presetError && <p role="alert">{tr('Could not load battle presets.')}</p>}
      {section === 'archive' && presets.length > 0 && <section className="panel"><h2>{tr('Battle presets')}</h2>{presets.map(preset => <div className="legacy-actions" key={preset.id}>
        <Link className="button" to={`/battle/setup?preset=${encodeURIComponent(preset.id)}`}>{preset.name}</Link>
        <button type="button" disabled={busy} onClick={() => void act(() => setBattlePresetPinned(owner, preset.id, !preset.pinned))}>{tr(preset.pinned ? 'Unpin from Command Hub' : 'Pin to Command Hub')}</button>
      </div>)}</section>}
      {section === 'archive' ? <div className="legacy-grid">{records.length === 0 && <section className="legacy-empty">
          <AppIcon name="log" />
          <p>{tr('No completed battles in this archive yet.')}</p>
          <Link className="button button--gold" to="/battle/setup">{tr('New battle')}<AppIcon name="next" /></Link>
        </section>}{records.map(record => {
        const facts = archiveFacts(record)
        return <article key={record.id} className="panel legacy-card"><span className="eyebrow">{facts.format} · {new Date(facts.endedAt).toLocaleDateString()}</span><h2 className="sr-only">{record.session.setup.players.map(p => p.name).join(' · ')}</h2><ol className="legacy-ranks">{facts.report.ranking.map(row => <li key={row.playerId}>
          <span>{row.name}<small>{row.faction}</small></span><strong>{row.vp} VP</strong>
        </li>)}</ol><strong>{tr(facts.report.winnerPlayerIds.length > 1 ? 'Draw' : 'Winner')}: {facts.report.ranking.filter(r => facts.report.winnerPlayerIds.includes(r.playerId)).map(r => r.name).join(' / ') || '—'}</strong><small>{tr('Rounds')}: {facts.report.roundsPlayed} · {facts.durationMs === null ? tr('Duration unknown') : `${Math.round(facts.durationMs / 60000)} min`}</small><div className="legacy-actions">{campaignLinks(record.id)}</div>{!facts.reliable && <small>{tr('Incomplete historical data')}</small>}<div className="legacy-entry-actions">
          <Link className="button" to={`/archive/${encodeURIComponent(record.id)}`}>{tr('Open battle')}<AppIcon name="next" /></Link>
          <Link className="button" to={`/battle/setup?rematch=${encodeURIComponent(record.id)}`}>{tr('Play Rematch')}</Link>
        </div></article>
      })}</div> : <>
        <div className="legacy-actions"><label>{tr('Format')}<select aria-label={tr('Format')} value={format} onChange={e => setFormat(e.target.value as BattleFormat)}>{(['1v1', 'FFA', '2v2'] as const).map(f => <option key={f}>{f}</option>)}</select></label><label>{tr('Player')}<select aria-label={tr('Player')} value={identity} onChange={e => setIdentity(e.target.value)}>{[...identities].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>{section === 'rivalries' && <label>{tr('Opponent')}<select aria-label={tr('Opponent')} value={opponent} onChange={e => setOpponent(e.target.value)}><option value="">{tr('Choose opponent')}</option>{[...identities].filter(([id]) => id !== identity).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}</div>
        {format === 'FFA' && <p>{tr('FFA results describe the whole battle. A higher VP than one opponent is not a head-to-head victory. Margin is measured against the best opposing score.')}</p>}
        <div className="legacy-grid legacy-kpis">{[[tr('Battles'), stats.count], [tr('Wins / losses / draws'), `${stats.wins} / ${stats.losses} / ${stats.draws}`], [tr('Win rate'), stats.winRate === null ? '—' : `${Math.round(stats.winRate * 100)}%`], [tr('Average VP'), number(stats.averageVp)], [tr('Average VP difference'), number(stats.averageMargin)]].map(([name, value]) => <article className="panel" key={name}><small>{name}</small><strong>{value}</strong></article>)}</div>
        <section className="panel"><h2>{tr(section === 'rivalries' ? 'Last five shared battles' : 'Results over time')}</h2>{resultTable(section === 'rivalries' ? rows.slice(0, 5) : rows)}{section === 'rivalries' && rows.length > 0 && <div>{tr('Closest battle')}: {resultTable([...rows].sort((a, b) => Math.abs(a.margin) - Math.abs(b.margin)).slice(0, 1))}{tr('Largest victory')}: {resultTable(rows.filter(row => row.result === 'win').sort((a, b) => b.margin - a.margin).slice(0, 1))}</div>}</section>
        <section className="panel"><h2>{tr('Faction & Army Performance')}</h2>{[...stats.factions, ...stats.armies].map((row, i) => <p key={`${row.name}:${i}`}><strong>{row.name}</strong> · {row.battles} {tr('battles')} · {row.wins} {tr('wins')} · {number(row.averageVp)} VP</p>)}</section>
        <section className="panel"><h2>{tr('Recorded unit contribution')}</h2><p>{tr('Damage is partial; — means unknown. Points are estimated net losses. Survival uses recorded final state. Repeated units count as separate deployments.')}</p><div className="legacy-table"><table><thead><tr>{['Unit', 'Faction', 'Confirmed damage', 'Models destroyed', 'Unit eliminations', 'Estimated points destroyed', 'Mission actions', 'Mission VP', 'Survival', 'Deaths'].map(label => <th key={label}>{tr(label)}</th>)}</tr></thead><tbody>{units.map(unit => <tr key={`${unit.faction}:${unit.name}`}><th>{unit.name}</th><td>{unit.faction}</td><td>{unit.damage ?? '—'}</td><td>{unit.models}</td><td>{unit.kills}</td><td>{number(unit.points)}</td><td>{unit.actions}</td><td>{unit.missionVp ?? '—'}</td><td>{Math.round(unit.survived / unit.battles * 100)}%</td><td>{unit.deaths}</td></tr>)}</tbody></table></div></section>
        {section === 'rivalries' && <section className="panel"><h2>{tr('Direct recorded engagements')}</h2>{rivalry.flatMap(row => row.direct.map((e, i) => <p key={`${row.record.id}:${i}`}>{e.attacker?.name ?? tr('Unknown unit')} → {e.target.name}: {e.modelsDestroyed} {tr('models')} · {e.kills} {tr('eliminations')}</p>))}</section>}
      </>}
    </>}
  </main>
}
