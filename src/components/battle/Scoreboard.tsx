import { useEffect, useState } from 'react'
import { useSharedSessionStore } from '../../multiplayer/sharedSessionStore'
import { timeStatistics, formatClock } from '../../features/battleClock/model'
import { t as tr } from '../../features/i18n/locale'
import { armyForPlayer, themeStyle } from '../../features/factionVisuals/themes'
import { resolveTheme, useVisualPreferences } from '../../features/factionVisuals/preferences'
import { PlayerFactionMarks, Standard } from '../../features/factionVisuals/components'
import { totalScore } from '../../domain/battle/selectors'
import { doublesForceForPlayer, doublesScorekeeperId } from '../../domain/battle/doubles'
import type { BattleEventInput, BattleSession } from '../../domain/battle/types'
import { CAULDRON_RULESET_ID } from '../../rulesets/cauldronFFA3'
import type { LiveBattleFeedback } from './useLiveBattleFeedback'
import './battleExperience.css'

type ScoreboardProps = {
  session: BattleSession
  rivalPlayerId?: string | null
  dispatch: (event: BattleEventInput) => void
  sharedMode?: boolean
  viewerPlayerId?: string | null
  feedback?: LiveBattleFeedback
}

export function Scoreboard({
  session,
  rivalPlayerId,
  dispatch,
  sharedMode = false,
  viewerPlayerId = null,
  feedback,
}: ScoreboardProps) {
  const prefs = useVisualPreferences(s=>s.preferences)
  const cauldron = session.setup.rulesetId === CAULDRON_RULESET_ID
  const leadingScore = Math.max(...session.state.turnOrder.map(id => totalScore(session.state.players[id])))
  const viewerSideId = viewerPlayerId ? doublesScorekeeperId(session.setup, viewerPlayerId) : null
  const orderedPlayerIds = sharedMode && viewerSideId && session.state.turnOrder.includes(viewerSideId)
    ? [viewerSideId, ...session.state.turnOrder.filter((playerId) => playerId !== viewerSideId)]
    : session.state.turnOrder

  return (
    <section className="scoreboard" data-sides={orderedPlayerIds.length} aria-label={tr("Player scores and command points")}>
      {orderedPlayerIds.map((playerId) => {
        const player = session.state.players[playerId]
        const playerIndex = Math.max(0, session.state.turnOrder.indexOf(playerId))
        const active = playerId === session.state.activePlayerId
        const rival = playerId === rivalPlayerId
        const force = doublesForceForPlayer(session.setup, playerId)
        const armies = (force?.memberPlayerIds ?? [playerId]).flatMap(id=>armyForPlayer(session,id) ?? [])
        const name = force?.name ?? player.name
        const members = force?.memberPlayerIds.map((id) => session.state.players[id].name).join(' + ')
        const viewer = sharedMode && playerId === viewerSideId
        const canEditCp = !sharedMode || viewer
        const role = viewer ? active ? 'You · Active' : 'You' : active ? 'Active' : rival ? 'Rival' : 'Opponent'
        const delta = feedback?.scoreDeltas[playerId]
        return (
          <article
            className={`score-card score-card--player-${playerIndex}${active ? ' is-active' : ''}${rival ? ' is-rival' : ''}${viewer ? ' is-viewer' : ''}${leadingScore > 0 && totalScore(player) === leadingScore ? ' is-leading' : ''}`}
            style={themeStyle(resolveTheme(armies[0],prefs))}
            key={playerId}
            aria-label={tr(`${name}${active ? ' · active turn' : ''}`, "{0}{1}")}
          >
            <div className="standard-strip">{armies.map((army,i)=><Standard key={i} army={army}/>)}</div>
            <div className="score-card__identity">
              <PlayerFactionMarks session={session} playerId={playerId} />
              <div className="score-card__name"><i aria-hidden="true" />{name}</div>
              <span className="score-card__role">{tr(role)} {session.battleClock && <SideClock session={session} id={playerId} />}</span>
              <small>{[members, armies.map(a=>a.faction).join(' + ') || player.faction].filter(Boolean).join(' · ')}</small>
              <small className="standard-name">{armies.map(a=>a.name).join(' + ')}</small>
            </div>
            <div className="score-card__numbers compact-controls compact-controls--cp">
              <div className="score-card__metric score-card__metric--vp">
                <strong key={delta ? feedback?.id : 'steady'} className={delta ? 'live-score-pulse' : ''}>{totalScore(player)}</strong>
                <span>{tr('VP')}</span>
                {Boolean(delta) && <small className="live-score-delta" role="status">{Number(delta) > 0 ? '+' : ''}{delta}</small>}
              </div>
              {canEditCp && <button
                type="button" aria-label={tr(`Spend 1 CP for ${name}`, "Spend 1 CP for {0}")}
                onClick={() => dispatch({ type: 'CP_SPENT', payload: { playerId, amount: 1 } })}
              >−</button>}
              <div className="score-card__metric score-card__metric--cp" aria-label={tr(`Command points for ${name}: ${player.cp} CP`, "Command points for {0}: {1} CP")}>
                <strong>{player.cp}</strong>
                <span>{tr('CP')}</span>
              </div>
              {canEditCp && <button
                type="button" aria-label={tr(`Gain 1 CP for ${name}`, "Gain 1 CP for {0}")}
                onClick={() => dispatch({ type: 'CP_GAINED', payload: { playerId, amount: 1 } })}
              >+</button>}
            </div>
            {!cauldron && canEditCp && <div className="compact-controls compact-controls--vp">
              <button
                type="button" aria-label={tr(`Remove 1 VP from ${player.name}`, "Remove 1 VP from {0}")}
                onClick={() => dispatch({ type: 'SCORE_ADJUSTED', payload: { playerId, category: 'adjustment', delta: -1 } })}
              >{tr("−VP")}</button>
              <button
                type="button" aria-label={tr(`Add 1 VP to ${player.name}`, "Add 1 VP to {0}")}
                onClick={() => dispatch({ type: 'SCORE_ADJUSTED', payload: { playerId, category: 'adjustment', delta: 1 } })}
              >{tr("+VP")}</button>
            </div>}
          </article>
        )
      })}
    </section>
  )
}

function SideClock({session,id}:{session:BattleSession;id:string}) {
  const anchor=useSharedSessionStore(s=>s.membership?.battleId===session.setup.gameId?s.clockAnchor:null)
  const [,refresh]=useState(0)
  useEffect(()=>{
    if(!session.battleClock?.running)return
    const handle=setInterval(()=>refresh(tick=>tick+1),1000)
    return ()=>clearInterval(handle)
  },[session.battleClock?.running])
  const now=anchor?anchor.serverNow+performance.now()-anchor.monotonicAt:Date.now()
  const row=timeStatistics(session.battleClock,now).find(b=>b.playerIds.includes(id))
  return row?<time className="side-clock">{formatClock(row.remainingMs)}</time>:null
}
