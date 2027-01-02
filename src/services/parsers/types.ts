/**
 * 官方 WorldState 原始 JSON 类型与六大卡片标准化视图模型（ViewModel）定义
 */

import type { VoidTierCode } from '../../i18n/zh-CN'
import type {
  RawConquest,
  RawDescent,
  RawEndlessXpCategoryChoice,
  RawEndlessXpScheduleEntry,
  RawLiteSortie,
  RawSyndicateJob,
} from '../../types/endgame'

export interface RawMongoId {
  $oid?: string
}

export interface RawSyndicateMission {
  _id?: RawMongoId
  Tag?: string
  Seed?: number
  Activation?: unknown
  Expiry?: unknown
  Nodes?: string[]
  Jobs?: RawSyndicateJob[]
}

export interface RawActiveMission {
  _id?: RawMongoId
  Region?: number
  Seed?: number
  Activation?: unknown
  Expiry?: unknown
  Node?: string
  MissionType?: string
  Modifier?: string
  Hard?: boolean
}

export interface RawVoidStorm {
  _id?: RawMongoId
  Node?: string
  Activation?: unknown
  Expiry?: unknown
  ActiveMissionTier?: string
  MissionType?: string
}

export interface RawSortieVariant {
  missionType?: string
  modifierType?: string
  node?: string
  tileset?: string
}

export interface RawSortie {
  _id?: RawMongoId
  Activation?: unknown
  Expiry?: unknown
  Boss?: string
  Reward?: string
  Variants?: RawSortieVariant[]
}

export interface RawVoidTraderManifestItem {
  ItemType?: string
  PrimePrice?: number
  RegularPrice?: number
}

export interface RawVoidTrader {
  _id?: RawMongoId
  Activation?: unknown
  Expiry?: unknown
  Character?: string
  Node?: string
  Manifest?: RawVoidTraderManifestItem[]
}

export interface RawWorldState {
  Time?: number
  BuildLabel?: string
  SyndicateMissions?: RawSyndicateMission[]
  ActiveMissions?: RawActiveMission[]
  VoidStorms?: RawVoidStorm[]
  Sorties?: RawSortie[]
  LiteSorties?: RawLiteSortie[]
  VoidTraders?: RawVoidTrader[]
  Conquests?: RawConquest[]
  EndlessXpSchedule?: RawEndlessXpScheduleEntry[]
  EndlessXpChoices?: RawEndlessXpCategoryChoice[]
  Descents?: RawDescent[]
}

// ==================== 1. 开放世界循环 ====================

export type OpenWorldId = 'cetus' | 'vallis' | 'cambion' | 'duviri' | 'zariman'

export type CycleTone =
  | 'amber'
  | 'gold'
  | 'warm'
  | 'crimson'
  | 'indigo'
  | 'rose'
  | 'sky'
  | 'steel'
  | 'emerald'
  | 'violet'
  | 'slate'

export interface OpenWorldCycleItem {
  id: OpenWorldId
  name: string
  regionLabel: string
  stateLabel: string
  nextStateLabel: string
  tone: CycleTone
  expiryMs: number | null
  progressPercent: number
  isReady: boolean
}

// ==================== 2. 虚空裂缝 ====================

export type FissureCategory = 'normal' | 'steel-path' | 'void-storm'

export interface FissureItem {
  id: string
  category: FissureCategory
  tierCode: VoidTierCode
  tierName: string
  tierOrder: number
  missionType: string
  nodeCode: string
  nodeName: string
  planetName: string
  faction: string
  activationMs: number | null
  expiryMs: number
}

export interface FissuresData {
  normal: FissureItem[]
  steelPath: FissureItem[]
  voidStorms: FissureItem[]
}

// ==================== 3. 仲裁 ====================

export interface ArbitrationEntry {
  hourStartMs: number
  expiryMs: number
  nodeCode: string
  nodeName: string
  planetName: string
  missionType: string
  faction: string
}

export interface ArbitrationData {
  current: ArbitrationEntry | null
  upcoming: ArbitrationEntry[]
  usingOracleFallback: boolean
}

// ==================== 4. 钢铁之路侵袭 ====================

export interface IncursionItem {
  id: string
  nodeCode: string
  nodeName: string
  planetName: string
  missionType: string
  faction: string
  levelRangeText: string | null
}

export interface IncursionsData {
  items: IncursionItem[]
  resetExpiryMs: number
}

// ==================== 5. 每日突击 ====================

export interface SortieStageItem {
  stageIndex: number
  levelRange: string
  missionType: string
  nodeCode: string
  nodeName: string
  planetName: string
  modifierText: string
}

export interface SortieData {
  id: string
  bossName: string
  faction: string
  activationMs: number | null
  expiryMs: number | null
  stages: SortieStageItem[]
}

// ==================== 6. 虚空商人 ====================

export type BaroItemCategory = 'mod' | 'weapon' | 'utility' | 'cosmetic'

export interface VoidTraderItem {
  id: string
  itemType: string
  rawItemType: string
  name: string
  category: BaroItemCategory
  ducats: number
  credits: number
  isSpecialOffer?: boolean
}

export interface VoidTraderData {
  characterName: string
  isActive: boolean
  location: string
  relayName: string
  planetName: string
  activationMs: number | null
  expiryMs: number | null
  targetCountdownMs: number | null
  items: VoidTraderItem[]
}

export interface BaroLastManifestSnapshot {
  activationMs: number | null
  expiryMs: number | null
  location: string
  savedAtMs: number
  items: VoidTraderItem[]
}
