import type { CompanionEvent, CompanionState } from './companion'
import type { UnitMapChange, UnitTrackingState } from '../battlefield/unitTracking'
import type { BattleClockState, ClockConfig } from '../../features/battleClock/model'
import type { Army, UnitState, CombatProfileState } from '../army/types'
import type { ReactionWindow, TimingState } from '../stratagems/types'
import type { BattlefieldGeometry } from '../battlefield/types'

export const BATTLE_PHASES = [
  'COMMAND',
  'MOVEMENT',
  'SHOOTING',
  'CHARGE',
  'FIGHT',
  'END_TURN',
] as const

export type BattlePhase = typeof BATTLE_PHASES[number]
export type GuidanceLevel = 'guided' | 'fast'
export type ScoreCategory = 'primary' | 'secondary' | 'plan' | 'adjustment'
export type BattleLifecycleStatus = 'active' | 'completed' | 'abandoned'

export type PlayerSetup = {
  id: string
  name: string
  faction?: string
  armyId?: string
  deploymentZone?: string
  turnPosition?: number
  startingCp?: number
}

export type ObjectiveDefinition = {
  id: string
  name: string
  type: 'home' | 'neutral' | 'other'
}

export type DoublesForce = {
  id: string
  name: string
  /** Two independently owned armies, sharing a battlefield turn and score. */
  memberPlayerIds: [string, string]
  /** Existing Duel scoring/turn slot, not an exclusive authority to play. */
  captainPlayerId: string
  /** Chosen from a disposition available to either army in the force. */
  forceDisposition: string
  /** Games Workshop Doubles distinction; not inferred solely from faction names. */
  forceType: 'unified' | 'convenience'
  warlord: { playerId: string; unitId: string }
}

export type DoublesSetup = {
  rulesVersion: 'GW-Doubles-1.0'
  forces: [DoublesForce, DoublesForce]
}

export type BattleSetup = {
  battleClock?: ClockConfig
  gameId: string
  rulesetId: string
  players: PlayerSetup[]
  armies: Record<string, Army>
  turnOrder: string[]
  objectives: ObjectiveDefinition[]
  maxRounds: number
  guidanceLevel: GuidanceLevel
  rulesetConfig?: unknown
  doubles?: DoublesSetup
  battlefieldAttackerHomeZone?: 'A' | 'B'
  /** Absent in historical sessions: retain the June 2026 catalogue. */
  battlefieldSourceId?: string
  createdAt: string
}

export type ScoreBreakdown = Record<ScoreCategory, number>

export type BattleCorrection =
  | { kind: 'UNIT_COMBAT'; playerId: string; unitId: string; value: Record<string, CombatProfileState> }
  | { kind: 'CP'; playerId: string; value: number }
  | { kind: 'SCORE'; playerId: string; category: ScoreCategory; value: number }
  | { kind: 'UNIT_MODELS'; playerId: string; unitId: string; value: number }
  | { kind: 'UNIT_WOUNDS'; playerId: string; unitId: string; value: number }
  | { kind: 'UNIT_BATTLESHOCK'; playerId: string; unitId: string; value: boolean }
  | { kind: 'OBJECTIVE_CONTROL'; objectiveId: string; controllerPlayerId: string | null }
  | { kind: 'OBJECTIVE_OC'; objectiveId: string; playerId: string; value: number }

export type PlayerState = {
  id: string
  name: string
  faction?: string
  armyId?: string
  deploymentZone?: string
  turnPosition?: number
  cp: number
  score: ScoreBreakdown
  units: Record<string, UnitState>
}

export type ObjectiveState = ObjectiveDefinition & {
  playerOC: Record<string, number>
  controllerPlayerId: string | null
}

export type ObjectiveControlSnapshot = {
  round: number
  playerId?: string
  objectiveControllers: Record<string, string | null>
  objectiveStates: Record<string, {
    controllerPlayerId: string | null
    playerOC: Record<string, number>
  }>
  capturedAt: string
}

export type MissionActionStatus = 'ACTIVE' | 'COMPLETED' | 'FAILED' | 'CANCELLED'
export type MissionActionType = 'SECURE_DATA' | 'SCAN_SIGNAL' | 'SABOTAGE' | 'CUSTOM'
export type MissionActionLocationType = 'NEUTRAL_OBJECTIVE' | 'BATTLEFIELD_CENTRE' | 'CUSTOM'

export type MissionActionState = {
  id: string
  playerId: string
  unitId: string
  type: MissionActionType
  name: string
  targetObjectiveId?: string
  locationType?: MissionActionLocationType
  startedRound: number
  startedTurn: number
  status: MissionActionStatus
  linkedSecondaryCardId?: string
  endedRound?: number
  endedTurn?: number
  failureReason?: string
}

type BattleEventMetadata = {
  id: string
  actionId: string
  timestamp: string
  actorPlayerId?: string
  undoable: boolean
  /** Deterministic rules consequence; rebuilt from its combat event, never published separately. */
  derivedFromCombatId?: string
}

/** Optional provenance; the existing player attribution still drives scoring. */
export type CombatAttribution = {
  destroyedByPlayerId?: string | null
  attackerUnitId?: string | null
  note?: string
}

/** Amounts are actual losses after tabletop allocation, never nominal weapon Damage. */
export type CombatResolution = CombatAttribution & {
  playerId: string
  unitId: string
  kind: 'damage' | 'heal' | 'restore'
  allocations: Array<{ profileId: string; wounds?: number; models?: number }>
  allowDestroyed?: boolean
}

export type BattleEvent = BattleEventMetadata & (
  | CompanionEvent
  | { type: 'UNIT_TRACKING_CHANGED'; payload: { enabled: boolean } }
  | { type: 'UNIT_MAP_CHANGED'; payload: UnitMapChange }
  | { type: 'UNIT_COMBAT_RESOLVED'; payload: CombatResolution }
  | { type: 'GAME_STARTED'; payload: Record<string, never> }
  | { type: 'GAME_ENDED'; payload: Record<string, never> }
  | { type: 'GAME_ABANDONED'; payload: Record<string, never> }
  | { type: 'ROUND_STARTED'; payload: { round: number } }
  | { type: 'ROUND_ENDED'; payload: { round: number } }
  | { type: 'TURN_STARTED'; payload: { playerId: string } }
  | { type: 'TURN_ENDED'; payload: { playerId: string } }
  | { type: 'PHASE_CHANGED'; payload: { phase: BattlePhase } }
  | { type: 'CP_GAINED'; payload: { playerId: string; amount: number; source?: 'core' | 'strategic-commander'; turnId?: string } }
  | { type: 'CP_SPENT'; payload: { playerId: string; amount: number } }
  | { type: 'SCORE_ADJUSTED'; payload: { playerId: string; category: ScoreCategory; delta: number } }
  | { type: 'STATE_CORRECTED'; payload: { correction: BattleCorrection; reason: string; quickUndo?: { expectedLastEventId: string; actionId: string; expectedBaselineEventIds?: string[] } } }
  | { type: 'BATTLEFIELD_LAYOUT_CHANGED'; payload: { geometry: BattlefieldGeometry } }
  | {
    type: 'UNIT_MODEL_DESTROYED'
    payload: { playerId: string; unitId: string; amount: number } & CombatAttribution
  }
  | { type: 'UNIT_MODEL_RESTORED'; payload: { playerId: string; unitId: string; amount: number } }
  | {
    type: 'UNIT_WOUNDS_CHANGED'
    payload: { playerId: string; unitId: string; woundsRemaining: number } & CombatAttribution
  }
  | {
    type: 'UNIT_DESTROYED'
    payload: { playerId: string; unitId: string } & CombatAttribution
  }
  | { type: 'UNIT_BATTLESHOCK_CHANGED'; payload: { playerId: string; unitId: string; battleShocked: boolean } }
  | { type: 'BATTLESHOCK_TEST_RESOLVED'; payload: { playerId: string; unitId: string; passed: boolean } }
  | { type: 'ABILITY_USED'; payload: { playerId: string; unitId: string; abilityName: string; used: boolean } }
  | { type: 'OBJECTIVE_OC_CHANGED'; payload: { objectiveId: string; playerId: string; oc: number } }
  | { type: 'OBJECTIVE_CONTROL_CHANGED'; payload: { objectiveId: string; controllerPlayerId: string | null } }
  | { type: 'MISSION_ACTION_STARTED'; payload: { action: MissionActionState } }
  | {
    type: 'MISSION_ACTION_COMPLETED'
    payload: { actionId: string; endedRound: number; endedTurn: number }
  }
  | {
    type: 'MISSION_ACTION_FAILED'
    payload: { actionId: string; endedRound: number; endedTurn: number; reason: string }
  }
  | {
    type: 'MISSION_ACTION_CANCELLED'
    payload: { actionId: string; endedRound: number; endedTurn: number; reason?: string }
  }
  | { type: 'REACTION_WINDOW_OPENED'; payload: { window: ReactionWindow } }
  | { type: 'REACTION_HOLD_REQUESTED'; payload: { window: ReactionWindow } }
  | { type: 'REACTION_HOLD_REFINED'; payload: { window: ReactionWindow } }
  | { type: 'REACTION_PASSED'; payload: { reactionWindowId: string; playerId: string } }
  | {
    type: 'STRATAGEM_USED'
    payload: {
      playerId: string
      stratagemId: string
      stratagemName: string
      cpCost: number
      reactionWindowId?: string
    }
  }
  | { type: 'REACTION_WINDOW_RESOLVED'; payload: { reactionWindowId: string } }
  | { type: 'REACTION_WINDOW_CANCELLED'; payload: { reactionWindowId: string } }
  | { type: 'RULESET_EVENT'; payload: { rulesetId: string; action: string; data: unknown } }
)

type EventMetadataKeys = keyof BattleEventMetadata
export type BattleEventInput = BattleEvent extends infer Event
  ? Event extends BattleEvent
    ? Omit<Event, EventMetadataKeys>
    : never
  : never

export type GameState = {
  companion?: CompanionState
  gameId: string
  rulesetId: string
  status: BattleLifecycleStatus
  round: number
  activePlayerId: string
  phase: BattlePhase
  turnOrder: string[]
  maxRounds: number
  /** Event-projected rules mode; canonical source is setup.doubles. */
  doubles?: DoublesSetup
  players: Record<string, PlayerState>
  objectives: Record<string, ObjectiveState>
  snapshots: {
    roundStart: ObjectiveControlSnapshot[]
    turnStart: ObjectiveControlSnapshot[]
  }
  timing: TimingState
  missionActions: Record<string, MissionActionState>
  unitTracking?: UnitTrackingState
  battlefield?: BattlefieldGeometry
  events: BattleEvent[]
  createdAt: string
  updatedAt: string
}

export type BattleSession = {
  battleClock?: BattleClockState
  setup: BattleSetup
  state: GameState
  redoActions: BattleEvent[][]
}
