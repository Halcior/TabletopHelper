import { Muster } from '../features/factionVisuals/Muster'
import { configureRematchClock } from '../features/battleLegacy/onlineRematch'
import { createCauldronGame } from '../rulesets/cauldronFFA3/session'
import { rematchPreset, rosterDifference, type RematchPreset } from '../features/battleLegacy/rematch'
import { database, type StoredArmy } from '../persistence/storage'
import { legacyOwner, prepareArchive } from '../features/battleLegacy/repository'
import { useRosterScope } from '../features/armyLibrary/scope'
import { t as tr } from '../features/i18n/locale'
import { ClockSettings } from '../features/battleClock/ClockSettings'
import { OFF_CLOCK, type ClockConfig } from '../features/battleClock/model'
import '../features/battleClock/battleClock.css'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { Army } from '../domain/army/types'
import type { DoublesSetup, GuidanceLevel } from '../domain/battle/types'
import { listArmies, useRosterLibrary } from '../features/armyLibrary/repository'
import {
  CAULDRON_RULESET_VERSION,
  OPERATIONAL_PLAN_DEFINITIONS,
  OPERATIONAL_PLAN_IDS,
  OFFICIAL_FIXED_IDS,
  OFFICIAL_SECONDARY_BY_ID,
  OFFICIAL_PRIMARY_IDS,
  OFFICIAL_PRIMARY_MISSIONS,
  BALANCED_OFFICIAL_PRIMARY_MISSIONS, V2_MISSIONS, type OfficialPrimaryBalance,
  randomDeploymentZones,
  randomTurnPositions,
  type CauldronMode,
  type CauldronObjectiveLayout,
  type CauldronPlayerInput,
  type DeploymentZone,
  type OperationalPlanId,
  type TurnPosition,
  type SecondaryDeck,
  type OfficialSecondaryStrategy,
  type OfficialSecondaryId,
  type OfficialPrimaryId,
  type PrimaryDeck,
  DISPOSITIONS,
  DISPOSITION_NAMES,
  DUEL_MISSIONS,
  DUEL_PRIMARY_MATRIX,
} from '../rulesets/cauldronFFA3'
import { useSharedSessionStore } from '../multiplayer/sharedSessionStore'
import { useBattleStore } from '../stores/battleStore'
import { InfoDisclosure } from '../components/ui/InfoDisclosure'
import { RivalHelp } from '../components/battle/RivalClarity'
import { RulesSourceBadge } from '../components/ui/RulesSourceBadge'
import './launch.css'
import { AppIcon } from '../components/AppIcon'
import { FormatGlyph } from '../components/ui/FormatGlyph'
import { describeRules, recommendedRules } from '../rulesets/rulesSource'

type PlayerDraft = CauldronPlayerInput

function currentPresetRoster(rosters: StoredArmy[], sourceId?: string) {
  if (!sourceId) return undefined
  return rosters.find((row) => row.id === sourceId) ?? rosters.find((row) => row.sourceLocalId === sourceId)
}

const LOBBY_PLACEHOLDER: Army = { id: 'temporary-online-lobby', name: 'Temporary lobby initialization', faction: 'Unassigned', totalPoints: 0, detachments: [], units: [{ id:'temporary-character', name:'Temporary Character', points:0, startingModels:1, modelGroups:[{name:'Temporary Character',startingCount:1,equipment:[]}],categories:['CHARACTER'],keywords:['CHARACTER'],rangedWeapons:[],meleeWeapons:[],abilities:[],enhancements:[],wargear:[],isWarlord:true,leaderOfUnitId:null,ledByUnitIds:[] }] }

const DEFAULT_PLAYERS: PlayerDraft[] = [
  { id: 'player-a', name: 'Player I', armyId: '', deploymentZone: 'A', turnPosition: 1, operationalPlanId: 'WYNISZCZENIE', officialPrimaryId: 'battlefield-dominance', forceDisposition: 'take-and-hold' },
  { id: 'player-b', name: 'Player II', armyId: '', deploymentZone: 'B', turnPosition: 2, operationalPlanId: 'DECYDUJACE_NATARCIE', officialPrimaryId: 'meatgrinder', forceDisposition: 'purge-the-foe' },
  { id: 'player-c', name: 'Player III', armyId: '', deploymentZone: 'C', turnPosition: 3, operationalPlanId: 'TWIERDZA', officialPrimaryId: 'outmanoeuvre', forceDisposition: 'purge-the-foe' },
  { id: 'player-d', name: 'Player IV', armyId: '', deploymentZone: 'B', turnPosition: 2, operationalPlanId: 'TWIERDZA' },
]

function setupMode(value: string | null): CauldronMode {
  return value === 'ffa3' || value === 'doubles2v2' ? value : 'duel'
}

function playersForMode(players: PlayerDraft[], mode: CauldronMode): PlayerDraft[] {
  return players.map((player, index) => ({
    ...player,
    deploymentZone: (mode === 'doubles2v2' ? index < 2 ? 'A' : 'B' : 'ABC'[index] ?? 'B') as DeploymentZone,
    turnPosition: (mode === 'doubles2v2' ? index < 2 ? 1 : 2 : index + 1) as TurnPosition,
  }))
}

export default function BattleSetup() {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [params] = useSearchParams()
  const [playMode, setPlayMode] = useState<'local' | 'shared' | null>(() => {
    const requested = params.get('play')
    return requested === 'shared' ? 'shared' : 'local'
  })
  const [present,setPresent]=useState(false)
  const navigate = useNavigate()
  const preferredArmyId = params.get('armyId')
  const accountOwner = useRosterScope(s => s.userId)
  const rematchId = params.get('rematch'), presetId = params.get('preset')
  const quickPreset = Boolean(presetId && params.get('quick') === '1')
  const [loadedPreset, setPreset] = useState<RematchPreset | null>(null)
  const preset = loadedPreset?.ownerId === (accountOwner ?? 'guest') ? loadedPreset : null
  const [reuseGeometry, setReuseGeometry] = useState(true)
  const [presetMessage, setPresetMessage] = useState('')
  const [presetName, setPresetName] = useState('')
  const [pinPreset, setPinPreset] = useState(false)
  const [savingPreset, setSavingPreset] = useState(false)
  const [mode, setMode] = useState<CauldronMode>(() => setupMode(params.get('mode')))
  const [objectiveLayout, setObjectiveLayout] = useState<CauldronObjectiveLayout>('expanded-7')
  const { rows: rosterRows, loading: loadingArmies, error: libraryError } = useRosterLibrary()
  const armies = useMemo(() => [...(preset?.input.armies ?? []), ...rosterRows.map(row => row.army)], [rosterRows, preset])
  const [players, setPlayers] = useState<PlayerDraft[]>(() => playersForMode(DEFAULT_PLAYERS, setupMode(params.get('mode'))))
  const [clock, setClock] = useState<ClockConfig>(OFF_CLOCK)
  const [guidance, setGuidance] = useState<GuidanceLevel>('guided')
  const [secondaryDeck, setSecondaryDeck] = useState<SecondaryDeck>(() => recommendedRules(mode).secondaryDeck)
  const [primaryDeck, setPrimaryDeck] = useState<PrimaryDeck>(() => recommendedRules(mode).primaryDeck)
  const [officialStrategy, setOfficialStrategy] = useState<OfficialSecondaryStrategy>('tactical')
  const [duelStrategies, setDuelStrategies] = useState<Record<string, OfficialSecondaryStrategy>>({ 'player-a': 'tactical', 'player-b': 'tactical', 'player-c': 'tactical' })
  const [officialLayout, setOfficialLayout] = useState<1 | 2 | 3>(1)
  const [teamNames, setTeamNames] = useState(['Team Alpha', 'Team Bravo'])
  const [teamTypes, setTeamTypes] = useState<['unified' | 'convenience', 'unified' | 'convenience']>(['convenience', 'convenience'])
  const [teamWarlords, setTeamWarlords] = useState<Record<number, string>>({})
  const [attackerHomeZone, setAttackerHomeZone] = useState<'A' | 'B'>('A')
  const [fixedSelections, setFixedSelections] = useState<Record<string, [OfficialSecondaryId, OfficialSecondaryId]>>(
    Object.fromEntries(DEFAULT_PLAYERS.map((player) => [player.id, ['OFFICIAL_A_GRIEVOUS_BLOW', 'OFFICIAL_ENGAGE_ON_ALL_FRONTS']])) as Record<string, [OfficialSecondaryId, OfficialSecondaryId]>,
  )
  const [hostPlayerId, setHostPlayerId] = useState(DEFAULT_PLAYERS[0].id)
  const [sharedWorking, setSharedWorking] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [invalidFieldId, setInvalidFieldId] = useState<string | null>(null)
  const { startCauldronBattle, loading, error } = useBattleStore()
  const sharedConfigured = useSharedSessionStore((state) => state.configured)
  const checkBackend = useSharedSessionStore((state) => state.checkBackend)
  const hostCurrentBattle = useSharedSessionStore((state) => state.hostCurrentBattle)
  const activePlayers = useMemo(() => mode === 'duel' ? players.slice(0, 2) : mode === 'ffa3' ? players.slice(0, 3) : players, [mode, players])
  const doubles = mode === 'doubles2v2'
  const officialPair = mode !== 'ffa3'
  const [profile, setProfile] = useState<OfficialPrimaryBalance>('balanced-v2')
  const pairedFfa = mode === 'ffa3' && primaryDeck === 'chapter-approved-ffa' && secondaryDeck === 'chapter-approved'
  const v2 = pairedFfa && profile === 'balanced-v2'
  const selectedMissions = v2 ? V2_MISSIONS : profile === 'original' ? OFFICIAL_PRIMARY_MISSIONS : BALANCED_OFFICIAL_PRIMARY_MISSIONS
  const rules = describeRules({ mode, primaryDeck, secondaryDeck, profile })
  const recommended = recommendedRules(mode)
  const usingRecommended = (!pairedFfa || v2) && primaryDeck === recommended.primaryDeck && secondaryDeck === recommended.secondaryDeck
  const teamCaptainIndex = (team: number) => team === 0 ? 0 : 2
  const warlordOptions = (team: number) => activePlayers.slice(team * 2, team * 2 + 2).flatMap((player) => {
    const army = armies.find((entry) => entry.id === player.armyId)
    return (army?.units ?? []).filter((unit) => [...unit.categories, ...unit.keywords].some((trait) => trait.toUpperCase() === 'CHARACTER')).map((unit) => ({ value: `${player.id}|${unit.id}`, label: `${player.name} · ${unit.name}` }))
  })
  function getDoublesSetup(provisionalArmy?: Army): DoublesSetup {
    return { rulesVersion: 'GW-Doubles-1.0', forces: ([0, 1] as const).map((team) => {
      const members = activePlayers.slice(team * 2, team * 2 + 2)
      // Lobby rosters are unknown until each player joins. The server replaces
      // provisional Warlord references with a valid staged CHARACTER at Start.
      const provisionalWarlord = provisionalArmy?.units.find((unit) =>
        [...unit.categories, ...unit.keywords].some((trait) => trait.toUpperCase() === 'CHARACTER'))
      if (provisionalArmy && !provisionalWarlord) throw new Error('To prepare a Doubles lobby, your temporary roster needs a CHARACTER. Final Warlords are chosen from the players’ lobby rosters.')
      const choice = provisionalWarlord ? `${members[0].id}|${provisionalWarlord.id}`
        : teamWarlords[team] && warlordOptions(team).some((entry) => entry.value === teamWarlords[team])
        ? teamWarlords[team] : warlordOptions(team)[0]?.value ?? ''
      const [warlordPlayerId, warlordUnitId] = choice.split('|')
      return { id: team === 0 ? 'team-alpha' : 'team-bravo', name: teamNames[team].trim(),
        memberPlayerIds: [members[0].id, members[1].id], captainPlayerId: members[0].id,
        forceDisposition: members[0].forceDisposition ?? 'take-and-hold', forceType: teamTypes[team],
        warlord: { playerId: warlordPlayerId ?? '', unitId: warlordUnitId ?? '' },
      }
    }) as DoublesSetup['forces'] }
  }

  useEffect(() => {
    let live = true
    setPreset(null)
    if (!rematchId && !presetId) return
    setReuseGeometry(true)
    setPinPreset(false)
    setPresetMessage('')
    setLocalError(null)
    const owner = accountOwner ?? 'guest'
    void (async () => {
      if (rematchId) await prepareArchive(owner)
      const record = rematchId ? await database.battleArchive.get([owner, rematchId]) : undefined
      const saved = presetId ? await database.battlePresets.get([owner, presetId]) : undefined
      const next = saved ?? (record && !record.withdrawn ? rematchPreset(record.session, owner) : null)
      const currentRosters = next && quickPreset && !next.online ? await listArmies(accountOwner) : []
      if (!live || legacyOwner() !== owner) return
      if (!next) { setLocalError('Battle preset is unavailable in this account.'); return }
      if (record) next.online = record.online
      setPreset(next); setPresetName(next.name); setMode(next.input.mode ?? 'duel'); setClock(next.clock); setGuidance(next.input.guidanceLevel)
      const commanders = next.input.players.map((player) => {
        const current = currentPresetRoster(currentRosters, next.sourceArmyIds[player.armyId])
        return current ? { ...player, armyId: current.id } : player
      })
      setPlayers([...commanders, ...DEFAULT_PLAYERS.slice(commanders.length).map((player, i) => ({ ...player, id: `rematch-extra-${i}` }))])
      setProfile(next.input.officialPrimaryBalance ?? 'balanced-v2')
      setObjectiveLayout(next.input.objectiveLayout ?? 'classic-6'); setPrimaryDeck(next.input.primaryDeck ?? 'cauldron'); setSecondaryDeck(next.input.secondaryDeck ?? 'cauldron')
      setOfficialStrategy(next.input.officialSecondaryStrategy ?? 'tactical'); setDuelStrategies(Object.fromEntries([...next.input.players.map(p => [p.id, next.input.officialSecondaryStrategies?.[p.id] ?? next.input.officialSecondaryStrategy ?? 'tactical']), ...DEFAULT_PLAYERS.slice(next.input.players.length).map((_, i) => [`rematch-extra-${i}`, 'tactical'])])); setFixedSelections(Object.fromEntries([...next.input.players.map(p => [p.id, next.input.fixedSecondarySelections?.[p.id] ?? ['OFFICIAL_A_GRIEVOUS_BLOW', 'OFFICIAL_ENGAGE_ON_ALL_FRONTS']]), ...DEFAULT_PLAYERS.slice(next.input.players.length).map((_, i) => [`rematch-extra-${i}`, ['OFFICIAL_A_GRIEVOUS_BLOW', 'OFFICIAL_ENGAGE_ON_ALL_FRONTS']])]))
      setOfficialLayout(next.input.officialLayout ?? 1); setAttackerHomeZone(next.input.battlefieldAttackerHomeZone ?? 'A')
      setPlayMode(next.online ? 'shared' : 'local')
      setStep(quickPreset && !next.online ? 2 : 1)
      if (next.input.doubles) {
        setTeamNames(next.input.doubles.forces.map(f => f.name))
        setTeamTypes(next.input.doubles.forces.map(f => f.forceType) as ['unified','convenience'])
        setTeamWarlords(Object.fromEntries(next.input.doubles.forces.map((f, i) => [i, `${f.warlord.playerId}|${f.warlord.unitId}`])))
      }
    })().catch(e => { if (live) setLocalError(String(e)) })
    return () => { live = false }
  }, [rematchId, presetId, accountOwner, quickPreset])
  const presetCompatible = Boolean(preset && mode === preset.input.mode && primaryDeck === (preset.input.primaryDeck ?? 'cauldron') && secondaryDeck === (preset.input.secondaryDeck ?? 'cauldron') && officialLayout === (preset.input.officialLayout ?? 1) && objectiveLayout === (preset.input.objectiveLayout ?? 'classic-6') && attackerHomeZone === (preset.input.battlefieldAttackerHomeZone ?? 'A') && activePlayers.every(p => {
    const previous = preset.input.players.find(old => old.id === p.id)
    return previous?.forceDisposition === p.forceDisposition && previous?.officialPrimaryId === p.officialPrimaryId
  }))

  useEffect(() => {
    if (loadingArmies || (rematchId || presetId) && !preset) return
    const fallback = armies.find(army => army.id === preferredArmyId) ?? armies[0]
    if (fallback) setPlayers(current => current.map(player => ({ ...player, armyId: armies.some(army => army.id === player.armyId) ? player.armyId : fallback.id })))
    if (libraryError) setLocalError(libraryError)
  }, [rosterRows, preferredArmyId, loadingArmies, libraryError])

  useEffect(() => {
    if (!activePlayers.some((player) => player.id === hostPlayerId)) setHostPlayerId(activePlayers[0]?.id ?? '')
  }, [activePlayers, hostPlayerId])

  function updatePlayer<K extends keyof PlayerDraft>(index: number, key: K, value: PlayerDraft[K]) {
    setPlayers((current) => current.map((player, playerIndex) => (
      playerIndex === index ? { ...player, [key]: value } : player
    )))
  }

  function changeMode(nextMode: CauldronMode) {
    if (nextMode === mode) return
    setLocalError(null)
    setInvalidFieldId(null)
    setMode(nextMode)
    applyRecommended(nextMode)
    setPlayers((current) => playersForMode(current, nextMode))
  }

  function primaryPicker(player: PlayerDraft, index: number) {
    return <div className="setup-primary-picker" key={player.id}>
      <label>{playMode === 'shared' && player.name + ' · '}{tr("11th edition Primary")}<select value={player.officialPrimaryId} onChange={(event) => updatePlayer(index, 'officialPrimaryId', event.target.value as OfficialPrimaryId)}>
        {OFFICIAL_PRIMARY_IDS.map((id) => <option key={id} value={id}>{OFFICIAL_PRIMARY_MISSIONS[id].name}</option>)}
      </select></label>
      {v2 && player.officialPrimaryId && <button type="button" onClick={() => setPlayers(current => current.map(other => ({ ...other, officialPrimaryId: player.officialPrimaryId })))}>{tr('Apply this Primary to all players')}</button>}
      {player.officialPrimaryId && <InfoDisclosure label={tr("Selected Primary rules")}><p className="plan-description">{tr(selectedMissions[player.officialPrimaryId].description)} <a href={selectedMissions[player.officialPrimaryId].url} target="_blank" rel="noreferrer">{tr("Read original card")}</a></p><ul className="context-note">{selectedMissions[player.officialPrimaryId].rules.map((rule) => <li key={rule}>{tr(rule)}</li>)}</ul></InfoDisclosure>}
    </div>
  }

  function applyRecommended(nextMode: CauldronMode) {
    const defaults = recommendedRules(nextMode)
    setProfile('balanced-v2')
    setPrimaryDeck(defaults.primaryDeck)
    setSecondaryDeck(defaults.secondaryDeck)
    setOfficialStrategy('tactical')
    setDuelStrategies({ 'player-a': 'tactical', 'player-b': 'tactical', 'player-c': 'tactical' })
    setObjectiveLayout('expanded-7')
  }

  function changePrimary(next: PrimaryDeck) {
    setPrimaryDeck(next)
    if (next === 'chapter-approved-duel') setSecondaryDeck('chapter-approved')
  }

  function randomizeZones() {
    const zones = randomDeploymentZones(officialPair ? 2 : 3)
    setPlayers((current) => current.map((player, index) => {
      const zone = doubles ? zones[index < 2 ? 0 : 1] : zones[index]
      return zone ? { ...player, deploymentZone: zone } : player
    }))
  }

  function randomizeTurns() {
    const positions = randomTurnPositions(officialPair ? 2 : 3)
    setPlayers((current) => current.map((player, index) => {
      const position = doubles ? positions[index < 2 ? 0 : 1] : positions[index]
      return position ? { ...player, turnPosition: position } : player
    }))
  }

  function validateCommanders(shared = false): boolean {
    const count = doubles ? 4 : mode === 'duel' ? 2 : 3
    const fail = (message: string, index: number, field: string) => {
      const fieldId = `commander-${index}-${field}`
      setLocalError(`Commanders · ${message}`)
      setInvalidFieldId(fieldId)
      setStep(2)
      requestAnimationFrame(() => document.getElementById(fieldId)?.focus())
      return false
    }
    const missing = activePlayers.findIndex((player) => !player.name.trim() || (!shared && !armies.some((army) => army.id === player.armyId)))
    if (missing >= 0) {
      const nameMissing = !activePlayers[missing].name.trim()
      return fail(`Player ${missing + 1}: ${nameMissing ? 'enter a player name' : 'choose a saved army'}.`, missing, nameMissing ? 'name' : 'army')
    }
    const invalidZone = activePlayers.findIndex((player, index) => !(officialPair ? ['A', 'B'] : ['A', 'B', 'C']).includes(player.deploymentZone)
      || activePlayers.slice(0, index).some((previous, previousIndex) => (!doubles || Math.floor(index / 2) !== Math.floor(previousIndex / 2)) && previous.deploymentZone === player.deploymentZone)
      || (doubles && index % 2 === 1 && activePlayers[index - 1].deploymentZone !== player.deploymentZone))
    if (invalidZone >= 0) return fail(officialPair ? 'Assign opposing team deployment zones A and B.' : 'Assign deployment zones A, B, and C exactly once.', invalidZone, 'zone')
    const invalidTurn = activePlayers.findIndex((player, index) => player.turnPosition < 1 || player.turnPosition > (doubles ? 2 : count)
      || activePlayers.slice(0, index).some((previous, previousIndex) => (!doubles || Math.floor(index / 2) !== Math.floor(previousIndex / 2)) && previous.turnPosition === player.turnPosition)
      || (doubles && index % 2 === 1 && activePlayers[index - 1].turnPosition !== player.turnPosition))
    if (invalidTurn >= 0) return fail(officialPair ? 'Assign shared team turn positions 1 and 2.' : 'Assign turn positions 1, 2, and 3 exactly once.', invalidTurn, 'turn')
    const invalidFixed = activePlayers.findIndex((player, index) => {
      const fixed = primaryDeck === 'chapter-approved-duel' ? (!doubles || index === 0 || index === 2) && duelStrategies[player.id] === 'fixed' : secondaryDeck === 'chapter-approved' && officialStrategy === 'fixed'
      const selected = fixedSelections[player.id]
      return fixed && (!selected || new Set(selected).size !== 2 || selected.some((id) => !OFFICIAL_SECONDARY_BY_ID[id]?.fixed))
    })
    if (invalidFixed >= 0) return fail(`Player ${invalidFixed + 1}: choose two different Fixed Secondaries.`, invalidFixed, 'fixed-2')
    if (doubles && (!teamNames[0].trim() || !teamNames[1].trim() || teamNames[0].trim() === teamNames[1].trim())) { setLocalError('Commanders · Give each team a distinct name.'); setStep(2); return false }
    if (!shared && doubles && ([0, 1] as const).some((team) => warlordOptions(team).length === 0)) { setLocalError('Commanders · Each team needs a CHARACTER Warlord in one of its two saved armies.'); setStep(2); return false }
    return true
  }

  function goToStep(next: 1 | 2 | 3) {
    setLocalError(null)
    setInvalidFieldId(null)
    if (next === 3 && !validateCommanders(playMode === 'shared')) return
    setStep(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  async function saveCurrentPreset() {
    if (!validateCommanders(false)) return
    const name = presetName.trim()
    if (!name || savingPreset) return
    setSavingPreset(true)
    setLocalError(null)
    setPresetMessage('')
    try {
      const owner = legacyOwner()
      const session = createCauldronGame({ players: activePlayers, armies: armies.filter(army => activePlayers.some(p => p.armyId === army.id)), guidanceLevel: guidance, mode, doubles: doubles ? getDoublesSetup() : undefined, objectiveLayout, primaryDeck, secondaryDeck, officialSecondaryStrategy: officialStrategy, officialSecondaryStrategies: duelStrategies, fixedSecondarySelections: fixedSelections, officialLayout, battlefieldAttackerHomeZone: attackerHomeZone, officialPrimaryBalance: profile, ffaCpPolicy: preset && mode === preset.input.mode ? preset.input.ffaCpPolicy : undefined })
      session.setup.battleClock = clock
      if (reuseGeometry && presetCompatible && preset) { session.state.battlefield = preset.geometry; session.setup.battlefieldSourceId = preset.sourceId }
      const saved = rematchPreset(session, owner)
      saved.sourceArmyIds = Object.fromEntries(Object.entries(saved.sourceArmyIds).map(([id, source]) => [id, preset?.sourceArmyIds[source] ?? source]))
      await database.battlePresets.put({ ...saved, name: name.slice(0, 100), online: playMode === 'shared', pinned: pinPreset })
      if (legacyOwner() === owner) setPresetMessage(pinPreset ? 'Preset saved and pinned to Command Hub.' : 'Preset saved on this device.')
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : String(e))
    } finally {
      setSavingPreset(false)
    }
  }

  async function submit(event: FormEvent) {
    setPresent(false)
    event.preventDefault()
    setLocalError(null)
    setInvalidFieldId(null)
    if (step < 3 && playMode !== 'shared') { goToStep((step + 1) as 2 | 3); return }
    const sharedMode = playMode === 'shared'
    if (!validateCommanders(sharedMode)) return
    if (primaryDeck === 'chapter-approved-ffa' && activePlayers.some((player) => player.officialPrimaryId === 'gather-intel') && objectiveLayout !== 'expanded-7' && secondaryDeck !== 'chapter-approved') {
      setLocalError('Battlefield · Gather Intel requires the 7-objective layout with CENTER.')
      setInvalidFieldId('battlefield-layout')
      requestAnimationFrame(() => document.getElementById('battlefield-layout')?.focus())
      return
    }

    // A shared lobby only needs a temporary setup snapshot. The room transport
    // strips these placeholders and each seat stages its *own* roster before Ready.
    const characterRoster = armies.find((army) => army.units.some((unit) =>
      [...unit.categories, ...unit.keywords].some((trait) => trait.toUpperCase() === 'CHARACTER')))
    const provisionalArmy = sharedMode && doubles ? characterRoster ?? LOBBY_PLACEHOLDER : armies[0] ?? LOBBY_PLACEHOLDER
    if (sharedMode && !provisionalArmy) {
      setLocalError('Import at least one army to prepare a multiplayer lobby.')
      return
    }
    const selectedArmies = sharedMode ? [provisionalArmy] : [...new Set(activePlayers.map((player) => player.armyId))]
      .map((id) => armies.find((army) => army.id === id))
      .filter((army): army is Army => Boolean(army))
    const setupPlayers = sharedMode
      ? activePlayers.map((player) => ({ ...player, armyId: provisionalArmy.id }))
      : activePlayers
    try {
      if (sharedMode) {
        if (!sharedConfigured) throw new Error('Configure Supabase before creating a shared lobby.')
        setSharedWorking(true)
        const backendReady = await checkBackend(true)
        if (!backendReady) {
          throw new Error(useSharedSessionStore.getState().backendCheckMessage ?? 'Supabase connection check failed.')
        }
      }
      const battleId = await startCauldronBattle(
        setupPlayers,
        selectedArmies,
        guidance,
        officialPair ? 'classic-6' : objectiveLayout,
        primaryDeck === 'chapter-approved-duel' ? 'chapter-approved' : secondaryDeck,
        officialStrategy,
        (secondaryDeck === 'chapter-approved' && officialStrategy === 'fixed') || (primaryDeck === 'chapter-approved-duel' && Object.values(duelStrategies).includes('fixed')) ? fixedSelections : undefined,
        primaryDeck,
        primaryDeck === 'chapter-approved-duel' ? duelStrategies : undefined,
        primaryDeck === 'chapter-approved-duel' ? officialLayout : undefined,
        primaryDeck === 'chapter-approved-duel' ? attackerHomeZone : undefined,
        mode,
        doubles ? getDoublesSetup(sharedMode ? provisionalArmy : undefined) : undefined,
        !sharedMode,
        sharedMode ? undefined : clock,
        preset ? { ffaCpPolicy: mode === preset.input.mode ? preset.input.ffaCpPolicy : undefined, officialPrimaryBalance: profile, geometry: reuseGeometry && presetCompatible ? preset.geometry : undefined, sourceId: reuseGeometry && presetCompatible ? preset.sourceId : undefined } : pairedFfa ? { officialPrimaryBalance: profile } : undefined,
      )
      if (sharedMode) {
        const membership = await hostCurrentBattle(hostPlayerId, true)
        let clockReview = false
        if (preset && clock.preset !== 'off') {
          try { await configureRematchClock(membership, clock) } catch { clockReview = true }
        }
        navigate(`/shared?room=${membership.roomCode}${clockReview ? '&clockReview=1' : ''}`)
      } else {
        navigate(`/battle/${battleId}`)
      }
    } catch (reason) {
      setLocalError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setSharedWorking(false)
    }
  }

  if (loadingArmies || (rematchId || presetId) && !preset && !localError) return <div className="page-shell"><div className="loading-state" role="status">{tr("Loading saved armies…")}</div></div>
  if ((rematchId || presetId) && !preset && localError) return <main className="page-shell"><p role="alert">{tr(localError)}</p><Link to="/archive">{tr('Battle Archive')}</Link></main>
  if (armies.length === 0 && playMode !== 'shared') return <div className="page-shell"><div className="empty-state">
    <span className="eyebrow">{tr("Your first battle")}</span><h1>{tr("Add your first army")}</h1><p>{tr("Import a New Recruit JSON roster, then choose your format and commanders. You can add more rosters before playing.")}</p>
    <Link className="button button--gold" to="/army-import">{tr("Import army")}</Link>
  </div></div>

  const duel = mode === 'duel'
  const presetSaveControls = <>
    <label>{tr('Preset name')}<input maxLength={100} value={presetName} onChange={e => setPresetName(e.target.value)} /></label>
    <label><input type="checkbox" checked={pinPreset} onChange={e => setPinPreset(e.target.checked)} />{tr('Pin to Command Hub')}</label>
    <button type="button" disabled={!presetName.trim() || savingPreset} onClick={() => void saveCurrentPreset()}>{tr('Save battle preset')}</button>
    {presetMessage && <p role="status">{tr(presetMessage)}</p>}
  </>

  return (
    <main className="page-shell setup-page">
      <header className="launch-heading">
        <span className="eyebrow">{playMode === 'shared' ? tr('Online multiplayer · Choose format') : tr(`Local battle · Step ${step} of 3`, "Local battle · Step {0} of 3")}</span>
        <h1>{doubles ? tr('New Doubles 2v2 battle') : duel ? tr('New Duel 1v1 battle') : tr('New FFA 3 battle')}</h1>
      </header>
      {preset && <section className="panel">
        <h2>{presetId ? preset.name : tr('Play Rematch')}</h2>
        {quickPreset && playMode === 'local' && <p>{tr('Current library rosters are preselected when available. You can still choose the saved snapshots.')}</p>}
        {!presetId && <p>{tr('Review the recorded setup. A new session starts with fresh game state.')}</p>}
        <label><input type="checkbox" checked={reuseGeometry && presetCompatible} disabled={!presetCompatible} onChange={e => setReuseGeometry(e.target.checked)} />{tr('Reuse recorded battlefield')}</label>
        {!presetCompatible && <p>{tr('Changed rules or format use the new setup battlefield.')}</p>}
        {!quickPreset && preset.input.armies.map(army => <p key={army.id}><strong>{army.name}</strong> · {army.totalPoints} pts · <span>{tr(rosterDifference(army, currentPresetRoster(rosterRows, preset.sourceArmyIds[army.id])?.army))}</span></p>)}
        {quickPreset ? <details><summary>{tr('Save setup as a preset')}</summary>{presetSaveControls}</details> : presetSaveControls}
      </section>}
      {step === 1 && <div className="setup-mode-picker setup-devices" role="group" aria-label={tr("Play mode")}>
        <button type="button" aria-pressed={playMode === 'local'} onClick={() => { setPlayMode('local'); setLocalError(null) }}>
          <AppIcon name="army" />{tr("On one device")}
        </button>
        <button type="button" aria-pressed={playMode === 'shared'} disabled={!sharedConfigured} onClick={() => { setPlayMode('shared'); setLocalError(null) }}>
          <AppIcon name="signal" />{tr("Online multiplayer")}
        </button>
      </div>}
      {playMode === 'shared' && <p className="context-note">{tr("Already invited? ")}<Link className="button button--small" to="/shared">{tr("Join a lobby instead")}</Link>{tr(". Hosting creates an empty waiting room and does not start combat.")}</p>}
      {playMode === 'local' && <nav className="setup-steps" aria-label={tr("Battle setup steps")}>{(['Rules', 'Commanders', 'Battlefield & Start'] as const).map((label, index) => <button type="button" key={label} aria-current={step === index + 1 ? 'step' : undefined} onClick={() => goToStep((index + 1) as 1 | 2 | 3)}><span>{index + 1}</span><strong>{tr(label)}</strong></button>)}</nav>}
      <form id="battle-launch" noValidate onSubmit={(event) => void submit(event)}>
      <section className="setup-step setup-rules" hidden={step !== 1} aria-label={tr("Rules")}>
        <div className="setup-mode-picker setup-formats" role="group" aria-label={tr("Battle format")}>
          {([
            ['duel', 'Duel 1v1', '2 players', 'Head to head'],
            ['doubles2v2', 'Doubles 2v2', '4 players', 'Shared forces'],
            ['ffa3', 'FFA 3', '3 players', 'Free for all'],
          ] as const).map(([format, title, size, detail]) => (
            <button type="button" key={format} aria-pressed={mode === format} onClick={() => changeMode(format)}>
              <FormatGlyph mode={format} />
              <span className="setup-format-copy">
                <strong>{tr(title)}</strong>
                <span>{tr(size)} · {tr(detail)}</span>
                <RulesSourceBadge source={mode === format ? rules.source : format === 'ffa3' ? 'community' : 'official'} />
              </span>
              {mode === format && <AppIcon name="ready" />}
            </button>
          ))}
        </div>

        <div className="setup-rule-details">
        <section className="panel rules-source" aria-labelledby="rules-source-heading">
          <div className="rules-source__heading"><h3 id="rules-source-heading">{tr("Rules Source")}</h3><RulesSourceBadge source={rules.source} /></div>
          <h4>{tr(rules.title)}</h4>
          <p className="rules-source__description">{tr(rules.description)}</p>
          <dl className="rules-source__decks"><div><dt>{tr("Primary")}</dt><dd>{tr(rules.primary)}</dd></div><div><dt>{tr("Secondary")}</dt><dd>{tr(rules.secondary)}</dd></div></dl>
          <button type="button" className="rules-source__recommended" aria-pressed={usingRecommended} onClick={() => applyRecommended(mode)}>
            <span aria-hidden="true">{usingRecommended ? '✓' : '↺'}</span><span><strong>{usingRecommended ? tr('Recommended preset selected') : tr('Use recommended preset')}</strong><small>{officialPair ? tr('Official missions · Tactical by default') : tr('Balanced FFA v2 · Tactical · 7 objectives')}</small></span>
          </button>
          <InfoDisclosure label={tr("Rules references & format notes")}>
            <p className="context-note">{officialPair ? tr('Official identifies the selected mission format. Players confirm roster eligibility and physical conditions at the table.') : tr('FFA uses community Primary scoring and Balanced CP. Selecting Chapter Approved cards does not make FFA an official format.')}</p>
            <div className="rules-source__links"><a href={doubles ? 'https://assets.warhammer-community.com/eng_12-06_warhammer40000_doubles_event_companion-xyapytrwkz-9a6fljmnob.pdf' : 'https://assets.warhammer-community.com/eng_14-10_wh40k_event_companion-rdwnqprl4c-nj8oqogadv.pdf'} target="_blank" rel="noreferrer">{doubles ? tr('GW Doubles Event Companion v1.0') : tr('GW Event Companion v1.0')}</a><a href="https://www.warhammer-community.com/en-gb/downloads/warhammer-40000/" target="_blank" rel="noreferrer">{tr("GW downloads & updates")}</a></div>
          </InfoDisclosure>
        </section>
        {!doubles && <details className="panel setup-custom-settings">
          <summary>{tr("Custom / Homebrew settings")}</summary>
          <p className="context-note">{tr("Choose Cauldron or mix the available mission decks. Custom selections are labelled Community format.")}</p>
          <button type="button" onClick={() => { setPrimaryDeck('cauldron'); setSecondaryDeck('cauldron') }}>{tr("Use Cauldron preset")}</button>
          <div className="setup-custom-settings__fields">
            <label>{tr("Primary mode")}<select value={primaryDeck} onChange={(event) => changePrimary(event.target.value as PrimaryDeck)}>
              {officialPair ? <option value="chapter-approved-duel">{tr("Chapter Approved Duel · official matrix")}</option> : <option value="chapter-approved-ffa">{tr("Balanced FFA · community Primary")}</option>}
              <option value="cauldron">{tr("Cauldron · objectives + Operational Plan")}</option>
            </select></label>
            {primaryDeck !== 'chapter-approved-duel' && <label>{tr("Secondary deck")}<select value={secondaryDeck} onChange={(event) => setSecondaryDeck(event.target.value as SecondaryDeck)}>
              <option value="chapter-approved">{tr("Chapter Approved 2026–27 · ")}{duel ? tr('18 cards') : tr('FFA adaptation')}</option>
              <option value="cauldron">{tr("Cauldron v")}{CAULDRON_RULESET_VERSION} {tr(" · 15 cards")}</option>
            </select></label>}
          </div>
        </details>}
        <div className="panel setup-primary-picker">
          <h3>{primaryDeck === 'cauldron' ? tr('Cauldron missions') : tr('Mission format')}</h3>
          {pairedFfa && <label>{tr('FFA scoring profile')}<select value={profile} onChange={event => setProfile(event.target.value as OfficialPrimaryBalance)}>
            <option value="balanced-v2">{tr('Balanced FFA v2 · Both opponents count')}</option>
            <option value="balanced-v1">{tr('Balanced FFA v1 · Rotating Rival')}</option>
            {profile === 'original' && <option value="original">{tr('Original')}</option>}
          </select></label>}
          {v2 && <p className="context-note">{tr('Choose one Primary per player for the battle. You can apply one mission to everyone. Both enemies count. Primary and Secondary each cap at 15 VP per round and 45 VP per battle.')}</p>}
          {pairedFfa && playMode === 'shared' && activePlayers.map(primaryPicker)}
          {!v2 && mode === 'ffa3' && secondaryDeck === 'chapter-approved' && <RivalHelp />}
          {mode === 'ffa3' && <p className="context-note" role="note"><strong>{tr("Balanced CP (FFA):")}</strong> {tr(" Every commander automatically receives +2 CP when each Battle Round starts. From Round 3, players tied for the lowest VP get +1 Underdog CP (no bonus if all scores are tied). No extra Core CP in individual Command phases. Manual +CP/−CP stays available for abilities and corrections.")}</p>}
          {!v2 && primaryDeck === 'chapter-approved-ffa' && <InfoDisclosure label={tr("How this Primary works")}><p className="context-note">{tr("Balanced FFA adaptation of five 11th edition mirror cards, with adjusted VP values. Each player freely selects a Primary below for the whole battle; it is not automatically assigned by Detachment. Primary uses your Current Rival for that Battle Round, including HOME, territory, comparisons and destroyed units. Secondary cards keep the Rival assigned when drawn. Rounds 1/3/5: A → B → C → A. Rounds 2/4: A → C → B → A. Primary scores up to 15 VP per round and 45 VP per battle. Operational Plans do not score.")}</p></InfoDisclosure>}
          {primaryDeck === 'chapter-approved-duel' && <InfoDisclosure label={tr("How this Primary works")}><p className="context-note">{tr("Official ")}{doubles ? tr('Doubles matrix: each force chooses one Force Disposition available to either army') : tr('1v1 matrix: each player chooses a Force Disposition available to their Detachment')}{tr(". Their row against the opponent’s choice determines their own Primary. Use one of three terrain layouts for that pairing. The physical battlefield decides control, actions and markers; confirm each condition at the correct scoring window. 45 Primary + 45 Secondary + 10 Battle Ready VP.")}</p></InfoDisclosure>}
          {primaryDeck === 'cauldron' && <p className="context-note">{tr("Objectives and Operational Plans use Cauldron community scoring. Assign a plan to each commander in the next step.")}</p>}
        </div>
        {secondaryDeck === 'chapter-approved' && primaryDeck !== 'chapter-approved-duel' && <section className="panel setup-secondary-picker">
            <label>{tr("Secondary strategy")}<select value={officialStrategy} onChange={(event) => setOfficialStrategy(event.target.value as OfficialSecondaryStrategy)}>
              <option value="tactical">{tr("Tactical · draw two each Command phase")}</option>
              <option value="fixed">{tr("Fixed · choose two eligible cards per player")}</option>
            </select></label>
            <InfoDisclosure label={tr("Secondary strategy details")}><p className="context-note">{officialStrategy === 'fixed'
              ? tr('Fixed: choose two eligible cards for each player. They remain active throughout the battle and each can score up to 20 VP.')
              : tr('Tactical: draw two cards at each own Command phase. There is no free general mulligan: once per battle New Orders replaces one card for 1 CP; specific When Drawn cards have their own replacement rules. At your turn end, discard active cards to gain 1 CP.')} {tr(" Secondary scores up to 15 VP per round and 45 VP per battle. ")}{duel ? tr('Duel uses the two-player card text.') : v2 ? tr('Only kills by your army count, in any turn.') : tr('FFA cards keep their assigned Secondary Rival. Enemy presence checks both other armies. Only your army’s kills against that assigned Rival score. Tactical is recommended; Fixed is experimental because target availability depends on the matchup.')}</p></InfoDisclosure>
        </section>}
        {playMode === 'shared' && <div className="panel setup-footer"><p>{tr("After creating your room, players join, choose their own rosters and dispositions. You can configure turn order and Doubles teams as host inside the lobby.")}</p></div>}
        </div>
      </section>
      <section className="setup-step" hidden={step !== 2 || playMode === 'shared'} aria-label={tr("Commanders")}>
        <h2>{tr("Assign your commanders")}</h2>
        <div className="setup-toolbar">
          <button type="button" onClick={randomizeZones}>{tr("Randomize zones")}</button>
          <button type="button" onClick={randomizeTurns}>{tr("Randomize turn order")}</button>
        </div>
        {doubles && <div className="cauldron-player-grid cauldron-player-grid--duel">{([0, 1] as const).map((team) => {
          const captain = activePlayers[teamCaptainIndex(team)]
          const opponent = activePlayers[teamCaptainIndex(1 - team)]
          const mission = captain.forceDisposition && opponent.forceDisposition
            ? DUEL_MISSIONS[DUEL_PRIMARY_MATRIX[captain.forceDisposition][opponent.forceDisposition]] : undefined
          return <section className="panel player-setup-card" key={team} style={{ borderTopColor: `var(--player-${captain.turnPosition - 1})` }}>
            <h3>{tr("Team ")}{team === 0 ? tr('Alpha') : tr('Bravo')} {tr(" · Shared Force")}</h3>
            <label>{tr("Team name")}<input value={teamNames[team]} onChange={(event) => setTeamNames((current) => current.map((name, index) => index === team ? event.target.value : name))} /></label>
            <p className="context-note">{tr("Seats ")}{team * 2 + 1} & {team * 2 + 2} {tr(" · one turn, CP pool, VP score and Secondary deck.")}</p>
            {playMode === 'shared' ? <p className="context-note">{tr("The team captain chooses Force Disposition in the online lobby.")}</p> : <label>{tr("Force Disposition")}<select value={captain.forceDisposition ?? 'take-and-hold'} onChange={(event) => updatePlayer(teamCaptainIndex(team), 'forceDisposition', event.target.value as typeof DISPOSITIONS[number])}>
              {DISPOSITIONS.map((disposition) => <option key={disposition} value={disposition}>{DISPOSITION_NAMES[disposition]}</option>)}
            </select></label>}
            {playMode === 'local' && mission && <p className="plan-description">{tr("Team Primary: ")}<strong>{mission.name}</strong> · <a href={mission.url} target="_blank" rel="noreferrer">{tr("Full card")}</a></p>}
            <label>{tr("Force composition")}<select value={teamTypes[team]} onChange={(event) => setTeamTypes((current) => current.map((kind, i) => i === team ? event.target.value as 'unified' | 'convenience' : kind) as typeof current)}>
              <option value="convenience">{tr("Force of Convenience · different faction keywords")}</option>
              <option value="unified">{tr("Unified Force · same required faction keywords")}</option>
            </select></label>
            {playMode === 'shared' ? <p className="context-note">{tr("A valid team Warlord will be assigned from the armies staged in the lobby.")}</p> : <label>{tr("One Warlord for the force")}<select value={teamWarlords[team] && warlordOptions(team).some((option) => option.value === teamWarlords[team]) ? teamWarlords[team] : warlordOptions(team)[0]?.value ?? ''} onChange={(event) => setTeamWarlords((current) => ({ ...current, [team]: event.target.value }))}>
              {warlordOptions(team).length === 0 && <option value="">{tr("Import an army with a CHARACTER")}</option>}
              {warlordOptions(team).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select></label>}
            <InfoDisclosure label={tr("GW Doubles restrictions")}><p className="context-note">{tr("One Warlord and one Force Disposition per force. Unique datasheets, Epic Heroes, Enhancements and once-per-army upgrades cannot be duplicated across teammates. Unified/Convenience classification must match the faction keywords; the app does not invent synergies. For GW Doubles, both teammates share one CP pool and one set of Stratagem usage limits.")}</p></InfoDisclosure>
          </section>
        })}</div>}
        <div className={`cauldron-player-grid${officialPair ? ' cauldron-player-grid--duel' : ''}`}>{activePlayers.map((player, index) => (
          <section className="panel player-setup-card" key={player.id} style={{ borderTopColor: `var(--player-${player.turnPosition - 1})` }}>
            <div className="player-setup-card__title"><span>{tr("Player ")}{index + 1}{doubles && ` · ${teamNames[Math.floor(index / 2)]}`}</span><strong>{tr("Zone ")}{player.deploymentZone} {tr(" · Turn ")}{player.turnPosition}</strong></div>
            {playMode === 'shared' ? <p className="context-note">{tr("Player ")}{index + 1}{tr(": name is loaded from their online profile when joining the lobby (guests keep a seat label).")}</p> : <label>{tr("Player name")}<input id={`commander-${index}-name`} aria-describedby={invalidFieldId === `commander-${index}-name` ? 'setup-error' : undefined} aria-invalid={invalidFieldId === `commander-${index}-name`} value={player.name} required onChange={(event) => updatePlayer(index, 'name', event.target.value)} /></label>}
            {playMode === 'shared' ? <p className="context-note">{tr("This commander will select their own army after joining the lobby.")}</p> : <label>{tr("Saved army")}<select id={`commander-${index}-army`} aria-describedby={invalidFieldId === `commander-${index}-army` ? 'setup-error' : undefined} aria-invalid={invalidFieldId === `commander-${index}-army`} value={player.armyId} onChange={(event) => updatePlayer(index, 'armyId', event.target.value)}>
              {rosterRows.map(({ army, status }) => <option key={army.id} value={army.id}>{army.faction} · {army.totalPoints} {tr(" pts · ")}{army.name} · {tr(status ?? 'local')}{army.library?.variantOf ? tr(' · Variant') : ''}</option>)}
              {preset && preset.input.armies.length > 0 && <optgroup label={tr('Recorded roster snapshots')}>{preset.input.armies.map((army) => <option key={army.id} value={army.id}>{army.faction} · {army.totalPoints} {tr(" pts · ")}{army.name}</option>)}</optgroup>}
            </select></label>}
            {playMode === 'local' && player.armyId && rosterRows.some(row => row.id === player.armyId) && <Link className="button button--small" target="_blank" rel="noopener noreferrer" to={`/army/${encodeURIComponent(player.armyId)}/edit`}>{tr("Edit roster ↗")}</Link>}
            {!doubles && <div className="setup-pair">
              <label>{tr("Deployment zone")}<select id={`commander-${index}-zone`} aria-describedby={invalidFieldId === `commander-${index}-zone` ? 'setup-error' : undefined} aria-invalid={invalidFieldId === `commander-${index}-zone`} value={player.deploymentZone} onChange={(event) => updatePlayer(index, 'deploymentZone', event.target.value as DeploymentZone)}>
                {(duel ? ['A', 'B'] : ['A', 'B', 'C']).map((zone) => <option key={zone}>{zone}</option>)}
              </select></label>
              <label>{tr("Turn position")}<select id={`commander-${index}-turn`} aria-describedby={invalidFieldId === `commander-${index}-turn` ? 'setup-error' : undefined} aria-invalid={invalidFieldId === `commander-${index}-turn`} value={player.turnPosition} onChange={(event) => updatePlayer(index, 'turnPosition', Number(event.target.value) as TurnPosition)}>
                {(duel ? [1, 2] : [1, 2, 3]).map((position) => <option key={position}>{position}</option>)}
              </select></label>
            </div>}
            {primaryDeck === 'chapter-approved-duel' && duel ? <>
              {playMode === 'shared' ? <p className="context-note">{tr("Force Disposition is selected by this commander after claiming their online seat.")}</p> : <label>{tr("Force Disposition")}<select value={player.forceDisposition} onChange={(event) => updatePlayer(index, 'forceDisposition', event.target.value as typeof DISPOSITIONS[number])}>
                {DISPOSITIONS.map((disposition) => <option key={disposition} value={disposition}>{DISPOSITION_NAMES[disposition]}</option>)}
              </select></label>}
              {playMode === 'local' && player.forceDisposition && activePlayers[1 - index]?.forceDisposition && (() => {
                const mission = DUEL_MISSIONS[DUEL_PRIMARY_MATRIX[player.forceDisposition!][activePlayers[1 - index].forceDisposition!]]
                return <p className="plan-description">{tr("Your Primary: ")}<strong>{mission.name}</strong> · <a href={mission.url} target="_blank" rel="noreferrer">{tr("Full card")}</a></p>
              })()}
            </> : primaryDeck === 'chapter-approved-ffa' && !duel ? <>
              {playMode === 'local' && primaryPicker(player, index)}
            </> : primaryDeck === 'cauldron' ? <><label>{tr("Operational Plan")}<select value={player.operationalPlanId} onChange={(event) => updatePlayer(index, 'operationalPlanId', event.target.value as OperationalPlanId)}>
              {OPERATIONAL_PLAN_IDS.map((planId) => <option key={planId} value={planId}>{OPERATIONAL_PLAN_DEFINITIONS[planId].name}</option>)}
            </select></label>
            <p className="plan-description">{tr(OPERATIONAL_PLAN_DEFINITIONS[player.operationalPlanId].description)}</p></> : null}
            {primaryDeck === 'chapter-approved-duel' && (!doubles || index === 0 || index === 2) && <label>{tr("Secondary strategy")}<select value={duelStrategies[player.id]} onChange={(event) => setDuelStrategies((current) => ({ ...current, [player.id]: event.target.value as OfficialSecondaryStrategy }))}>
              <option value="tactical">{tr("Tactical · draw from deck")}</option><option value="fixed">{tr("Fixed · choose two cards")}</option>
            </select></label>}
            {(primaryDeck === 'chapter-approved-duel' ? (!doubles || index === 0 || index === 2) && duelStrategies[player.id] === 'fixed' : secondaryDeck === 'chapter-approved' && officialStrategy === 'fixed') && <div className="setup-pair">
              {([0, 1] as const).map((slot) => <label key={slot}>{tr("Fixed Secondary ")}{slot + 1}
                <select id={`commander-${index}-fixed-${slot + 1}`} aria-describedby={invalidFieldId === `commander-${index}-fixed-${slot + 1}` ? 'setup-error' : undefined} aria-invalid={invalidFieldId === `commander-${index}-fixed-${slot + 1}`} value={fixedSelections[player.id][slot]} onChange={(event) => setFixedSelections((current) => ({
                  ...current,
                  [player.id]: current[player.id].map((id, index) => index === slot ? event.target.value as OfficialSecondaryId : id) as [OfficialSecondaryId, OfficialSecondaryId],
                }))}>
                  {OFFICIAL_FIXED_IDS.map((id) => <option key={id} value={id}>{OFFICIAL_SECONDARY_BY_ID[id].name}</option>)}
                </select>
              </label>)}
            </div>}
          </section>
        ))}</div>
      </section>
      <section className="setup-step setup-deploy" hidden={step !== 3 || playMode === 'shared'} aria-label={tr("Battlefield and start")}>
        <h2>{tr("Battlefield & Start")}</h2>
        <section className="panel launch-review" aria-label={tr("Battle setup summary")}>
          <div className="launch-meta"><span className="eyebrow">{tr("Ready to deploy")}</span><RulesSourceBadge source={rules.source} /></div>
          <h3>{tr(rules.title)}</h3>
          <p>{tr(rules.primary)} · {tr(rules.secondary)}</p>
          <ol>
            {[...activePlayers].sort((a, b) => a.turnPosition - b.turnPosition).map((player) => {
              const army = armies.find((item) => item.id === player.armyId)
              const team = doubles ? teamNames[Math.floor(activePlayers.indexOf(player) / 2)] : ''
              return <li key={player.id} style={{ borderColor: `var(--player-${player.turnPosition - 1})` }}>
                <strong>{player.name}</strong>
                <span>{tr("Zone ")}{player.deploymentZone}{tr(" · Turn ")}{player.turnPosition}</span>
                <small>{team && `${team} · `}{army?.faction} · {army?.name} · {army?.totalPoints} {tr("pts")}</small>
              </li>
            })}
          </ol>
          <button type="button" onClick={() => goToStep(2)}>{tr("Edit")} · {tr("Commanders")}</button>
        </section>
        <ClockSettings value={clock} onChange={setClock} />
        <section className="panel setup-field-options">
          {primaryDeck === 'chapter-approved-duel' && <><InfoDisclosure label={tr("Official pairing & setup instructions")}><p className="context-note">{tr("Secondary deck: Chapter Approved 2026–27. Each force chooses Tactical or Fixed. In Doubles, both players share their active Secondary cards. Pick the recommended layout for your pairing. Roll for Attacker/Defender, then roll separately for first turn as described in the ")}<a href="https://assets.warhammer-community.com/eng_14-10_wh40k_event_companion-rdwnqprl4c-nj8oqogadv.pdf" target="_blank" rel="noreferrer">{tr("Warhammer Event Companion")}</a>{tr(". Assign A/B HOME to your actual objectives and turn positions to the first-turn roll. The app’s central and expansion names are generic; use the physical layout to identify them.")}</p></InfoDisclosure><Link to="/terrain-layouts" target="_blank">{tr("Preview official terrain layouts")}</Link><label>{tr("Pairing layout")}<select value={officialLayout} onChange={(event) => setOfficialLayout(Number(event.target.value) as 1 | 2 | 3)}><option value={1}>{tr("Layout A")}</option><option value={2}>{tr("Layout B")}</option><option value={3}>{tr("Layout C")}</option></select></label></>}
          {primaryDeck === 'chapter-approved-duel' && <label>{tr("Attacker HOME assignment")}<select value={attackerHomeZone} onChange={(event) => setAttackerHomeZone(event.target.value as 'A' | 'B')}><option value="A">{tr("A-HOME · Attacker / B-HOME · Defender")}</option><option value="B">{tr("B-HOME · Attacker / A-HOME · Defender")}</option></select></label>}
          <label>{tr("Guidance level")}<select value={guidance} onChange={(event) => setGuidance(event.target.value as GuidanceLevel)}>
            <option value="guided">{tr("Guided — full contextual reminders")}</option>
            <option value="fast">{tr("Fast — essential reminders only")}</option>
          </select></label>
          {!officialPair && <label>{tr("Objective layout")}<select id="battlefield-layout" aria-describedby={invalidFieldId === 'battlefield-layout' ? 'setup-error' : undefined} aria-invalid={invalidFieldId === 'battlefield-layout'} value={secondaryDeck === 'chapter-approved' ? 'expanded-7' : objectiveLayout} disabled={secondaryDeck === 'chapter-approved'} onChange={(event) => setObjectiveLayout(event.target.value as CauldronObjectiveLayout)}>
            <option value="expanded-7">{secondaryDeck === 'chapter-approved' ? tr('7 objectives — 3 HOME + AB/AC/BC-NEUTRAL + CENTER') : tr('7 objectives — 3 HOME + N1/N2/N3 + CENTER')}</option>
            <option value="classic-6">{tr("6 objectives — 3 HOME + N1/N2/N3")}</option>
          </select></label>}
          {playMode === 'shared' && <label>{tr("Shared host seat")}<select value={hostPlayerId} onChange={(event) => setHostPlayerId(event.target.value)}>
            {activePlayers.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
          </select></label>}
          {secondaryDeck === 'cauldron' && primaryDeck !== 'chapter-approved-duel' && (duel
            ? <p className="context-note">{tr("Duel changes only the player topology: 2 turns per Battle Round, A/B HOME objectives, and a permanent Rival. Primary, Secondary, Operational Plans and scoring caps use the Cauldron ")}{CAULDRON_RULESET_VERSION} {tr(" balance rules.")}</p>
            : <p className="context-note">{tr("The 7-objective layout treats CENTER as a neutral objective. Gather Intel requires CENTER.")}</p>)}
          {playMode === 'shared' && <p className="context-note">{tr("Every commander picks their army in the lobby and marks Ready. The temporary setup does not publish your library rosters to other players. The battle starts only when all seats are ready.")}</p>}
        </section>
        <button type="button" className="button" onClick={()=>setPresent(true)}>{tr('Battle preview')}</button>
        {present && <Muster close={()=>setPresent(false)} form="battle-launch" commanders={activePlayers.map((player,i)=>{
          const team=doubles?Math.floor(i/2):i
          const own=activePlayers[doubles?teamCaptainIndex(team):team]?.forceDisposition ?? (doubles?'take-and-hold':undefined)
          const other=activePlayers[doubles?teamCaptainIndex(1-team):1-team]?.forceDisposition ?? (doubles?'take-and-hold':undefined)
          const matrix=primaryDeck==='chapter-approved-duel'
          return {
            name:player.name, army:armies.find(a=>a.id===player.armyId),
            role:matrix?tr(player.deploymentZone===attackerHomeZone?'Attacker':'Defender'):player.deploymentZone,
            mission:matrix && own && other ? DUEL_MISSIONS[DUEL_PRIMARY_MATRIX[own][other]].name
              : primaryDeck==='chapter-approved-ffa' && player.officialPrimaryId ? selectedMissions[player.officialPrimaryId].name : player.operationalPlanId?.replaceAll('_',' ')
          }
        })}/>}
        {!preset && <InfoDisclosure label="Save setup as a preset">{presetSaveControls}</InfoDisclosure>}
      </section>
      <footer className="setup-step-actions">
        {(localError || error) && <div id="setup-error" className="alert alert--danger" role="alert">{tr(localError ?? error)}</div>}
        {playMode === 'shared'
          ? <button className="button button--gold" type="submit" disabled={sharedWorking || loading || !sharedConfigured}>
              {sharedWorking ? tr('Creating room…') : tr(`Create ${activePlayers.length}-player lobby`, "Create {0}-player lobby")}
            </button>
          : <>
            {step > 1 && <button type="button" onClick={() => goToStep((step - 1) as 1 | 2)}>{tr("Back")}</button>}
            {step < 3
              ? <button key="next" className="button--gold" type="button" onClick={() => goToStep((step + 1) as 2 | 3)}>
                  {step === 1 ? tr('Next: Commanders') : tr('Next: Battlefield')}<AppIcon name="next" />
                </button>
              : <button key="start" className="button button--gold" type="submit" disabled={loading || sharedWorking}>
                  {loading ? tr('Preparing…') : tr('Start locally')}<AppIcon name="next" />
                </button>}
          </>}
      </footer>
      </form>
    </main>
  )
}
