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

export interface RawRewardCountedItem {
  ItemType?: string
  ItemCount?: number
}

export interface RawMissionReward {
  credits?: number
  items?: string[]
  countedItems?: RawRewardCountedItem[]
  xp?: number
}

export interface RawAlertMissionInfo {
  descText?: string
  location?: string
  missionType?: string
  faction?: string
  difficulty?: number
  missionReward?: RawMissionReward
  minEnemyLevel?: number
  maxEnemyLevel?: number
  maxWaveNum?: number
  nightmare?: boolean
  archwingRequired?: boolean
}

export interface RawAlert {
  _id?: RawMongoId
  Activation?: unknown
  Expiry?: unknown
  MissionInfo?: RawAlertMissionInfo
  Tag?: string
  ForceUnlock?: boolean
}

export interface RawInvasionMissionInfo {
  seed?: number
  faction?: string
}

export interface RawInvasion {
  _id?: RawMongoId
  Faction?: string
  DefenderFaction?: string
  Node?: string
  Count?: number
  Goal?: number
  LocTag?: string
  Completed?: boolean
  ChainID?: RawMongoId
  AttackerReward?: RawMissionReward | unknown[]
  AttackerMissionInfo?: RawInvasionMissionInfo
  DefenderReward?: RawMissionReward | unknown[]
  DefenderMissionInfo?: RawInvasionMissionInfo
  Activation?: unknown
}

export interface RawNightwaveChallenge {
  _id?: RawMongoId
  Daily?: boolean
  Activation?: unknown
  Expiry?: unknown
  Challenge?: string
}

export interface RawSeasonInfo {
  Activation?: unknown
  Expiry?: unknown
  AffiliationTag?: string
  Season?: number
  Phase?: number
  Params?: string
  ActiveChallenges?: RawNightwaveChallenge[]
}

export interface RawCalendarEvent {
  type?: string
  challenge?: string
  reward?: string
  upgrade?: string
  dialogueName?: string
  dialogueConvo?: string
}

export interface RawCalendarDay {
  day?: number
  events?: RawCalendarEvent[]
}

export interface RawCalendarSeason {
  Activation?: unknown
  Expiry?: unknown
  Season?: string
  YearIteration?: number
  Version?: number
  Days?: RawCalendarDay[]
  MonthDays?: number[]
}

export interface RawClanInitiativeReward {
  PointThreshold?: number
  ItemCount?: number
  Reward?: string
}

export interface RawWeeklyVaultBonusReward {
  WeekCount?: number
  BonusRegion?: string
  Rewards?: RawClanInitiativeReward[]
}

export interface RawWorldState {
  Time?: number
  BuildLabel?: string
  Alerts?: RawAlert[]
  Invasions?: RawInvasion[]
  ProjectPct?: number[]
  SyndicateMissions?: RawSyndicateMission[]
  SeasonInfo?: RawSeasonInfo
  KnownCalendarSeasons?: RawCalendarSeason[]
  WeeklyVaultBonusRewards?: RawWeeklyVaultBonusReward[]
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

// ==================== 7. 警报（Alerts） ====================

export interface RewardEntry {
  itemType: string
  name: string
  count: number
  isHighValue?: boolean
}

export interface AlertItem {
  id: string
  description: string
  missionType: string
  faction: string
  nodeCode: string
  nodeName: string
  planetName: string
  minEnemyLevel: number | null
  maxEnemyLevel: number | null
  credits: number
  rewards: RewardEntry[]
  activationMs: number | null
  expiryMs: number
  isArchwing: boolean
  isNightmare: boolean
}

export interface AlertsData {
  items: AlertItem[]
}

// ==================== 8. 入侵（Invasions） ====================

export interface InvasionSideInfo {
  faction: string
  rawFaction: string
  rewards: RewardEntry[]
  credits: number
}

export interface InvasionItem {
  id: string
  nodeCode: string
  nodeName: string
  planetName: string
  description: string
  isInfestation: boolean
  attacker: InvasionSideInfo
  defender: InvasionSideInfo
  /** 双阵营拉锯时为进攻方占比（0~100）；Infested 爆发时为 Tenno/防守方清除进度（0~100） */
  progressPercent: number
  count: number
  goal: number
  activationMs: number | null
  hasHighValueReward: boolean
}

export interface InvasionsData {
  items: InvasionItem[]
  /** 巨人战舰建造进度（0~100） */
  fomorianPct: number | null
  /** 利刃豺狼建造进度（0~100） */
  razorbackPct: number | null
  /** 当前数据源是否缺失 Invasions（纯静态 Web 降级态） */
  isUnsupportedSource: boolean
}

// ==================== 9. 集团任务（Syndicate Missions） ====================

export type BaseSyndicateTag =
  | 'SteelMeridianSyndicate'
  | 'ArbitersSyndicate'
  | 'CephalonSudaSyndicate'
  | 'PerrinSyndicate'
  | 'RedVeilSyndicate'
  | 'NewLokaSyndicate'

export interface SyndicateMissionNodeItem {
  nodeCode: string
  nodeName: string
  planetName: string
  missionType: string
  faction: string
}

export interface SyndicateGroupItem {
  tag: BaseSyndicateTag
  name: string
  shortName: string
  activationMs: number | null
  expiryMs: number | null
  missions: SyndicateMissionNodeItem[]
}

export interface SyndicatesData {
  groups: SyndicateGroupItem[]
  expiryMs: number | null
  /** 当前数据源是否缺失基础六集团任务（纯静态 Web 降级态） */
  isUnsupportedSource: boolean
}

// ==================== 10. 午夜电波任务（Nightwave） ====================

export type NightwaveChallengeTier = 'elite' | 'weekly' | 'daily'

export interface NightwaveChallengeItem {
  id: string
  challengePath: string
  tier: NightwaveChallengeTier
  standing: number
  title: string
  description: string
  activationMs: number | null
  expiryMs: number | null
  isDaily: boolean
}

export interface NightwaveRewardTierItem {
  rank: number
  uniqueName: string
  name: string
  description: string
  count: number
}

export interface NightwaveData {
  season: number | null
  phase: number | null
  seasonLabel: string
  expiryMs: number | null
  weeklyResetMs: number | null
  challenges: NightwaveChallengeItem[]
  /** 本期午夜电波 1–30 级奖励列表（来自 ExportNightwave.json） */
  rewards: NightwaveRewardTierItem[]
  /** 31+ 级声望奖励名称与数量（如有） */
  prestigeRewardName: string | null
  prestigeRewardCount: number | null
  /** 当前数据源是否缺失 SeasonInfo（纯静态 Web 降级态） */
  isUnsupportedSource: boolean
}

// ==================== 11. 钢铁之路商店（Steel Path Honors） ====================

export interface SteelPathShopItem {
  index: number
  name: string
  cost: number
}

export interface SteelPathShopData {
  current: SteelPathShopItem
  next: SteelPathShopItem
  schedule: SteelPathShopItem[]
  currentIndex: number
  weekStartMs: number
  nextResetMs: number
}

// ==================== 12. 1999 日历（Calendar 1999） ====================

export type Calendar1999SeasonCode =
  | 'CST_SPRING'
  | 'CST_SUMMER'
  | 'CST_AUTUMN'
  | 'CST_WINTER'

export type Calendar1999EventKind =
  | 'challenge'
  | 'reward'
  | 'upgrade'
  | 'birthday'

export interface Calendar1999ChallengeInfo {
  id: string
  challengePath: string
  title: string
  description: string
}

export interface Calendar1999RewardOption {
  itemType: string
  name: string
  count: number
  isHighValue?: boolean
}

export interface Calendar1999UpgradeOption {
  upgradePath: string
  name: string
  description: string
  owner?: string
}

export interface Calendar1999BirthdayInfo {
  name: string
  englishName: string
  warframe: string
  group: '六人组' | '圆桌会'
}

export interface Calendar1999DayEntry {
  day: number
  dateLabel: string
  kind: Calendar1999EventKind
  challenge?: Calendar1999ChallengeInfo
  rewards?: Calendar1999RewardOption[]
  upgrades?: Calendar1999UpgradeOption[]
  birthday?: Calendar1999BirthdayInfo
}

export interface Calendar1999Data {
  seasonCode: Calendar1999SeasonCode | null
  seasonLabel: string
  nextSeasonLabel: string
  yearIteration: number | null
  cycleKey: string
  activationMs: number | null
  expiryMs: number | null
  days: Calendar1999DayEntry[]
  /** 当前数据源是否缺失 KnownCalendarSeasons（纯静态 Web 降级态） */
  isUnsupportedSource: boolean
}

// ==================== 13. 氏族每周倡议（Clan Weekly Initiative） ====================

export interface ClanInitiativeTierReward {
  threshold: number
  itemType: string
  name: string
  count: number
  isHighValue?: boolean
}

export interface ClanInitiativeWeekEntry {
  weekCount: number
  bonusRegionRaw: string
  bonusRegionName: string
  rewards: ClanInitiativeTierReward[]
}

export interface ClanInitiativeData {
  currentWeek: ClanInitiativeWeekEntry | null
  nextWeek: ClanInitiativeWeekEntry | null
  weeklyResetMs: number
  /** 当前数据源是否缺失 WeeklyVaultBonusRewards（纯静态 Web 降级态） */
  isUnsupportedSource: boolean
}
