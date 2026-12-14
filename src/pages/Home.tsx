import { t as tr } from '../features/i18n/locale'
import { useRosterLibrary } from '../features/armyLibrary/repository'
import { DeleteRosterButton } from '../features/armyLibrary/DeleteRosterButton'
import { useRosterScope } from '../features/armyLibrary/scope'
import { ArmyBanner } from '../features/factionVisuals/components'
import { VisualPreferences } from '../features/factionVisuals/VisualPreferences'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppIcon, type AppIconName } from '../components/AppIcon'
import { FormatGlyph } from '../components/ui/FormatGlyph'
import { doublesForceForPlayer } from '../domain/battle/doubles'
import './launch.css'
import { totalScore } from '../domain/battle/selectors'
import type { BattleSession } from '../domain/battle/types'
import {
  getLatestActiveBattle,
  listRecentBattles,
  type StoredBattle,
} from '../persistence/database'
import { CAULDRON_RULESET_ID } from '../rulesets/cauldronFFA3'
import { rulesForSession } from '../rulesets/rulesSource'
import { RulesSourceBadge } from '../components/ui/RulesSourceBadge'
import { setBattlePresetPinned, useBattlePresets } from '../features/battleLegacy/presets'

function statusLabel(status: StoredBattle['status']): string {
  if (status === 'completed') return 'Completed'
  if (status === 'abandoned') return 'Abandoned · no winner declared'
  return 'Active'
}

function HomeTool({ icon, label, to }: { icon: AppIconName; label: string; to: string }) {
  return <Link className="home-action home-tool" to={to}>
    <AppIcon name={icon} /><strong>{tr(label)}</strong><AppIcon name="chevron" />
  </Link>
}

function sideName(session: BattleSession, playerId: string) {
  return doublesForceForPlayer(session.setup, playerId)?.name ?? session.state.players[playerId].name
}

function ResumeBattle({ session }: { session: BattleSession }) {
  const { activePlayerId, turnOrder, players, round, maxRounds, phase } = session.state
  return <Link className="home-action launch-scene" to={`/battle/${session.setup.gameId}`}>
    <span className="launch-meta">
      <span className="eyebrow">{tr('Active battle')}</span>
      <RulesSourceBadge source={rulesForSession(session).source} />
    </span>
    <strong className="launch-scene-title">{tr(phase.replaceAll('_', ' '))}</strong>
    <span className="launch-progress">{tr('Round')} {round}/{maxRounds} · {tr(`${sideName(session, activePlayerId)} turn`, '{0} turn')}</span>
    <span className="launch-score" role="group" aria-label={tr('Active battle score')}>
      {turnOrder.map((id, index) => <span key={id} style={{ borderColor: `var(--player-${index})` }}>
        {sideName(session, id)}<strong>{totalScore(players[id])} <small>VP</small></strong>
      </span>)}
    </span>
    <span className="launch-cta">{tr('Resume battle')}<AppIcon name="next" /></span>
  </Link>
}

const formats = [
  ['duel', 'Duel 1v1', '2 players'],
  ['doubles2v2', 'Doubles 2v2', '4 players'],
  ['ffa3', 'FFA 3', '3 players'],
] as const

export default function Home() {
  const { rows: armies, loading: loadingArmies, error: rosterError } = useRosterLibrary()
  const owner = useRosterScope((s) => s.userId)
  const presetOwner = owner ?? 'guest'
  const { presets, error: presetError } = useBattlePresets(presetOwner)
  const pinnedPresets = presets.filter((preset) => preset.pinned)
  const [activeBattle, setActiveBattle] = useState<BattleSession | null>(null)
  const [recentBattles, setRecentBattles] = useState<StoredBattle[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pinErrorOwner, setPinErrorOwner] = useState<string | null>(null)
  const [hosted, setHosted] = useState(false)
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void Promise.all([getLatestActiveBattle(), listRecentBattles(8)])
      .then(([battle, recent]) => {
        setActiveBattle(battle ?? null)
        setRecentBattles(recent.filter((entry) => entry.status !== 'active').slice(0, 5))
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    setHosted(!['localhost', '127.0.0.1'].includes(window.location.hostname))
  }, [])

  async function shareTestLink() {
    const url = window.location.origin
    try {
      if (navigator.share) {
        await navigator.share({ title: 'TabletopHelper', url })
        return
      }
      await navigator.clipboard.writeText(url)
      setShareStatus('copied')
      window.setTimeout(() => setShareStatus('idle'), 1800)
    } catch {
      // Native share cancellation should not interrupt the app.
    }
  }

  async function unpinPreset(id: string) {
    setPinErrorOwner(null)
    try {
      await setBattlePresetPinned(presetOwner, id, false)
    } catch {
      setPinErrorOwner(presetOwner)
    }
  }

  return (
    <main className="page-shell home-page">
      <header className="launch-heading">
        <h1>{tr('Command Hub')}</h1>
      </header>
      <div className="home-command-hub">
        <div className="home-play">
          {loading || loadingArmies
            ? <div className="loading-state" role="status">{tr('Loading your command hub…')}</div>
            : <>
              {activeBattle && <ResumeBattle session={activeBattle} />}
              {armies.length === 0
                ? <Link className="home-action launch-scene" to="/army-import">
                  <span className="eyebrow">{tr('Your first battle')}</span>
                  <strong className="launch-scene-title">New Recruit</strong>
                  <span className="launch-guide">{tr('Import a New Recruit roster or a TabletopHelper backup to get started.')}</span>
                  <span className="launch-cta"><AppIcon name="import" />{tr('Import army')}<AppIcon name="next" /></span>
                </Link>
                : <section aria-labelledby="formats-heading" className={activeBattle ? 'home-formats' : 'home-formats launch-scene'}>
                  <h2 id="formats-heading">{tr('New battle')}</h2>
                  <div className="home-formats-list">
                    {formats.map(([mode, label, size]) => <Link className="home-action" key={mode} to={`/battle/setup?mode=${mode}`}>
                      <FormatGlyph mode={mode} />
                      <strong>{tr(label)}</strong>
                      <span>{tr(size)}</span>
                    </Link>)}
                  </div>
                </section>}
            </>}
        </div>
        <div className="home-tools">
          <HomeTool icon="signal" label="Host or join" to="/shared" />
          <HomeTool icon="objectives" label="Terrain layouts" to="/terrain-layouts" />
          <HomeTool icon="army" label="Army Library" to="/armies" />
          <HomeTool icon="report" label="Battle Archive & Statistics" to="/archive" />
          <HomeTool icon="book" label="Narrative Campaigns" to="/campaigns" />
          <VisualPreferences />
          {hosted && <button className="home-test-link" type="button" onClick={() => void shareTestLink()}>{shareStatus === 'copied' ? tr('App link copied') : tr('Share app link')}</button>}
        </div>
      </div>
      {rosterError && <p className="alert alert--danger" role="alert">{tr(rosterError)}</p>}
      {error && <div className="alert alert--danger" role="alert">{tr("Could not load saved data: ")}{tr(error)}</div>}
      {presetError && <p role="alert">{tr('Could not load battle presets.')}</p>}
      {pinErrorOwner === presetOwner && <p role="alert">{tr('Could not unpin the battle preset.')}</p>}

      {pinnedPresets.length > 0 && <section className="section-block" aria-labelledby="pinned-presets-heading">
        <div className="section-heading"><h2 id="pinned-presets-heading">{tr('Pinned battle presets')}</h2><Link to="/archive">{tr('Battle Archive')}</Link></div>
        <div className="recent-battle-list">
          {pinnedPresets.map((preset) => <article className="panel recent-battle-card" key={preset.id}>
            <div className="recent-battle-card__heading"><h3>{preset.name}</h3><small>{preset.online ? tr('Online multiplayer') : tr('On one device')}</small></div>
            <div className="roster-actions">
              <Link className="button button--small" aria-label={tr(`Use preset ${preset.name}`, 'Use preset {0}')} to={`/battle/setup?preset=${encodeURIComponent(preset.id)}&quick=1`}>{tr('Use preset')}</Link>
              <button className="button button--small" type="button" aria-label={tr(`Unpin ${preset.name}`, 'Unpin {0}')} onClick={() => void unpinPreset(preset.id)}>{tr('Unpin')}</button>
            </div>
          </article>)}
        </div>
      </section>}

      {recentBattles.length > 0 && <section className="section-block recent-battles">
        <div className="section-heading"><div><h2>{tr("Recent battles")}</h2></div></div>
        <div className="recent-battle-list">
          {recentBattles.map((entry) => <article className={`panel recent-battle-card recent-battle-card--${entry.status}`} key={entry.id}>
            <div className="recent-battle-card__heading">
              <div><span className="eyebrow">{tr(statusLabel(entry.status))}</span><h3>{tr("Battle Round ")}{entry.session.state.round}</h3></div>
              <div className="recent-battle-card__format"><RulesSourceBadge source={rulesForSession(entry.session).source} /><span>{entry.session.setup.rulesetId === CAULDRON_RULESET_ID ? tr(rulesForSession(entry.session).title) : entry.session.setup.rulesetId}</span></div>
            </div>
            <div className="recent-battle-card__scores">
              {entry.session.state.turnOrder.map((id) => {
                const player = entry.session.state.players[id]
                return <span key={id}>{sideName(entry.session, id)}<strong>{totalScore(player)} {tr(" VP")}</strong></span>
              })}
            </div>
            <Link className="button button--small" to={`/battle/${entry.id}`}>{tr("View")}</Link>
          </article>)}
        </div>
      </section>}

      <section id="army-library" className="section-block home-armies-section">
        <div className="section-heading"><div><h2>{tr("Saved rosters")}</h2></div>{armies.length > 0 && <Link className="button" to="/army-import">{tr("Import army")}</Link>}</div>
        {loadingArmies ? <div className="loading-state" role="status">{tr("Loading saved rosters…")}</div> : armies.length === 0 ? (
          <div className="empty-state"><h3>{tr("Your rosters start here")}</h3><p>{tr("Import a New Recruit JSON file. Your armies stay available on this device for your next battle.")}</p></div>
        ) : (
          <div className="army-library">
            {armies.map(({ army }) => (
              <article className="panel library-card" key={army.id}>
                <ArmyBanner army={army} />
                <div><h3>{army.faction}</h3><p>{army.name}</p></div>
                <div className="library-card__facts"><strong>{army.totalPoints}</strong><span>{tr("PTS")}</span><strong>{army.units.length}</strong><span>{tr("UNITS")}</span></div>
                <div className="roster-actions">
                  <Link className="button button--small" to={`/army/${encodeURIComponent(army.id)}/appearance`}>{tr("Appearance & photos")}</Link>
                  <Link className="button button--small" to={`/army/${encodeURIComponent(army.id)}`}>{tr("Open / Edit")}</Link>
                  <Link className="button button--small" to={`/battle/setup?armyId=${encodeURIComponent(army.id)}`}>{tr("Use")}</Link>
                  <DeleteRosterButton key={`${owner}:${army.id}`} army={army} owner={owner} />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
