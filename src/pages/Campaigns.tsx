import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { liveQuery } from 'dexie'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { database } from '../persistence/storage'
import { useRosterScope } from '../features/armyLibrary/scope'
import { t as tr } from '../features/i18n/locale'
import { legacyOwner, listArchive, prepareArchive } from '../features/battleLegacy/repository'
import { archiveFacts, type ArchiveRecord, type BattleFormat } from '../features/battleLegacy/archive'
import { appendCampaignEvent, archiveSourceSignature, campaignBattle, campaignProjection, createCampaign, activeCampaignBattles, type Campaign, type CampaignParticipant } from '../features/campaigns/model'
import { cloudCampaigns, resolveCampaignConflict, saveCampaign, syncCampaign } from '../features/campaigns/repository'
import { AppIcon } from '../components/AppIcon'
import { SectorMap } from '../features/campaigns/SectorMap'
import { useRemote } from '../features/social/hooks'
import { errorText, social, type Friend } from '../features/social/api'
import { createPortableUuid } from '../multiplayer/uuid'
import '../features/battleLegacy/legacy.css'

const FORMATS: BattleFormat[] = ['1v1', 'FFA', '2v2']
export default function Campaigns() {
 const account = useRosterScope(s => s.userId), owner = account ?? 'guest', self = account ?? 'local:self'
 const { campaignId } = useParams(), navigate = useNavigate()
 const [local, setLocal] = useState<Campaign[]>([]), [archive, setArchive] = useState<ArchiveRecord[]>([]), [friends, setFriends] = useState<Friend[]>([])
 const [error, setError] = useState(''), [busy, setBusy] = useState(false), [conflict, setConflict] = useState<Campaign | null>(null)
 const [selectedLocation, setSelectedLocation] = useState(''), [battleId, setBattleId] = useState('')
 const [creating, setCreating] = useState(false), [name, setName] = useState(''), [description, setDescription] = useState(''), [homebrew, setHomebrew] = useState('')
 const [participants, setParticipants] = useState<CampaignParticipant[]>([]), [selectedIds, setSelectedIds] = useState<string[]>([self]), [newName, setNewName] = useState('')
 const [count, setCount] = useState(6), [target, setTarget] = useState(20), [victoryType, setVictoryType] = useState<'points' | 'locations'>('points'), [unlock, setUnlock] = useState(false)
 const [rules, setRules] = useState<Campaign['rules']>(() => Object.fromEntries(FORMATS.map(f => [f, { winPoints:3, drawPoints:1, transferControl:true }])) as Campaign['rules'])
 const remote = useRemote(async () => ({ forOwner:owner, items:await cloudCampaigns(owner) }), [owner], true)
 useEffect(() => {
  setLocal([]); setArchive([]); setFriends([]); setParticipants([]); setCreating(false); setConflict(null); setSelectedIds([self])
  void prepareArchive(owner).catch(e => setError(errorText(e)))
  const a = liveQuery(() => database.campaigns.where('ownerId').equals(owner).toArray()).subscribe({ next: setLocal, error:e => setError(errorText(e)) })
  const b = liveQuery(() => database.battleArchive.where('ownerId').equals(owner).toArray()).subscribe({ next:setArchive, error:e => setError(errorText(e)) })
  let live = true
  if (account) void social<Friend[]>(owner, 'friends').then(rows => { if (live) setFriends(rows.filter(r => r.status === 'accepted')) }).catch(() => {})
  return () => { live = false; a.unsubscribe(); b.unsubscribe() }
 }, [owner])
 const campaigns = [...local.filter(c => c.ownerId === owner), ...(remote.data?.forOwner === owner ? remote.data.items : []).filter(c => !local.some(l => l.id === c.id))]
 const campaign = campaigns.find(c => c.id === campaignId)
 const host = campaign?.ownerId === owner
 const projection = useMemo(() => campaign ? campaignProjection(campaign) : null, [campaign])
 const location = campaign?.locations.find(l => l.id === selectedLocation) ?? campaign?.locations[0]
 const candidates = useMemo(() => {
  const values: CampaignParticipant[] = [{ id:self, name:tr('Me'), faction:'', profileId:account ?? undefined }, ...friends.map(f => ({ id:f.user_id, profileId:f.user_id, name:f.display_name, faction:'' })), ...archive.flatMap(record => Object.entries(record.identities).map(([id, identity]) => ({ id:identity.id, name:identity.label, faction:record.session.setup.players.find(p => p.id === id)?.faction ?? record.session.setup.armies[record.session.setup.players.find(p => p.id === id)?.armyId ?? '']?.faction ?? '' }))), ...participants]
  const map = new Map<string, CampaignParticipant>()
  for (const p of values) { const previous = map.get(p.id); map.set(p.id, { ...previous, ...p, profileId:p.profileId ?? previous?.profileId }) }
  return [...map.values()]
 }, [self, account, friends, archive, participants])
 async function act(action: () => Promise<unknown>) { setBusy(true); setError(''); try { await action() } catch(e) { setError(errorText(e)) } finally { setBusy(false) } }
 async function create(event: FormEvent) {
  event.preventDefault()
  await act(async () => {
   const next = createCampaign({ ownerId:owner, name, description, homebrew, locationCount:count, participants:selectedIds.map(id => candidates.find(p => p.id === id)!), rules, unlockNeighbours:unlock, victory:{ type:victoryType, target } })
   await saveCampaign(next); setCreating(false); navigate(`/campaigns/${next.id}`)
  })
 }
 const names = (ids: string[]) => ids.map(id => campaign?.participants.find(p => p.id === id)?.name ?? id).join(' + ')
 const factions = (ids: string[]) => ids.map(id => campaign?.participants.find(p => p.id === id)?.faction ?? id).join(' + ')
 const active = campaign ? activeCampaignBattles(campaign) : []
 const stale = active.filter(event => { const record = archive.find(r => r.id === event.battleId); return record && (!archiveFacts(record).reliable || archiveSourceSignature(record) !== event.sourceSignature) })
 return <main className="page-shell legacy-page">
  <header className="legacy-hero">
   <div>
    <span className="eyebrow"><AppIcon name="mission" />{tr('All campaigns')} · {campaigns.length}</span>
    <h1>{tr('Narrative Campaigns')}</h1>
   </div>
   <div className="legacy-actions">
    {!campaignId && <button className="button--gold" aria-expanded={creating} onClick={() => setCreating(v => !v)}>{tr('Create campaign')}<AppIcon name="next" /></button>}
    {campaignId && <Link className="button" to="/campaigns">{tr('All campaigns')}</Link>}
    <Link className="button" to="/archive"><AppIcon name="log" />{tr('Battle Archive')}</Link>
   </div>
  </header>
  {!campaignId && !creating && !campaigns.length && !remote.loading && <section className="legacy-empty">
   <AppIcon name="objectives" />
   <p>{tr('A private sector. A shared history. Every conquest comes from a recorded battle.')}</p>
   <small>{tr('Participants · 2–6')} · {tr('Locations')} 3–12</small>
  </section>}
  {error && <p role="alert">{tr(error)}</p>}{account && remote.error && <p role="status">{tr('Shared campaigns could not be loaded. Your local campaigns remain available.')}</p>}
  {!campaignId && creating && <form className="panel campaign-creation" onSubmit={event => void create(event)}>
   <h2>{tr('Create campaign')}</h2><label>{tr('Campaign name')}<input required maxLength={150} value={name} onChange={e => setName(e.target.value)} /></label><label>{tr('Narrative description')}<textarea value={description} maxLength={20000} onChange={e => setDescription(e.target.value)} /></label>
   <fieldset><legend>{tr('Participants · 2–6')}</legend>{candidates.map(p => <div className="legacy-participant" key={p.id}><label><input type="checkbox" checked={selectedIds.includes(p.id)} disabled={p.id === self || selectedIds.length >= 6 && !selectedIds.includes(p.id)} onChange={() => setSelectedIds(ids => ids.includes(p.id) ? ids.filter(id => id !== p.id) : [...ids,p.id])} />{p.name}{p.profileId ? ` · ${tr('Linked account')}` : ''}</label>{selectedIds.includes(p.id) && <label>{tr('Faction')} · {p.name}<input required maxLength={100} value={p.faction} onChange={e => setParticipants(values => [...values.filter(value => value.id !== p.id), { ...p, faction:e.target.value }])} /></label>}</div>)}<div className="legacy-actions"><input aria-label={tr('Local participant name')} value={newName} maxLength={100} onChange={e => setNewName(e.target.value)} /><button type="button" disabled={!newName.trim() || selectedIds.length >= 6} onClick={() => { const id=`local:${newName.trim().toLocaleLowerCase()}`; setParticipants(values => [...values.filter(p => p.id !== id), { id, name:newName.trim(), faction:'' }]); setSelectedIds(ids => ids.includes(id) ? ids : [...ids,id]); setNewName('') }}>{tr('Add local participant')}</button></div></fieldset>
   <div className="legacy-actions"><label>{tr('Locations')}<input type="number" min={3} max={12} value={count} onChange={e => setCount(Number(e.target.value))} /></label><label>{tr('Victory condition')}<select aria-label={tr('Victory condition')} value={victoryType} onChange={e => setVictoryType(e.target.value as typeof victoryType)}><option value="points">{tr('Campaign points')}</option><option value="locations">{tr('Controlled locations')}</option></select></label><label>{tr('Victory target')}<input type="number" min={1} max={1000} value={target} onChange={e => setTarget(Number(e.target.value))} /></label></div>
   <fieldset><legend>{tr('Explicit campaign rules')}</legend><p>{tr('A unique winning side receives win points × strategic value per winning participant. Tied leaders receive draw points without changing control. In 2v2 both winning commanders share control; FFA uses the whole-match result.')}</p>{FORMATS.map(format => <div className="legacy-actions" key={format}><strong>{format}</strong><label>{tr('Win points')} · {format}<input type="number" min={0} max={100} value={rules[format].winPoints} onChange={e => setRules(r => ({...r,[format]:{...r[format],winPoints:Number(e.target.value)}}))} /></label><label>{tr('Draw points')} · {format}<input type="number" min={0} max={100} value={rules[format].drawPoints} onChange={e => setRules(r => ({...r,[format]:{...r[format],drawPoints:Number(e.target.value)}}))} /></label><label><input type="checkbox" checked={rules[format].transferControl} onChange={e => setRules(r => ({...r,[format]:{...r[format],transferControl:e.target.checked}}))} />{tr('Winner takes control')} · {format}</label></div>)}<label><input type="checkbox" checked={unlock} onChange={e => setUnlock(e.target.checked)} />{tr('Start with one location; victories unlock adjacent locations')}</label></fieldset>
   <label>{tr('Optional homebrew · narrative only; no automatic battle bonuses')}<textarea value={homebrew} maxLength={20000} onChange={e => setHomebrew(e.target.value)} /></label><button className="button--gold" disabled={busy}>{tr('Create private campaign')}</button>
  </form>}
  {!campaignId && <div className="legacy-grid">{campaigns.map(c => <article className="panel legacy-card" key={c.id}>
    <span className="eyebrow">{tr('Battles')} · {activeCampaignBattles(c).length}</span>
    <h2>{c.name}</h2><p>{c.description}</p><small>{c.participants.map(p => p.faction).join(' · ')}</small><Link className="button" to={`/campaigns/${c.id}`}>{tr('Open campaign')}</Link></article>)}</div>}
  {campaignId && !campaign && <p role="status">{remote.loading ? tr('Narrative Campaigns') + '…' : tr('Campaign unavailable in this account or connection.')}</p>}
  {campaign && projection && location && <>
   <section className="panel"><span className="eyebrow">{host ? tr('Campaign host') : tr('Private campaign · participant view')}</span><h2>{campaign.name}</h2><p>{campaign.description}</p><small>{tr('Victory condition')}: {campaign.victory.target} {tr(campaign.victory.type === 'points' ? 'Campaign points' : 'Controlled locations')}</small><p>{tr('Campaign effects never change standard battle rules.')}</p><details><summary>{tr('Explicit campaign rules')}</summary><p>{tr('Campaign effects follow confirmation order. Revoking an earlier result recomputes dependent territory changes.')}</p><p>{tr('A unique winning side receives win points × strategic value per winning participant. Tied leaders receive draw points without changing control. In 2v2 both winning commanders share control; FFA uses the whole-match result.')}</p>{FORMATS.map(f => <p key={f}>{f}: {tr('Win points')} {campaign.rules[f].winPoints} · {tr('Draw points')} {campaign.rules[f].drawPoints} · {tr('Winner takes control')}: {tr(campaign.rules[f].transferControl ? 'Yes' : 'No')}</p>)}</details>{campaign.homebrew && <details><summary>{tr('Optional homebrew')}</summary><p>{campaign.homebrew}</p></details>}<div className="legacy-actions">{host && account && <button disabled={busy} onClick={() => void act(async () => { const result=await syncCampaign(campaign); setConflict(result.conflict ?? null); await remote.refresh() })}>{tr('Sync private campaign')}</button>}<button disabled={remote.loading} onClick={() => void remote.refresh()}>{tr('Refresh shared campaigns')}</button></div><small>{tr('Only linked participant accounts can read a shared campaign. Sharing sends campaign text and aggregate battle results, never full rosters, private notes or hidden cards.')}</small></section>
   {host && account && <details className="panel"><summary>{tr('Participant account access')}</summary><p>{tr('Access changes take effect after syncing the campaign. The host always retains access.')}</p>{campaign.participants.map(p => <label key={p.id}>{p.name}<select aria-label={`${tr('Account access')} · ${p.name}`} value={p.profileId ?? ''} disabled={busy || p.profileId === owner} onChange={e => void act(() => saveCampaign({...campaign,participants:campaign.participants.map(person => person.id === p.id ? {...person,profileId:e.target.value || undefined} : person),mutationId:createPortableUuid()},campaign.mutationId))}><option value="">{tr('No linked account')}</option>{[...new Map([...candidates.filter(c => c.profileId).map(c => [c.profileId!,c.name] as const), ...(p.profileId ? [[p.profileId,p.name] as const] : [])]).entries()].map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>)}</details>}
   {conflict && host && <section className="panel"><h3>{tr('Campaign sync conflict')}</h3><p>{tr('Local chapters / events')}: {campaign.events.length} · {tr('Cloud chapters / events')}: {conflict.events.length}</p><div className="legacy-actions"><button onClick={() => void act(async () => { await resolveCampaignConflict(campaign,conflict,'cloud');setConflict(null) })}>{tr('Use cloud version')}</button><button onClick={() => void act(async () => { await resolveCampaignConflict(campaign,conflict,'local');setConflict(null) })}>{tr('Keep local version for next sync')}</button></div></section>}
   <div className="campaign-theatre">
   <SectorMap campaign={campaign} selected={location.id} onSelect={setSelectedLocation} />
   <section className="panel sector-location"><span className="eyebrow">{tr(location.type)} · {tr('Strategic value')}: {location.value}</span><h2>{location.name}</h2><p>{location.description}</p><dl><dt>{tr('Current controller')}</dt><dd>{factions(projection.control[location.id]) || tr('Neutral')}</dd><dt>{tr('Previous controller')}</dt><dd>{factions(projection.history.filter(h => h.locationId === location.id).at(-1)?.previous ?? []) || tr('Neutral')}</dd><dt>{tr('Last battle')}</dt><dd>{projection.lastBattle[location.id]?.scores.map(s => `${factions(s.participantIds)}: ${s.vp} VP`).join(' / ') ?? '—'}</dd></dl>
    {host && <details><summary>{tr('Edit location description')}</summary><form key={location.id} onSubmit={e => { e.preventDefault();const data=new FormData(e.currentTarget);void act(() => saveCampaign({...campaign,locations:campaign.locations.map(l => l.id === location.id ? {...l,name:String(data.get('name')).trim().slice(0,100),description:String(data.get('description')).slice(0,2000)} : l),mutationId:createPortableUuid()},campaign.mutationId)) }}><label>{tr('Location name')}<input required name="name" defaultValue={location.name} maxLength={100} /></label><label>{tr('Description')}<textarea name="description" defaultValue={location.description} maxLength={2000} /></label><button disabled={busy}>{tr('Save')}</button></form></details>}
    <h3>{tr('Control history')}</h3>{projection.history.filter(h => h.locationId === location.id).map(h => <p key={h.eventId}>{new Date(h.date).toLocaleDateString()} · {factions(h.previous) || tr('Neutral')} → {factions(h.current)}</p>)}
   </section>
   </div>
   <section className="panel"><h2>{tr('Campaign standings')}</h2><div className="legacy-table"><table><thead><tr><th>{tr('Participant')}</th><th>{tr('Faction')}</th><th>{tr('Campaign points')}</th><th>{tr('Controlled locations')}</th></tr></thead><tbody>{campaign.participants.map(p => <tr key={p.id}><th>{p.name}{projection.winners.includes(p.id) ? ` · ${tr('Victory target reached')}` : ''}</th><td>{p.faction}</td><td>{projection.points[p.id]}</td><td>{projection.territories[p.id]}</td></tr>)}</tbody></table></div></section>
   {host && <section className="panel"><h2>{tr('Assign an archived battle')}</h2><p>{tr('The host confirms the result and location. All participants must be linked to this campaign. No standard-game bonuses are added.')}</p><form onSubmit={e => {e.preventDefault();const record=archive.find(r => r.id === battleId);if(record)void act(() => saveCampaign(appendCampaignEvent(campaign,campaignBattle(campaign,record,location.id)),campaign.mutationId))}}><label>{tr('Archived battle')}<select aria-label={tr('Archived battle')} required value={battleId} onChange={e => setBattleId(e.target.value)}><option value="">{tr('Choose battle')}</option>{archive.filter(r => archiveFacts(r).reliable && !active.some(e => e.battleId === r.id)).map(r => <option key={r.id} value={r.id}>{r.session.setup.players.map(p => p.name).join(' / ')} · {archiveFacts(r).report.ranking.map(p => p.vp).join('–')} VP</option>)}</select></label><p>{tr('Selected location')}: {location.name}</p><button disabled={busy || !battleId || !projection.unlocked.includes(location.id)}>{tr('Confirm campaign result')}</button></form></section>}
   {projection.suppressed.length > 0 && <p role="alert">{tr('An earlier conquest was withdrawn. Results at currently locked locations remain in the timeline but have no campaign effect. Review and reassign them explicitly.')}</p>}
   {stale.length > 0 && <p role="alert">{tr('An archived source result changed. Withdraw its campaign result and assign the corrected battle again.')}</p>}
   <section className="panel"><h2>{tr('Campaign Timeline')}</h2>{campaign.events.map(event => <article className="campaign-chapter" key={event.id}><span className="eyebrow">{event.type === 'chapter' ? tr('Fiction · manual chapter') : tr('Recorded campaign event')} · {new Date(event.date).toLocaleDateString()}</span>{event.type === 'chapter' ? <><h3>{event.title}</h3><p>{event.text}</p></> : event.type === 'revoke' ? <p>{tr('Result withdrawn')}: {event.reason}</p> : <><h3>{campaign.locations.find(l => l.id === event.locationId)?.name} · {event.format}</h3><p>{event.scores.map(s => `${factions(s.participantIds)}: ${s.vp} VP`).join(' / ')}</p><p>{tr(event.outcome === 'draw' ? 'Draw' : 'Winner')}: {factions(event.winnerIds)}</p>{!active.some(e => e.id === event.id) && <small>{tr('Result withdrawn')}</small>}{host && active.some(e => e.id === event.id) && <button disabled={busy} onClick={() => void act(() => saveCampaign(appendCampaignEvent(campaign,{ id:createPortableUuid(),type:'revoke',battleId:event.battleId,reason:'Host withdrew campaign result',date:new Date().toISOString() }),campaign.mutationId))}>{tr('Withdraw campaign result')}</button>}</>}</article>)}</section>
   {host && <form className="panel" onSubmit={e => {e.preventDefault();const f=e.currentTarget,d=new FormData(f);void act(async () => {await saveCampaign(appendCampaignEvent(campaign,{id:createPortableUuid(),type:'chapter',title:String(d.get('title')).slice(0,150),text:String(d.get('text')).slice(0,20000),date:new Date().toISOString()}),campaign.mutationId);f.reset()})}}><h2>{tr('Add narrative chapter')}</h2><label>{tr('Chapter title')}<input name="title" required maxLength={150} /></label><label>{tr('Fictional narrative · separate from recorded battle facts')}<textarea name="text" required maxLength={20000} /></label><button disabled={busy}>{tr('Save chapter')}</button></form>}
  </>}
 </main>
}
