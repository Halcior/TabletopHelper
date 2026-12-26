import { usesFfaV2 } from '../../rulesets/cauldronFFA3/ffaV2'
import { t as tr, useLocale, type Locale } from '../../features/i18n/locale'
import type { BattleSession } from '../../domain/battle/types'
import { CAULDRON_RULESET_ID } from '../../rulesets/cauldronFFA3'
import { getActiveSecondaryViews, getSecondaryState } from '../../rulesets/cauldronFFA3/secondary'
import { secondaryStrategyFor } from '../../rulesets/cauldronFFA3/sessionConfig'
import { OFFICIAL_SECONDARY_BY_ID } from '../../rulesets/cauldronFFA3/officialSecondaryDefinitions'
import type { OfficialSecondaryId } from '../../rulesets/cauldronFFA3/secondaryTypes'
import { AppIcon } from '../AppIcon'
import { getSecondaryPresentation } from './secondaryPresentation'
import { secondaryScope } from './rivalPresentation'
import { missionObjectiveLabel, missionUnitLabel } from './missionChoices'
import './battleExperience.css'

const PHASE_COPY = {
  COMMAND: 'Review new missions and required choices before moving.',
  MOVEMENT: 'Position units for your missions. Record objective control when it changes.',
  SHOOTING: 'Record losses after saves. Start eligible Mission Actions in the mission cards.',
  CHARGE: 'Check charges at the table; use the map as a reference.',
  FIGHT: 'Record the models actually lost, with the attacking unit when known.',
  END_TURN: 'Review scoring and unresolved actions, then hand over the turn.',
} as const

// Short orientation cues only. Open the card for eligibility, timing and scoring.
const CUES: Record<OfficialSecondaryId, Record<Locale, string>> = {
  OFFICIAL_A_GRIEVOUS_BLOW: { en: 'Target a unit starting at 13+ models', pl: 'Celuj w oddział startujący z 13+ modelami' },
  OFFICIAL_A_TEMPTING_TARGET: { en: 'Control the chosen objective', pl: 'Kontroluj wskazany znacznik' },
  OFFICIAL_ASSASSINATION: { en: 'Eliminate a CHARACTER', pl: 'Wyeliminuj CHARACTER' },
  OFFICIAL_BEACON: { en: 'Move the chosen unit out of deployment', pl: 'Wyjdź wybraną jednostką ze strefy rozstawienia' },
  OFFICIAL_BEHIND_ENEMY_LINES: { en: 'Enter enemy deployment', pl: 'Wejdź do strefy rozstawienia wroga' },
  OFFICIAL_BRING_IT_DOWN: { en: 'Target a model with 10+ wounds', pl: 'Celuj w model z 10+ W' },
  OFFICIAL_BURDEN_OF_TRUST: { en: 'Assign and maintain guards', pl: 'Wyznacz strażników i utrzymaj pozycje' },
  OFFICIAL_CENTRE_GROUND: { en: 'Clear the battlefield centre', pl: 'Zajmij środek pola bitwy' },
  OFFICIAL_CLEANSE: { en: 'Shooting · act on a non-home objective', pl: 'Strzelanie · znacznik poza HOME' },
  OFFICIAL_DEFEND_STRONGHOLD: { en: 'Hold HOME from round 2', pl: 'Utrzymaj HOME od 2. rundy' },
  OFFICIAL_DISPLAY_OF_MIGHT: { en: 'Outnumber the enemy in No Man’s Land', pl: 'Uzyskaj przewagę na ziemi niczyjej' },
  OFFICIAL_ENGAGE_ON_ALL_FRONTS: { en: 'Occupy three or four quarters', pl: 'Zajmij trzy lub cztery ćwiartki' },
  OFFICIAL_FORWARD_POSITION: { en: 'Take enemy HOME or expansion objectives', pl: 'Zajmij HOME wroga lub znaczniki ekspansji' },
  OFFICIAL_NO_PRISONERS: { en: 'Destroy enemy units', pl: 'Niszcz jednostki wroga' },
  OFFICIAL_OUTFLANK: { en: 'Reach the battlefield edges', pl: 'Dotrzyj do krawędzi stołu' },
  OFFICIAL_OVERWHELMING_FORCE: { en: 'Target units that started near objectives', pl: 'Celuj w oddziały zaczynające turę przy znacznikach' },
  OFFICIAL_PLUNDER: { en: 'Shooting · act in terrain outside your territory', pl: 'Strzelanie · teren poza terytorium' },
  OFFICIAL_SECURE_NO_MANS_LAND: { en: 'Hold two non-home objectives', pl: 'Utrzymaj dwa znaczniki poza HOME' },
}

export function BattleFocus({ session, playerId, onObjectives, onCards, onReview }: {
  session: BattleSession; playerId: string; onObjectives: () => void; onCards: (cardId?: string) => void; onReview?: () => void
}) {
  const locale = useLocale(state => state.locale)
  const phase = session.state.phase
  const cauldron = session.setup.rulesetId === CAULDRON_RULESET_ID
  const cards = cauldron ? getActiveSecondaryViews(session, playerId) : []
  const fixed = cauldron && secondaryStrategyFor(session, playerId) === 'fixed'
  const active = cauldron ? getSecondaryState(session)[playerId]?.active : undefined
  return <section className="battle-focus" aria-label={tr("Battle Focus")}>
    <h2 className="sr-only">{tr(phase.replace('_', ' ').toLowerCase() + ' phase')}</h2>
    {cards.length > 0 && <div className="battle-focus__missions">
      {cards.map(card => {
        const visual = getSecondaryPresentation(card)
        const definition = OFFICIAL_SECONDARY_BY_ID[card.cardId as OfficialSecondaryId]
        if (!definition) return <details key={card.cardId}>
          <summary className="mission-brief">
            <AppIcon name={visual.icon} />
            <span><strong>{card.name}</strong><small>{tr(card.status === 'DECISION_REQUIRED' ? 'Decision required' : visual.label)}</small></span>
            <b>{card.vp} VP</b>
          </summary>
          <p>{tr(card.objective)}</p>
          <p>{tr(card.progress)}</p>
        </details>

        const scope = secondaryScope(session, playerId, card.cardId)
        const cue = usesFfaV2(session) && definition.id === 'OFFICIAL_FORWARD_POSITION'
          ? (locale === 'pl' ? 'Zajmij dowolny wrogi HOME lub CENTER i sąsiedni neutralny punkt' : 'Take any enemy HOME or CENTER and one adjacent neutral')
          : scope && definition.id === 'OFFICIAL_FORWARD_POSITION'
          ? (locale === 'pl' ? 'Zajmij HOME rywala lub CENTER i wspólny znacznik' : 'Take the rival’s HOME or CENTER and the shared neutral objective')
          : CUES[definition.id][locale]
        const saved = active?.find(entry => entry.cardId === card.cardId)?.cardSpecificState
        const target = definition.id === 'OFFICIAL_A_TEMPTING_TARGET' && saved?.lastConfirmation
          ? missionObjectiveLabel(session, saved.lastConfirmation)
          : definition.id === 'OFFICIAL_BEACON' && saved?.officialTargetUnitId
            ? missionUnitLabel(session, playerId, saved.officialTargetUnitId) : null
        return <button type="button" className="mission-brief" key={card.cardId} onClick={() => onCards(card.cardId)}>
          <AppIcon name={visual.icon} />
          <span>
            <strong>{card.name}</strong>
            <small>{cue}{target && ` · ${target}`}</small>
            {scope && definition.enemyScope === 'rival' && <small className="mission-brief__rival">{scope.label}</small>}
            {scope && definition.enemyScope !== 'rival' && definition.usesSecondaryRival && <small>{scope.timing}</small>}
          </span>
          <b>{fixed ? `${card.pointsAwarded} / 20 VP` : locale === 'pl' ? `maks. ${card.vp} VP` : `${card.vp} VP max`}</b>
          <AppIcon name="chevron" />
        </button>
      })}
    </div>}
    {cauldron && !cards.length && <p className="context-note">{tr('No active cards.')}</p>}
    {(session.setup.guidanceLevel !== 'fast' || !cards.length) && <p className="context-note">{tr(PHASE_COPY[phase])}</p>}
    <div className="battle-focus__actions">
      {phase === 'END_TURN' && onReview && cauldron && <button type="button" onClick={onReview}>{tr('Review scoring')}</button>}
      <button type="button" onClick={onObjectives}><AppIcon name="objectives" />{tr('Map & objectives')}</button>
      {cauldron && <button type="button" onClick={() => onCards()}><AppIcon name="cards" />{tr('Mission cards')}</button>}
    </div>
  </section>
}
