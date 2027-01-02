/**
 * 提醒引擎 2.0（M7.2）统一规则类型定义
 * 100% 向后兼容 M4.5 既有规则（fissure / arbitration / openWorld），
 * 并扩展扎里曼派系、区域赏金、平原赏金与周常防漏催办。
 */

import type { ValenceElementId, VendorId } from '../data/vendorWeapons'
import type { VoidTierCode } from '../i18n/zh-CN'
import type { SoundPresetId } from '../services/notifier'
import type { FissureCategory, OpenWorldId } from '../services/parsers/types'
import type { MissionTypeKey } from '../services/starChartIndex'

export type FilterAny = 'ANY'

export type AlertRuleCategory =
  | 'fissure'
  | 'arbitration'
  | 'openWorld'
  | 'areaBounty'
  | 'fornaxBounty'
  | 'plainBounty'
  | 'vendorWeapon'
  | 'incursion'
  | 'sortie'
  | 'weeklyTodo'

export type AlertEventSource = AlertRuleCategory | 'baro' | 'circuitWatch'

export type BaroArrivalLeadMinutes = 0 | 30 | 60
export type BaroDepartureLeadHours = 1 | 3 | 6

export interface BaroAlertConfig {
  enabled: boolean
  notifyOnArrival: boolean
  arrivalLeadMinutes: BaroArrivalLeadMinutes
  notifyBeforeDeparture: boolean
  departureLeadHours: BaroDepartureLeadHours
  /** 可选独立提示音；缺省表示跟随全局默认提示音 */
  soundPreset?: SoundPresetId
}

export interface CircuitAlertConfig {
  enabled: boolean
  watchedWarframes: string[]
  watchedIncarnons: string[]
  ignoreMastered: boolean
  /** 可选独立提示音；缺省表示跟随全局默认提示音 */
  soundPreset?: SoundPresetId
}

export type DuviriIslandTarget = 'kullervo' | 'arcanum' | 'bothIslands'
export type DuviriMoodTarget = 'Joy' | 'Anger' | 'Envy' | 'Sorrow' | 'Fear'

export type OpenWorldTargetKey =
  | 'cetus:夜晚'
  | 'cetus:白昼'
  | 'vallis:温暖'
  | 'vallis:寒冷'
  | 'cambion:Fass'
  | 'cambion:Vome'
  | 'duviri:喜悦'
  | 'duviri:愤怒'
  | 'duviri:嫉妒'
  | 'duviri:悲伤'
  | 'duviri:恐惧'
  | 'zariman:Grineer'
  | 'zariman:Corpus'

export type AreaBountyFilterArea = 'any' | 'zariman' | 'sanctum' | 'hex'

export type AreaBountyTier =
  | 'any'
  | 'highest'
  | 'high'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'

export type PlainBountyFilterPlain = 'any' | 'cetus' | 'solaris' | 'deimos'

export type PlainBountyTier =
  | 'any'
  | 'highest'
  | 'steel'
  | 'narmer'
  | 'vault'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'

export type BountyRotationFilter = 'any' | 'A' | 'B' | 'C'

export type WeeklyTodoTarget =
  | 'deepArchimedea'
  | 'temporalArchimedea'
  | 'circuitNormal'
  | 'circuitSteel'
  | 'archonHunt'

export type WeeklyDayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type FornaxBountyFilterHub = 'any' | 'casino' | 'docks' | 'junkyard'

export type FornaxBountyTier =
  | 'any'
  | 'highest'
  | 'high'
  | '1'
  | '2'
  | '3'
  | '4'

export type VendorWeaponFilterVendor = 'any' | VendorId

export interface AlertRuleBase {
  id: string
  enabled: boolean
  /** 用户可选自定义备注；留空（""）时自动生成中文易读摘要 */
  label: string
  category: AlertRuleCategory
  /** 可选单条规则独立提示音；缺省表示跟随全局默认提示音 */
  soundPreset?: SoundPresetId
  createdAtMs: number
}

export interface FissureAlertRuleItem extends AlertRuleBase {
  category: 'fissure'
  fissureMode: FissureCategory | FilterAny
  tierCode: VoidTierCode | FilterAny
  planetKey: string | FilterAny
  nodeKey: string | FilterAny
  missionType: MissionTypeKey | FilterAny
}

export interface ArbitrationAlertRuleItem extends AlertRuleBase {
  category: 'arbitration'
  planetKey: string | FilterAny
  nodeKey: string | FilterAny
  missionType: MissionTypeKey | FilterAny
  /** 可选阵营过滤（如 Infested / Grineer / Corpus / 奥罗金），缺省或 'ANY' 表示不限 */
  faction?: string | FilterAny
}

export interface OpenWorldAlertRuleItem extends AlertRuleBase {
  category: 'openWorld'
  worldId: OpenWorldId
  targetKey: OpenWorldTargetKey
  leadMinutes: number
  /** 仅 worldId === 'duviri' 生效：多选浮岛快捷目标（Kullervo 牢狱 / 言路书院 / 双岛齐开） */
  duviriIslands?: DuviriIslandTarget[]
  /** 仅 worldId === 'duviri' 生效：多选具体情绪（Joy / Anger / Envy / Sorrow / Fear） */
  duviriMoods?: DuviriMoodTarget[]
}

export interface AreaBountyAlertRuleItem extends AlertRuleBase {
  category: 'areaBounty'
  area: AreaBountyFilterArea
  /** 赏金档次：默认 'any'（兼容旧规则缺省值） */
  tier: AreaBountyTier
  /** 'any' 或具体任务类型中文名 */
  missionType: string
  /** 可选，支持归一化挑战模板或旧规则模糊子串匹配，留空为不限 */
  challengeKeyword: string
  /** 可选，多选排除挑战条件（命中任一项即跳过该赏金），默认 [] */
  excludedChallenges?: string[]
  /** 仅 area === 'hex' 生效：'any' 或 6 名原型战甲队友中文名 */
  hexAlly: string
  /** 仅 area === 'hex' 生效，开启后仅匹配第 7 项杀毒赏金 */
  onlyAntivirus: boolean
  /** 可选，模糊匹配赏金掉落奖励中文名，留空为不限 */
  rewardKeyword?: string
}

export interface FornaxBountyAlertRuleItem extends AlertRuleBase {
  category: 'fornaxBounty'
  hub: FornaxBountyFilterHub
  tier: FornaxBountyTier
  /** 'any' 或具体任务类型中文名 */
  missionType: string
  /** 可选挑战关键词，留空为不限 */
  challengeKeyword: string
  /** 可选，多选排除挑战条件（命中任一项即跳过） */
  excludedChallenges?: string[]
  /** 可选，模糊匹配掉落奖励中文名（如 Brysko、阿耶精华），留空为不限 */
  rewardKeyword: string
}

export interface PlainBountyAlertRuleItem extends AlertRuleBase {
  category: 'plainBounty'
  plain: PlainBountyFilterPlain
  /** 赏金档次：默认 'any'（兼容旧规则缺省值） */
  tier: PlainBountyTier
  bountyRot: BountyRotationFilter
  /** 仅 plain === 'deimos' 生效，隔离库轮次 */
  vaultRot: BountyRotationFilter
  /** 可选，按语义任务归类过滤（'any' 或具体任务名） */
  missionType?: string
  /** 可选，模糊匹配赏金中文标题或掉落奖励名称，留空为不限 */
  rewardKeyword: string
}

export interface VendorWeaponAlertRuleItem extends AlertRuleBase {
  category: 'vendorWeapon'
  vendor: VendorWeaponFilterVendor
  /** 'any' 或武器规范英文 Key */
  weaponKey: string
  /** 'any' 或 7 种元素之一 */
  element: ValenceElementId | 'any'
  /** 最低效价百分比门槛（0 表示不限，常见 50 / 55 / 58 / 60） */
  minValence: number
  /** 忽略已在图鉴标记为「已满 60%」的武器 */
  ignoreMaxed: boolean
}

export interface IncursionAlertRuleItem extends AlertRuleBase {
  category: 'incursion'
  /** 'any' 或具体任务类型中文名（如 捕获 / 歼灭 / 救援） */
  missionType: string
  /** 仅在对应节点当日尚未打卡完成时提醒 */
  onlyUnchecked: boolean
}

export interface SortieAlertRuleItem extends AlertRuleBase {
  category: 'sortie'
  /** 排除的任务类型（留空表示每日刷新即提醒；填写则要求 3 阶段均不包含这些任务） */
  excludedMissions: string[]
}

export interface WeeklyTodoAlertRuleItem extends AlertRuleBase {
  category: 'weeklyTodo'
  targets: WeeklyTodoTarget[]
  /** 北京时间周日 0 至周六 6，默认 0（周日） */
  dayOfWeek: WeeklyDayOfWeek
  /** 北京时间 HH:mm，默认 '20:00' */
  time: string
}

export type AlertRule =
  | FissureAlertRuleItem
  | ArbitrationAlertRuleItem
  | OpenWorldAlertRuleItem
  | AreaBountyAlertRuleItem
  | FornaxBountyAlertRuleItem
  | PlainBountyAlertRuleItem
  | VendorWeaponAlertRuleItem
  | IncursionAlertRuleItem
  | SortieAlertRuleItem
  | WeeklyTodoAlertRuleItem

export type FissureAlertRuleDraft = Omit<
  FissureAlertRuleItem,
  'id' | 'createdAtMs'
>
export type ArbitrationAlertRuleDraft = Omit<
  ArbitrationAlertRuleItem,
  'id' | 'createdAtMs'
>
export type OpenWorldAlertRuleDraft = Omit<
  OpenWorldAlertRuleItem,
  'id' | 'createdAtMs'
>
export type AreaBountyAlertRuleDraft = Omit<
  AreaBountyAlertRuleItem,
  'id' | 'createdAtMs'
>
export type FornaxBountyAlertRuleDraft = Omit<
  FornaxBountyAlertRuleItem,
  'id' | 'createdAtMs'
>
export type PlainBountyAlertRuleDraft = Omit<
  PlainBountyAlertRuleItem,
  'id' | 'createdAtMs'
>
export type VendorWeaponAlertRuleDraft = Omit<
  VendorWeaponAlertRuleItem,
  'id' | 'createdAtMs'
>
export type IncursionAlertRuleDraft = Omit<
  IncursionAlertRuleItem,
  'id' | 'createdAtMs'
>
export type SortieAlertRuleDraft = Omit<
  SortieAlertRuleItem,
  'id' | 'createdAtMs'
>
export type WeeklyTodoAlertRuleDraft = Omit<
  WeeklyTodoAlertRuleItem,
  'id' | 'createdAtMs'
>

export type AlertRuleDraft =
  | FissureAlertRuleDraft
  | ArbitrationAlertRuleDraft
  | OpenWorldAlertRuleDraft
  | AreaBountyAlertRuleDraft
  | FornaxBountyAlertRuleDraft
  | PlainBountyAlertRuleDraft
  | VendorWeaponAlertRuleDraft
  | IncursionAlertRuleDraft
  | SortieAlertRuleDraft
  | WeeklyTodoAlertRuleDraft

export interface AlertEditorPreset {
  category: AlertRuleCategory
  weeklyTargets?: readonly WeeklyTodoTarget[]
}

export interface QuietHoursConfig {
  dndEnabled: boolean
  quietHoursEnabled: boolean
  quietStart: string // HH:MM（北京时间）
  quietEnd: string // HH:MM（北京时间）
}

export interface MatchedAlertEvent {
  dedupId: string
  source: AlertEventSource
  title: string
  body: string
  matchedRuleIds: string[]
  matchedRuleNames: string[]
  /** 命中规则指定的独立提示音（缺省则回退全局默认提示音） */
  soundPreset?: SoundPresetId
}

export interface VendorMaxedSnapshot {
  tenet: readonly string[]
  coda: readonly string[]
}

export interface BaroWishlistSummary {
  selectedItemCount: number
  totalQuantity: number
}

export interface CircuitMasteredSnapshot {
  warframes: readonly string[]
  incarnons: readonly string[]
}

export interface WeeklyCompletionStatus {
  deepArchimedea: boolean
  temporalArchimedea: boolean
  circuitNormal: boolean
  circuitSteel: boolean
  archonHunt: boolean
}
