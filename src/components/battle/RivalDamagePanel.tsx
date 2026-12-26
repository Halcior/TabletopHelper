import { usesFfaV2 } from '../../rulesets/cauldronFFA3/ffaV2'
import { t as tr } from '../../features/i18n/locale'
import { selectRecentUnits } from '../../domain/battle/recentUnits'
import { CombatControls } from './CombatControls'
import { getSharedRuntimeMembership } from '../../multiplayer/sharedRuntime'
import { doublesScorekeeperId } from '../../domain/battle/doubles'
import { buildBattleChronicle } from '../../domain/battle/chronicle'
import { useEffect, useMemo, useState } from 'react'
import type { BattleEvent, BattleEventInput, BattleSession } from '../../domain/battle/types'
import { CAULDRON_SECONDARY_BY_ID } from '../../rulesets/cauldronFFA3/secondaryDefinitions'
import type { SecondaryId } from '../../rulesets/cauldronFFA3/secondaryTypes'
import { useBattleStore } from '../../stores/battleStore'
import { isOfficialFfa } from '../../rulesets/cauldronFFA3/officialSecondaryFFA'

type DamageNotice = {
  title: string
  victimPlayerId: string
  unitId: string
  eventCountBefore: number
  resolved: boolean
  actionId?: string
  unitDestroyed?: boolean
  secondaryResults?: Array<{ name: string; vp: number }>
  secondaryChoiceRequired?: boolean
}

function casualtyEvent(event: BattleEvent, attackerPlayerId: string, victimPlayerId: string, unitId: string): boolean {
  if (event.type !== 'UNIT_COMBAT_RESOLVED' && event.type !== 'UNIT_MODEL_DESTROYED' && event.type !== 'UNIT_WOUNDS_CHANGED' && event.type !== 'UNIT_DESTROYED') return false
  return event.payload.playerId === victimPlayerId
    && event.payload.unitId === unitId
    && event.payload.destroyedByPlayerId === attackerPlayerId
}

function secondaryResults(events: BattleEvent[], playerId: string): Array<{ name: string; vp: number }> {
  return events.flatMap((event) => {
    if (event.type !== 'RULESET_EVENT' || event.payload.action !== 'SECONDARY_COMPLETED') return []
    const data = event.payload.data
    if (!data || typeof data !== 'object') return []
    const typed = data as { playerId?: unknown; cardId?: unknown; pointsAwarded?: unknown }
    if (typed.playerId !== playerId || typeof typed.cardId !== 'string' || typeof typed.pointsAwarded !== 'number') return []
    if (!(typed.cardId in CAULDRON_SECONDARY_BY_ID)) return []
    const cardId = typed.cardId as SecondaryId
    return [{ name: CAULDRON_SECONDARY_BY_ID[cardId].name, vp: typed.pointsAwarded }]
  })
}

export function RivalDamagePanel({
  session,
  attackerPlayerId,
  currentRivalPlayerId,
  dispatch,
}: {
  session: BattleSession
  attackerPlayerId: string
  currentRivalPlayerId?: string | null
  dispatch: (event: BattleEventInput) => void
}) {
  const attacker = session.state.players[attackerPlayerId]
  const opponentIds = session.setup.doubles
    ? session.setup.players.map((player) => player.id).filter((playerId) => doublesScorekeeperId(session.setup, playerId) !== doublesScorekeeperId(session.setup, attackerPlayerId))
    : session.state.turnOrder.filter((playerId) => playerId !== attackerPlayerId && Boolean(session.state.players[playerId]))
  const defaultVictimId = currentRivalPlayerId && opponentIds.includes(currentRivalPlayerId)
    ? currentRivalPlayerId
    : opponentIds[0] ?? ''
  const [victimPlayerId, setVictimPlayerId] = useState(defaultVictimId)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState<DamageNotice | null>(null)
  const [unitChoices, setUnitChoices] = useState<Record<string, string>>({})
  const setupAttacker = session.setup.players.find((player) => player.id === attackerPlayerId)
  const attackingUnits = setupAttacker?.armyId ? session.setup.armies[setupAttacker.armyId]?.units ?? [] : []
  const lastAttributed = [...session.state.events].reverse().find((event) => (event.type === 'UNIT_COMBAT_RESOLVED' || event.type === 'UNIT_DESTROYED' || event.type === 'UNIT_MODEL_DESTROYED' || event.type === 'UNIT_WOUNDS_CHANGED') && event.payload.destroyedByPlayerId === attackerPlayerId && event.payload.attackerUnitId)
  const suggestion = lastAttributed && 'attackerUnitId' in lastAttributed.payload ? lastAttributed.payload.attackerUnitId ?? '' : ''
  const chosenUnitId = unitChoices[attackerPlayerId] ?? suggestion
  const attackerUnitId = chosenUnitId && !attacker?.units[chosenUnitId]?.destroyed ? chosenUnitId : null
  const attackingUnitName = attackingUnits.find((unit) => unit.id === attackerUnitId)?.name
  const undo = useBattleStore((state) => state.undo)

  useEffect(() => {
    if (!opponentIds.includes(victimPlayerId)) setVictimPlayerId(defaultVictimId)
  }, [defaultVictimId, opponentIds, victimPlayerId])

  useEffect(() => {
    setQuery('')
  }, [victimPlayerId])

  useEffect(() => {
    if (!notice || notice.resolved || session.state.events.length <= notice.eventCountBefore) return
    const generated = session.state.events.slice(notice.eventCountBefore)
    const casualty = generated.find((event) => casualtyEvent(event, attackerPlayerId, notice.victimPlayerId, notice.unitId))
    if (!casualty) return
    const results = secondaryResults(generated, attackerPlayerId)
    const choiceRequired = generated.some((event) => (
      event.type === 'RULESET_EVENT'
      && event.payload.action === 'SECONDARY_ELIMINATION_CHOICE_REQUIRED'
      && typeof event.payload.data === 'object'
      && event.payload.data !== null
      && 'playerId' in event.payload.data
      && (event.payload.data as { playerId?: unknown }).playerId === attackerPlayerId
    ))
    setNotice((current) => current ? {
      ...current,
      title: buildBattleChronicle(session).find((entry) => entry.id === casualty.id)?.description ?? current.title,
      resolved: true,
      actionId: casualty.actionId,
      unitDestroyed: session.state.players[current.victimPlayerId]?.units[current.unitId]?.destroyed ?? false,
      secondaryResults: results,
      secondaryChoiceRequired: choiceRequired,
    } : null)
  }, [attackerPlayerId, notice, session])

  useEffect(() => {
    if (!notice?.resolved) return
    const timeout = window.setTimeout(() => setNotice(null), 6500)
    return () => window.clearTimeout(timeout)
  }, [notice?.actionId, notice?.resolved])

  const victim = session.state.players[victimPlayerId]
  const setupPlayer = session.setup.players.find((player) => player.id === victimPlayerId)
  const army = setupPlayer?.armyId ? session.setup.armies[setupPlayer.armyId] : undefined
  const victimIsRival = session.setup.doubles ? doublesScorekeeperId(session.setup, victimPlayerId) === currentRivalPlayerId : victimPlayerId === currentRivalPlayerId
  const ffaRivals = isOfficialFfa(session)

  const units = useMemo(() => {
    if (!army || !victim) return []
    const normalized = query.trim().toLocaleLowerCase()
    return army.units
      .filter((unit) => !victim.units[unit.id]?.destroyed)
      .filter((unit) => !normalized || unit.name.toLocaleLowerCase().includes(normalized))
  }, [army, query, victim])

  if (!attacker || opponentIds.length === 0) return null

  function beginNotice(unitId: string, title: string) {
    setNotice({
      title: attackingUnitName ? `${attackingUnitName} → ${title}` : title,
      victimPlayerId,
      unitId,
      eventCountBefore: session.state.events.length,
      resolved: false,
    })
  }

  const latestActionId = session.state.events.at(-1)?.actionId
  const noticeUndoAvailable = Boolean(getSharedRuntimeMembership()?.battleId !== session.setup.gameId && notice?.resolved && notice.actionId && notice.actionId === latestActionId)

  return <section className="rival-damage-panel" aria-label={tr("Record damage to an opponent")}>
    <div className="rival-damage-panel__heading">
      <div>
        <span className="eyebrow">{tr("Your attacks")}</span>
        <h2>{tr("Damage opponent")}</h2>
        <small>{tr("Choose who you attacked. Losses are credited to ")}{attacker.name} {tr(" automatically.")}</small>
      </div>
      {victim && <strong>{victim.name}</strong>}
    </div>

    <label className="rival-attacking-unit"><span>{tr("Attacking unit (optional)")}</span><select value={attackerUnitId ?? ''} onChange={(event) => setUnitChoices((current) => ({ ...current, [attackerPlayerId]: event.target.value }))}>
      <option value="">{tr("Unknown unit · credit ")}{attacker.name}</option>{attackingUnits.filter((unit) => !attacker.units[unit.id]?.destroyed).map((unit) => <option value={unit.id} key={`${victimPlayerId}:${unit.id}`}>{unit.name}</option>)}
    </select></label>
    {opponentIds.length > 1 && <div className="rival-damage-panel__targets" role="group" aria-label={tr("Choose damaged opponent")}>
      {opponentIds.map((playerId) => {
        const player = session.state.players[playerId]
        const isRival = session.setup.doubles ? doublesScorekeeperId(session.setup, playerId) === currentRivalPlayerId : playerId === currentRivalPlayerId
        return <button
          type="button"
          key={playerId}
          className={playerId === victimPlayerId ? 'selected' : ''}
          aria-pressed={playerId === victimPlayerId}
          onClick={() => setVictimPlayerId(playerId)}
        >
          <strong>{player.name}</strong>
          <span>{usesFfaV2(session) ? tr('Opponent') : isRival ? ffaRivals ? tr('Current Rival · Primary') : tr('Current Rival · scoring target') : tr('Other opponent')}</span>
        </button>
      })}
    </div>}

    {victim && army ? <>
      {!usesFfaV2(session) && <div className={`rival-damage-panel__scoring-note${victimIsRival ? ' is-rival' : ''}`}>
        <strong>{victimIsRival ? tr('Current Rival') : ffaRivals ? tr('Other opponent') : tr('Non-Rival target')}</strong>
        <span>{ffaRivals ? tr('Secondary kill scoring uses each card’s Target Rival, which can differ from Current Rival.') : victimIsRival
          ? tr('Kills can satisfy Rival-based Cauldron Secondary conditions.')
          : tr('You can attack and record losses normally, but Rival-only kill scoring does not count this opponent.')}</span>
      </div>}

      <div className="combat-recent-targets" aria-label={tr("Recent combat targets")}>{selectRecentUnits(session, victimPlayerId, 3).map(({ unitId }) => { const unit = army.units.find((item) => item.id === unitId); return unit && !victim.units[unitId]?.destroyed ? <button key={unitId} onClick={() => setQuery(unit.name)}>{unit.name}</button> : null })}</div>
      <label className="rival-damage-panel__search">
        <span>{tr("Find ")}{victim.name} {tr(" unit · ")}{army.faction}</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tr("Search unit…")} />
      </label>
      <div className="rival-damage-list">
        {units.map((unit) => {
          const state = victim.units[unit.id]
          if (!state) return null
          const multiModel = unit.startingModels > 1
          const maximumWounds = unit.stats?.wounds
          const wounds = state.woundsRemaining ?? maximumWounds ?? 0
          const vital = multiModel
            ? `${state.modelsAlive}/${unit.startingModels} models`
            : maximumWounds ? `${wounds}/${maximumWounds} W` : 'Active'
          return <article className="rival-damage-row" key={`${victimPlayerId}:${unit.id}`}>
            <div className="rival-damage-row__identity"><strong>{unit.name}</strong><span>{vital}</span></div>
            <CombatControls unit={unit} state={state} playerId={victimPlayerId} source={{ destroyedByPlayerId: attackerPlayerId, attackerUnitId }} damageOnly compact dispatch={(event) => { beginNotice(unit.id, unit.name); dispatch(event) }} />
          </article>
        })}
        {units.length === 0 && <p className="context-note">{tr("No matching active enemy units.")}</p>}
      </div>
    </> : <p className="context-note">{tr("This opponent has no army roster attached.")}</p>}

    <p className="rival-damage-panel__note">{usesFfaV2(session) ? tr("Only kills by your army count, in any turn.") : tr("Any opponent can be attacked in FFA. The Rival only determines which opponent counts for Rival-specific scoring. The army owner still controls healing, Battle-shock, abilities and corrections.")}</p>

    {notice && <div className={`battle-action-toast${notice.unitDestroyed ? ' battle-action-toast--kill' : ''}`} role="status" aria-live="polite">
      <div className="battle-action-toast__body">
        <strong>{notice.resolved ? tr('Recorded') : tr('Recording…')}</strong>
        <span>{tr(notice.title)}</span>
        {notice.unitDestroyed && <small>{tr("Unit destroyed · kill credited to ")}{attacker.name}</small>}
        {notice.secondaryResults?.map((result, index) => <small className="battle-action-toast__score" key={`${result.name}-${index}`}>✓ {result.name} {tr(" completed · +")}{result.vp} {tr(" VP")}</small>)}
        {notice.secondaryChoiceRequired && <small className="battle-action-toast__score">{tr("Secondary scoring choice required.")}</small>}
      </div>
      {noticeUndoAvailable && <button type="button" onClick={() => { undo(); setNotice(null) }}>{tr("Undo")}</button>}
    </div>}
  </section>
}
