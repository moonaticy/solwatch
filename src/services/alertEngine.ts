/**
 * 动态规则列表条件过滤提醒引擎、稳定事件去重 ID 生成与北京时间（Asia/Shanghai）免打扰判定（M4.5）
 *
 * 设计约束：
 * 1. 纯函数无副作用，与 React 组件和浏览器底层 Notification / Web Audio 完全解耦。
 * 2. 底层匹配强制优先使用官方稳定的内部 Key（planetKey / nodeKey / VoidTierCode / MissionTypeKey），
 *    彻底消除中文字面微小译名差异导致的漏报；界面与通知统一展示官方简体中文。
 * 3. 多规则命中同事件合并防刷屏：若同一场裂缝、仲裁或开放世界周期切换同时命中多条启用规则，
 *    严格按同一事件 dedupId 仅生成 1 条弹窗提醒并标注全部命中的规则名称。
 * 4. 免打扰时间段强制按北京时间（UTC+8，Asia/Shanghai）计算，准确处理跨午夜时段；历史去重记录满 24h 自动清理。
 */

import { resolvePlainBountyMissionTag } from '../constants/missionTypeOrder'
import {
  anchorCircuitTrack,
  getCircuitItemDisplayName,
  resolveCanonicalCircuitKey,
} from '../data/circuitRotations'
import {
  VALENCE_ELEMENTS,
  resolveCanonicalVendorWeaponKey,
  resolveVendorWeaponZhName,
  type ValenceElementId,
} from '../data/vendorWeapons'
import {
  DUVIRI_MOOD_CYCLE,
  DUVIRI_MOOD_DURATION_MS,
  getDuviriMoodByLabel,
  getNextDuviriMood,
  type DuviriMoodInfo,
} from '../data/worldCycleEcology'
import { VOID_TIER_MAP } from '../i18n/zh-CN'
import type { SoundPresetId } from './notifier'
import type { VendorRotationSnapshot } from './api/vendorRotationApi'
import type {
  AlertEditorPreset,
  AlertEventSource,
  AlertRule,
  AlertRuleBase,
  AlertRuleCategory,
  AlertRuleDraft,
  ArbitrationAlertRuleDraft,
  ArbitrationAlertRuleItem,
  AreaBountyAlertRuleDraft,
  AreaBountyAlertRuleItem,
  AreaBountyFilterArea,
  AreaBountyTier,
  BaroAlertConfig,
  BaroArrivalLeadMinutes,
  BaroDepartureLeadHours,
  BaroWishlistSummary,
  BountyRotationFilter,
  CircuitAlertConfig,
  CircuitMasteredSnapshot,
  DuviriIslandTarget,
  DuviriMoodTarget,
  FilterAny,
  FissureAlertRuleDraft,
  FissureAlertRuleItem,
  FornaxBountyAlertRuleDraft,
  FornaxBountyAlertRuleItem,
  FornaxBountyFilterHub,
  FornaxBountyTier,
  IncursionAlertRuleDraft,
  IncursionAlertRuleItem,
  MatchedAlertEvent,
  OpenWorldAlertRuleDraft,
  OpenWorldAlertRuleItem,
  OpenWorldTargetKey,
  PlainBountyAlertRuleDraft,
  PlainBountyAlertRuleItem,
  PlainBountyFilterPlain,
  PlainBountyTier,
  QuietHoursConfig,
  SortieAlertRuleDraft,
  SortieAlertRuleItem,
  VendorMaxedSnapshot,
  VendorWeaponAlertRuleDraft,
  VendorWeaponAlertRuleItem,
  VendorWeaponFilterVendor,
  WeeklyCompletionStatus,
  WeeklyDayOfWeek,
  WeeklyTodoAlertRuleDraft,
  WeeklyTodoAlertRuleItem,
  WeeklyTodoTarget,
} from '../types/alerts'
import type {
  AreaBountiesData,
  AreaBountyHubData,
  AreaBountyItem,
  CircuitData,
  FornaxBountiesData,
  FornaxBountyHubData,
  FornaxBountyItem,
  OpenWorldBountiesData,
  OpenWorldBountyHubData,
} from '../types/endgame'
import {
  formatBeijingHourMinute,
  formatBeijingShortDateTime,
  formatCountdown,
  getBeijingDailyCycleStartMs,
  isValidTimestampMs,
} from '../utils/time'
import {
  MS_PER_WEEK,
  getWeeklyCycleKey,
  getWeeklyCycleStartMs,
} from '../utils/weeklyReset'
import type {
  ArbitrationData,
  ArbitrationEntry,
  FissureCategory,
  FissureItem,
  FissuresData,
  IncursionsData,
  OpenWorldCycleItem,
  OpenWorldId,
  SortieData,
  VoidTraderData,
} from './parsers/types'
import { normalizeChallengeTemplate } from './bountyChallengeOptions'
import {
  EMPTY_STAR_CHART_INDEX,
  formatLocationFallbackLabel,
  getCanonicalPlanetLabel,
  getMissionTypeLabel,
  resolveEventPlanetKey,
  resolveMissionTypeKey,
  type StarChartIndex,
} from './starChartIndex'

export type {
  AlertEditorPreset,
  AlertEventSource,
  AlertRule,
  AlertRuleBase,
  AlertRuleCategory,
  AlertRuleDraft,
  ArbitrationAlertRuleDraft,
  ArbitrationAlertRuleItem,
  AreaBountyAlertRuleDraft,
  AreaBountyAlertRuleItem,
  AreaBountyFilterArea,
  AreaBountyTier,
  BaroAlertConfig,
  BaroArrivalLeadMinutes,
  BaroDepartureLeadHours,
  BaroWishlistSummary,
  BountyRotationFilter,
  CircuitAlertConfig,
  CircuitMasteredSnapshot,
  DuviriIslandTarget,
  DuviriMoodTarget,
  FilterAny,
  FissureAlertRuleDraft,
  FissureAlertRuleItem,
  FornaxBountyAlertRuleDraft,
  FornaxBountyAlertRuleItem,
  FornaxBountyFilterHub,
  FornaxBountyTier,
  IncursionAlertRuleDraft,
  IncursionAlertRuleItem,
  MatchedAlertEvent,
  OpenWorldAlertRuleDraft,
  OpenWorldAlertRuleItem,
  OpenWorldTargetKey,
  PlainBountyAlertRuleDraft,
  PlainBountyAlertRuleItem,
  PlainBountyFilterPlain,
  PlainBountyTier,
  QuietHoursConfig,
  SortieAlertRuleDraft,
  SortieAlertRuleItem,
  VendorMaxedSnapshot,
  VendorWeaponAlertRuleDraft,
  VendorWeaponAlertRuleItem,
  VendorWeaponFilterVendor,
  WeeklyCompletionStatus,
  WeeklyDayOfWeek,
  WeeklyTodoAlertRuleDraft,
  WeeklyTodoAlertRuleItem,
  WeeklyTodoTarget,
}

export const DEDUP_RETENTION_MS = 24 * 60 * 60 * 1000 // 24 小时
export const BARO_DEDUP_RETENTION_MS = 4 * 24 * 60 * 60 * 1000 // 4 天（完整覆盖虚空商人 48h 驻留周期）
export const WEEKLY_DEDUP_RETENTION_MS = 8 * 24 * 60 * 60 * 1000 // 8 天（完整覆盖一周防重复）

// ==================== 双衍王境 5 情绪与双浮岛真源映射（复用 worldCycleEcology） ====================

export const DUVIRI_ISLAND_OPTIONS: ReadonlyArray<{
  key: DuviriIslandTarget
  label: string
}> = [
  { key: 'kullervo', label: 'Kullervo 牢狱' },
  { key: 'arcanum', label: '言路书院' },
  { key: 'bothIslands', label: '双岛齐开' },
]

export const DUVIRI_ISLAND_LABEL_MAP: Record<DuviriIslandTarget, string> = {
  kullervo: 'Kullervo 牢狱',
  arcanum: '言路书院',
  bothIslands: '双岛齐开',
}

export const DUVIRI_MOOD_OPTIONS: ReadonlyArray<{
  key: DuviriMoodTarget
  label: string
}> = DUVIRI_MOOD_CYCLE.map((mood) => ({
  key: mood.englishLabel as DuviriMoodTarget,
  label: mood.label,
}))

export const DUVIRI_MOOD_LABEL_MAP: Record<DuviriMoodTarget, string> =
  Object.fromEntries(
    DUVIRI_MOOD_CYCLE.map((mood) => [
      mood.englishLabel as DuviriMoodTarget,
      mood.label,
    ]),
  ) as Record<DuviriMoodTarget, string>

export const ALL_DUVIRI_ISLAND_TARGETS: readonly DuviriIslandTarget[] = [
  'kullervo',
  'arcanum',
  'bothIslands',
]

export const ALL_DUVIRI_MOOD_TARGETS: readonly DuviriMoodTarget[] =
  DUVIRI_MOOD_CYCLE.map((m) => m.englishLabel as DuviriMoodTarget)

const DUVIRI_TARGET_KEY_TO_MOOD: Partial<
  Record<OpenWorldTargetKey, DuviriMoodTarget>
> = {
  'duviri:喜悦': 'Joy',
  'duviri:愤怒': 'Anger',
  'duviri:嫉妒': 'Envy',
  'duviri:悲伤': 'Sorrow',
  'duviri:恐惧': 'Fear',
}

const DUVIRI_MOOD_TO_TARGET_KEY: Record<DuviriMoodTarget, OpenWorldTargetKey> =
  {
    Joy: 'duviri:喜悦',
    Anger: 'duviri:愤怒',
    Envy: 'duviri:嫉妒',
    Sorrow: 'duviri:悲伤',
    Fear: 'duviri:恐惧',
  }

export function duviriTargetKeyToMood(
  targetKey: OpenWorldTargetKey,
): DuviriMoodTarget | null {
  return DUVIRI_TARGET_KEY_TO_MOOD[targetKey] ?? null
}

export function duviriMoodToTargetKey(
  mood: DuviriMoodTarget,
): OpenWorldTargetKey {
  return DUVIRI_MOOD_TO_TARGET_KEY[mood]
}

/**
 * 将双衍浮岛快捷项与具体情绪勾选展开合并为去重后的目标情绪集合（复用 DUVIRI_MOOD_CYCLE 真源）
 */
export function expandDuviriTargetMoods(
  islands?: readonly DuviriIslandTarget[],
  moods?: readonly DuviriMoodTarget[],
  fallbackTargetKey?: OpenWorldTargetKey,
): DuviriMoodTarget[] {
  const matchedSet = new Set<DuviriMoodTarget>()

  if (islands && islands.length > 0) {
    for (const island of islands) {
      for (const mood of DUVIRI_MOOD_CYCLE) {
        const moodKey = mood.englishLabel as DuviriMoodTarget
        if (island === 'kullervo' && mood.hasKullervoHold) {
          matchedSet.add(moodKey)
        } else if (island === 'arcanum' && mood.hasArcharbor) {
          matchedSet.add(moodKey)
        } else if (
          island === 'bothIslands' &&
          mood.hasKullervoHold &&
          mood.hasArcharbor
        ) {
          matchedSet.add(moodKey)
        }
      }
    }
  }

  if (moods && moods.length > 0) {
    for (const m of moods) {
      if ((ALL_DUVIRI_MOOD_TARGETS as readonly string[]).includes(m)) {
        matchedSet.add(m)
      }
    }
  }

  if (matchedSet.size === 0 && fallbackTargetKey) {
    const fallbackMood = duviriTargetKeyToMood(fallbackTargetKey)
    if (fallbackMood) {
      matchedSet.add(fallbackMood)
    }
  }

  return DUVIRI_MOOD_CYCLE.map(
    (m) => m.englishLabel as DuviriMoodTarget,
  ).filter((key) => matchedSet.has(key))
}

export function formatDuviriOpenIslandsLabel(mood: DuviriMoodInfo): string {
  if (mood.hasKullervoHold && mood.hasArcharbor) {
    return 'Kullervo 牢狱 + 言路书院双开'
  }
  if (mood.hasKullervoHold) {
    return 'Kullervo 牢狱开放'
  }
  if (mood.hasArcharbor) {
    return '言路书院开放'
  }
  return ''
}

export function hasValidDuviriRuleCriteria(
  rule: Pick<OpenWorldAlertRuleItem, 'worldId' | 'duviriIslands' | 'duviriMoods'>,
): boolean {
  if (rule.worldId !== 'duviri') return true
  const hasIslands = (rule.duviriIslands?.length ?? 0) > 0
  const hasMoods = (rule.duviriMoods?.length ?? 0) > 0
  return hasIslands || hasMoods
}

export interface OpenWorldTargetOption {
  key: OpenWorldTargetKey
  worldId: OpenWorldId
  targetState: string
  label: string
  shortSummary: string
}

export interface OpenWorldTargetGroup {
  worldId: OpenWorldId
  worldName: string
  options: readonly OpenWorldTargetOption[]
}

export const OPEN_WORLD_TARGET_GROUPS: readonly OpenWorldTargetGroup[] = [
  {
    worldId: 'cetus',
    worldName: '夜灵平野',
    options: [
      {
        key: 'cetus:夜晚',
        worldId: 'cetus',
        targetState: '夜晚',
        label: '入夜（转夜晚）',
        shortSummary: '入夜',
      },
      {
        key: 'cetus:白昼',
        worldId: 'cetus',
        targetState: '白昼',
        label: '天亮（转白昼）',
        shortSummary: '天亮',
      },
    ],
  },
  {
    worldId: 'vallis',
    worldName: '奥布山谷',
    options: [
      {
        key: 'vallis:温暖',
        worldId: 'vallis',
        targetState: '温暖',
        label: '转暖（温暖）',
        shortSummary: '转暖',
      },
      {
        key: 'vallis:寒冷',
        worldId: 'vallis',
        targetState: '寒冷',
        label: '转冷（寒冷）',
        shortSummary: '转冷',
      },
    ],
  },
  {
    worldId: 'cambion',
    worldName: '魔胎之境',
    options: [
      {
        key: 'cambion:Fass',
        worldId: 'cambion',
        targetState: 'Fass',
        label: '转 Fass',
        shortSummary: '转 Fass',
      },
      {
        key: 'cambion:Vome',
        worldId: 'cambion',
        targetState: 'Vome',
        label: '转 Vome',
        shortSummary: '转 Vome',
      },
    ],
  },
  {
    worldId: 'duviri',
    worldName: '双衍王境',
    options: [
      {
        key: 'duviri:喜悦',
        worldId: 'duviri',
        targetState: '喜悦',
        label: '进入喜悦',
        shortSummary: '进入喜悦',
      },
      {
        key: 'duviri:愤怒',
        worldId: 'duviri',
        targetState: '愤怒',
        label: '进入愤怒',
        shortSummary: '进入愤怒',
      },
      {
        key: 'duviri:嫉妒',
        worldId: 'duviri',
        targetState: '嫉妒',
        label: '进入嫉妒',
        shortSummary: '进入嫉妒',
      },
      {
        key: 'duviri:悲伤',
        worldId: 'duviri',
        targetState: '悲伤',
        label: '进入悲伤',
        shortSummary: '进入悲伤',
      },
      {
        key: 'duviri:恐惧',
        worldId: 'duviri',
        targetState: '恐惧',
        label: '进入恐惧',
        shortSummary: '进入恐惧',
      },
    ],
  },
  {
    worldId: 'zariman',
    worldName: '扎里曼',
    options: [
      {
        key: 'zariman:Grineer',
        worldId: 'zariman',
        targetState: 'Grineer',
        label: 'Grineer 占领',
        shortSummary: 'Grineer',
      },
      {
        key: 'zariman:Corpus',
        worldId: 'zariman',
        targetState: 'Corpus',
        label: 'Corpus 占领',
        shortSummary: 'Corpus',
      },
    ],
  },
]

export const ALL_OPEN_WORLD_TARGET_KEYS: readonly OpenWorldTargetKey[] =
  OPEN_WORLD_TARGET_GROUPS.flatMap((g) => g.options.map((o) => o.key))

export const AREA_BOUNTY_AREA_LABELS: Record<AreaBountyFilterArea, string> = {
  any: '不限',
  zariman: '扎里曼',
  sanctum: '解剖圣所',
  hex: '1999',
}

export const AREA_BOUNTY_TIER_LABELS: Record<AreaBountyTier, string> = {
  any: '不限',
  highest: '最高阶',
  high: '最高阶和次高阶',
  '1': '1 阶',
  '2': '2 阶',
  '3': '3 阶',
  '4': '4 阶',
  '5': '5 阶',
  '6': '6 阶',
}

export const PLAIN_BOUNTY_PLAIN_LABELS: Record<PlainBountyFilterPlain, string> =
  {
    any: '不限',
    cetus: '夜灵平野',
    solaris: '奥布山谷',
    deimos: '魔胎之境',
  }

export const PLAIN_BOUNTY_TIER_LABELS: Record<PlainBountyTier, string> = {
  any: '不限',
  highest: '5 阶普通',
  steel: '钢铁',
  narmer: '合一众',
  vault: '隔离库',
  '1': '1 阶',
  '2': '2 阶',
  '3': '3 阶',
  '4': '4 阶',
  '5': '5 阶',
}

export const FORNAX_BOUNTY_HUB_LABELS: Record<FornaxBountyFilterHub, string> = {
  any: '不限',
  casino: '终绽休息室',
  docks: '万生巢 90-BF',
  junkyard: '长者锈园',
}

export const FORNAX_BOUNTY_TIER_LABELS: Record<FornaxBountyTier, string> = {
  any: '不限',
  highest: '最高阶',
  high: '最高阶和次高阶',
  '1': '1 阶',
  '2': '2 阶',
  '3': '3 阶',
  '4': '4 阶',
}

export const VENDOR_WEAPON_VENDOR_LABELS: Record<
  VendorWeaponFilterVendor,
  string
> = {
  any: '不限',
  tenet: '信条（艾尔戈）',
  coda: '终幕（埃莉诺）',
}

export const VENDOR_WEAPON_VALENCE_OPTIONS: readonly number[] = [
  0, 50, 55, 58, 60,
]

export const SORTIE_EXCLUDABLE_MISSIONS: readonly string[] = [
  '间谍',
  '防御',
  '拦截',
  '叛逃',
  '劫持',
  '救援',
  '生存',
  '挖掘',
  '刺杀',
  '破坏',
  '移动防御',
]

const VALENCE_ELEMENT_LABEL_MAP: Record<ValenceElementId, string> =
  Object.fromEntries(
    VALENCE_ELEMENTS.map((e) => [e.id, e.labelZh]),
  ) as Record<ValenceElementId, string>

export const HEX_ALLY_NAMES: readonly string[] = [
  '亚瑟',
  '碧',
  '埃莉诺',
  '莱蒂',
  '昆西',
  '阿米尔',
]

export const WEEKLY_TODO_TARGET_OPTIONS: ReadonlyArray<{
  key: WeeklyTodoTarget
  label: string
  shortLabel: string
}> = [
  { key: 'deepArchimedea', label: '深层科研', shortLabel: '深层科研' },
  { key: 'temporalArchimedea', label: '时光科研', shortLabel: '时光科研' },
  {
    key: 'circuitNormal',
    label: '无尽回廊（普通）',
    shortLabel: '回廊普通',
  },
  {
    key: 'circuitSteel',
    label: '无尽回廊（钢铁）',
    shortLabel: '回廊钢铁',
  },
  {
    key: 'archonHunt',
    label: '执刑官猎杀',
    shortLabel: '执刑官',
  },
]

export const WEEKLY_TODO_TARGET_LABEL_MAP: Record<WeeklyTodoTarget, string> = {
  deepArchimedea: '深层科研',
  temporalArchimedea: '时光科研',
  circuitNormal: '无尽回廊（普通）',
  circuitSteel: '无尽回廊（钢铁）',
  archonHunt: '执刑官猎杀',
}

export const WEEKLY_DAY_OF_WEEK_OPTIONS: ReadonlyArray<{
  value: WeeklyDayOfWeek
  label: string
}> = [
  { value: 0, label: '周日' },
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
]

export const WEEKLY_DAY_LABEL_MAP: Record<WeeklyDayOfWeek, string> = {
  0: '周日',
  1: '周一',
  2: '周二',
  3: '周三',
  4: '周四',
  5: '周五',
  6: '周六',
}

export interface AlertQuickTemplate {
  id: string
  title: string
  subtitle: string
  drafts: readonly AlertRuleDraft[]
}

export const ALERT_QUICK_TEMPLATES: readonly AlertQuickTemplate[] = [
  {
    id: 'tpl-hot-disruption-mars-sedna',
    title: '热门中断（火星、塞德娜）',
    subtitle: '一键添加火星与塞德娜 2 条中断虚空裂缝提醒',
    drafts: [
      {
        category: 'fissure',
        enabled: true,
        label: '',
        fissureMode: 'ANY',
        tierCode: 'ANY',
        planetKey: 'Mars',
        nodeKey: 'ANY',
        missionType: 'MT_ARTIFACT',
      },
      {
        category: 'fissure',
        enabled: true,
        label: '',
        fissureMode: 'ANY',
        tierCode: 'ANY',
        planetKey: 'Sedna',
        nodeKey: 'ANY',
        missionType: 'MT_ARTIFACT',
      },
    ],
  },
  {
    id: 'tpl-cetus-night-5m',
    title: '夜灵平野夜晚前5分钟',
    subtitle: '世界状态 · 入夜前 5 分钟提醒',
    drafts: [
      {
        category: 'openWorld',
        enabled: true,
        label: '',
        worldId: 'cetus',
        targetKey: 'cetus:夜晚',
        leadMinutes: 5,
      },
    ],
  },
  {
    id: 'tpl-duviri-both-islands',
    title: '双衍双岛齐开（悲伤）',
    subtitle: '世界状态 · 双衍王境 Kullervo 牢狱 + 言路书院双开前 5 分钟提醒',
    drafts: [
      {
        category: 'openWorld',
        enabled: true,
        label: '',
        worldId: 'duviri',
        targetKey: 'duviri:悲伤',
        duviriIslands: ['bothIslands'],
        duviriMoods: [],
        leadMinutes: 5,
      },
    ],
  },
  {
    id: 'tpl-high-exterminate-bounty',
    title: '高阶歼灭赏金',
    subtitle: '区域赏金 · 全部区域 · 最高阶和次高阶 · 歼灭',
    drafts: [
      {
        category: 'areaBounty',
        enabled: true,
        label: '高阶歼灭赏金',
        area: 'any',
        tier: 'high',
        missionType: '歼灭',
        challengeKeyword: '',
        excludedChallenges: [],
        hexAlly: 'any',
        onlyAntivirus: false,
      },
    ],
  },
  {
    id: 'tpl-vendor-high-valence',
    title: '未毕业高效价武器（≥55%）',
    subtitle: '武器轮换 · 信条与终幕商店出现未满 60% 且效价 ≥55% 武器时提醒',
    drafts: [
      {
        category: 'vendorWeapon',
        enabled: true,
        label: '未毕业高效价武器',
        vendor: 'any',
        weaponKey: 'any',
        element: 'any',
        minValence: 55,
        ignoreMaxed: true,
      },
    ],
  },
  {
    id: 'tpl-fornax-brysko',
    title: '熔城赏金 · Brysko 蓝图',
    subtitle: '熔城赏金 · 任意枢纽出现 Brysko 部件蓝图时提醒',
    drafts: [
      {
        category: 'fornaxBounty',
        enabled: true,
        label: '熔城 Brysko 蓝图',
        hub: 'any',
        tier: 'any',
        missionType: 'any',
        challengeKeyword: '',
        excludedChallenges: [],
        rewardKeyword: 'Brysko',
      },
    ],
  },
]

export interface AlertEvaluationInput {
  nowMs: number
  openWorlds: readonly OpenWorldCycleItem[]
  fissures: FissuresData
  arbitration: ArbitrationData
  isFissuresReady: boolean
  isArbitrationReady: boolean
  voidTrader?: VoidTraderData | null
  isVoidTraderReady?: boolean
  baroAlert?: BaroAlertConfig
  baroWishlistSummary?: BaroWishlistSummary
  circuit?: CircuitData
  circuitAlert?: CircuitAlertConfig
  circuitMastered?: CircuitMasteredSnapshot
  areaBounties?: AreaBountiesData
  fornaxBounties?: FornaxBountiesData
  openWorldBounties?: OpenWorldBountiesData
  vendorRotations?: {
    tenet: VendorRotationSnapshot | null
    coda: VendorRotationSnapshot | null
  }
  vendorMaxed?: VendorMaxedSnapshot
  incursions?: IncursionsData
  isIncursionsReady?: boolean
  incursionCheckedIds?: readonly string[]
  sortie?: SortieData | null
  isSortieReady?: boolean
  isEndgameReady?: boolean
  weeklyCompletion?: WeeklyCompletionStatus
  rules: readonly AlertRule[]
  starChart?: StarChartIndex
  quietConfig: QuietHoursConfig
  notifiedEvents: Record<string, number>
  /** 模块级同步内存去重锁（防 React StrictMode 双次挂载瞬时重入） */
  runtimeDedupLock?: ReadonlySet<string>
}

// ==================== 规则中文摘要与条件胶囊标签生成 ====================

const FISSURE_CATEGORY_ALERT_LABEL: Record<FissureCategory, string> = {
  normal: '普通裂缝',
  'steel-path': '钢铁裂缝',
  'void-storm': '虚空风暴',
}

const FISSURE_CATEGORY_TAG_LABEL: Record<FissureCategory, string> = {
  normal: '普通',
  'steel-path': '钢铁',
  'void-storm': '虚空风暴',
}

function resolveLocationParts(
  planetKey: string | FilterAny,
  nodeKey: string | FilterAny,
  starChart: StarChartIndex,
): { planetLabel: string | null; nodeLabel: string | null } {
  if (nodeKey !== 'ANY') {
    const nodeHit = starChart.nodeByKey.get(nodeKey)
    if (nodeHit) {
      return {
        planetLabel: nodeHit.planetName,
        nodeLabel: nodeHit.nodeName,
      }
    }
    const fallbackPlanet =
      planetKey !== 'ANY'
        ? starChart.planetByKey.get(planetKey)?.planetName ??
          getCanonicalPlanetLabel(planetKey)
        : null
    return {
      planetLabel: fallbackPlanet,
      nodeLabel: formatLocationFallbackLabel(nodeKey),
    }
  }

  if (planetKey !== 'ANY') {
    const planetLabel =
      starChart.planetByKey.get(planetKey)?.planetName ??
      getCanonicalPlanetLabel(planetKey)
    return {
      planetLabel,
      nodeLabel: null,
    }
  }

  return { planetLabel: null, nodeLabel: null }
}

function findOpenWorldTargetMeta(targetKey: OpenWorldTargetKey): {
  worldName: string
  option: OpenWorldTargetOption
} | null {
  for (const group of OPEN_WORLD_TARGET_GROUPS) {
    const hit = group.options.find((o) => o.key === targetKey)
    if (hit) {
      return { worldName: group.worldName, option: hit }
    }
  }
  return null
}

/**
 * 当用户未填写自定义备注（label 留空）时，自动生成直观易读的中文规则摘要
 * 例如：「钢铁裂缝 · 地球 · 歼灭」「夜灵平野 · 入夜前 10 分钟」「仲裁 · 月球 · 中断」
 */
export function buildRuleAutoSummary(
  rule: AlertRule | AlertRuleDraft,
  starChart: StarChartIndex = EMPTY_STAR_CHART_INDEX,
): string {
  if (rule.category === 'fissure') {
    const parts: string[] = []
    parts.push(
      rule.fissureMode === 'ANY'
        ? '虚空裂缝'
        : FISSURE_CATEGORY_ALERT_LABEL[rule.fissureMode],
    )

    if (rule.tierCode !== 'ANY' && rule.tierCode in VOID_TIER_MAP) {
      parts.push(VOID_TIER_MAP[rule.tierCode].name)
    }

    const { planetLabel, nodeLabel } = resolveLocationParts(
      rule.planetKey,
      rule.nodeKey,
      starChart,
    )
    if (planetLabel) parts.push(planetLabel)
    if (nodeLabel) parts.push(nodeLabel)

    if (rule.missionType !== 'ANY') {
      parts.push(getMissionTypeLabel(rule.missionType))
    }

    return parts.join(' · ')
  }

  if (rule.category === 'arbitration') {
    const parts: string[] = ['仲裁']
    const { planetLabel, nodeLabel } = resolveLocationParts(
      rule.planetKey,
      rule.nodeKey,
      starChart,
    )
    if (planetLabel) parts.push(planetLabel)
    if (nodeLabel) parts.push(nodeLabel)

    if (rule.missionType !== 'ANY') {
      parts.push(getMissionTypeLabel(rule.missionType))
    }

    if (rule.faction && rule.faction !== 'ANY') {
      parts.push(rule.faction)
    }

    if (parts.length === 1) {
      parts.push('全部整点刷新')
    }

    return parts.join(' · ')
  }

  if (rule.category === 'openWorld') {
    if (rule.worldId === 'duviri') {
      const selectedLabels: string[] = []
      for (const island of rule.duviriIslands ?? []) {
        const text = DUVIRI_ISLAND_LABEL_MAP[island]
        if (text) selectedLabels.push(text)
      }
      for (const mood of rule.duviriMoods ?? []) {
        const text = DUVIRI_MOOD_LABEL_MAP[mood]
        if (text) selectedLabels.push(text)
      }
      if (selectedLabels.length === 0) {
        const fallbackMood = duviriTargetKeyToMood(rule.targetKey)
        if (fallbackMood) {
          selectedLabels.push(DUVIRI_MOOD_LABEL_MAP[fallbackMood])
        }
      }
      const targetSummary =
        selectedLabels.length > 0 ? selectedLabels.join(' / ') : '情绪切换'
      const leadSummary =
        rule.leadMinutes <= 0
          ? '到达即提醒'
          : `提前 ${rule.leadMinutes} 分钟`
      return `双衍王境 · ${targetSummary} · ${leadSummary}`
    }

    const owMeta = findOpenWorldTargetMeta(rule.targetKey)
    if (!owMeta) {
      return `世界状态 · 提前 ${rule.leadMinutes} 分钟`
    }
    if (rule.worldId === 'zariman') {
      return `${owMeta.worldName} · ${owMeta.option.label}`
    }
    return rule.leadMinutes <= 0
      ? `${owMeta.worldName} · ${owMeta.option.shortSummary}`
      : `${owMeta.worldName} · ${owMeta.option.shortSummary}前 ${rule.leadMinutes} 分钟`
  }

  if (rule.category === 'areaBounty') {
    const parts: string[] = [
      rule.area === 'any' ? '区域赏金' : AREA_BOUNTY_AREA_LABELS[rule.area],
    ]
    if (rule.area === 'hex' && rule.onlyAntivirus) {
      parts.push('杀毒赏金')
    } else if (rule.tier && rule.tier !== 'any') {
      parts.push(AREA_BOUNTY_TIER_LABELS[rule.tier])
    }
    if (rule.missionType !== 'any') {
      parts.push(rule.missionType)
    }
    if (rule.area === 'hex' && rule.hexAlly !== 'any') {
      parts.push(rule.hexAlly)
    }
    if (rule.challengeKeyword.trim()) {
      parts.push(rule.challengeKeyword.trim())
    }
    if (rule.rewardKeyword?.trim()) {
      parts.push(rule.rewardKeyword.trim())
    }
    if (parts.length === 1) {
      parts.push('全部赏金')
    }
    return parts.join(' · ')
  }

  if (rule.category === 'fornaxBounty') {
    const parts: string[] = [
      rule.hub === 'any' ? '熔城赏金' : FORNAX_BOUNTY_HUB_LABELS[rule.hub],
    ]
    if (rule.tier && rule.tier !== 'any') {
      parts.push(FORNAX_BOUNTY_TIER_LABELS[rule.tier])
    }
    if (rule.missionType !== 'any') {
      parts.push(rule.missionType)
    }
    if (rule.challengeKeyword.trim()) {
      parts.push(rule.challengeKeyword.trim())
    }
    if (rule.rewardKeyword.trim()) {
      parts.push(rule.rewardKeyword.trim())
    }
    if (parts.length === 1) {
      parts.push('全部赏金')
    }
    return parts.join(' · ')
  }

  if (rule.category === 'plainBounty') {
    const parts: string[] = [
      rule.plain === 'any' ? '平原赏金' : PLAIN_BOUNTY_PLAIN_LABELS[rule.plain],
    ]
    if (rule.tier && rule.tier !== 'any') {
      parts.push(PLAIN_BOUNTY_TIER_LABELS[rule.tier])
    }
    if (rule.bountyRot !== 'any') {
      parts.push(`${rule.bountyRot} 轮`)
    }
    if (rule.plain === 'deimos' && rule.vaultRot !== 'any') {
      parts.push(`隔离库 ${rule.vaultRot} 轮`)
    }
    if (rule.missionType && rule.missionType !== 'any') {
      parts.push(rule.missionType)
    }
    if (rule.rewardKeyword.trim()) {
      parts.push(rule.rewardKeyword.trim())
    }
    if (parts.length === 1) {
      parts.push('全部轮次')
    }
    return parts.join(' · ')
  }

  if (rule.category === 'vendorWeapon') {
    const parts: string[] = [
      rule.vendor === 'any'
        ? '武器轮换'
        : rule.vendor === 'tenet'
          ? '信条武器'
          : '终幕武器',
    ]
    if (rule.weaponKey !== 'any') {
      const display = resolveVendorWeaponZhName(rule.weaponKey)
      parts.push(display || rule.weaponKey)
    }
    if (rule.element !== 'any') {
      parts.push(VALENCE_ELEMENT_LABEL_MAP[rule.element] ?? rule.element)
    }
    if (rule.minValence > 0) {
      parts.push(rule.minValence >= 60 ? '60% 满效价' : `≥${rule.minValence}%`)
    }
    if (rule.ignoreMaxed) {
      parts.push('未毕业')
    }
    return parts.join(' · ')
  }

  if (rule.category === 'incursion') {
    const parts: string[] = ['钢铁侵袭']
    if (rule.missionType !== 'any') {
      parts.push(rule.missionType)
    } else {
      parts.push('每日刷新')
    }
    if (rule.onlyUnchecked) {
      parts.push('未打卡')
    }
    return parts.join(' · ')
  }

  if (rule.category === 'sortie') {
    if (rule.excludedMissions.length > 0) {
      return `每日突击 · 排除 ${rule.excludedMissions.join('/')}`
    }
    return '每日突击 · 刷新提醒'
  }

  const dayLabel = WEEKLY_DAY_LABEL_MAP[rule.dayOfWeek] ?? '周日'
  const targetNames = rule.targets
    .map((t) => WEEKLY_TODO_TARGET_LABEL_MAP[t])
    .filter(Boolean)
  const targetText =
    targetNames.length > 0 ? targetNames.join(' / ') : '周常项目'
  return `${dayLabel} ${rule.time} · ${targetText}`
}

export function getRuleDisplayName(
  rule: AlertRule | AlertRuleDraft,
  starChart: StarChartIndex = EMPTY_STAR_CHART_INDEX,
): string {
  const custom = rule.label.trim()
  return custom.length > 0 ? custom : buildRuleAutoSummary(rule, starChart)
}

/**
 * 为规则卡片生成紧凑的中文条件胶囊标签
 */
export function buildRuleConditionTags(
  rule: AlertRule,
  starChart: StarChartIndex = EMPTY_STAR_CHART_INDEX,
): string[] {
  if (rule.category === 'fissure') {
    const tags: string[] = []
    tags.push(
      rule.fissureMode === 'ANY'
        ? '模式不限'
        : FISSURE_CATEGORY_TAG_LABEL[rule.fissureMode],
    )
    if (rule.tierCode !== 'ANY' && rule.tierCode in VOID_TIER_MAP) {
      tags.push(`${VOID_TIER_MAP[rule.tierCode].name}纪元`)
    }
    const { planetLabel, nodeLabel } = resolveLocationParts(
      rule.planetKey,
      rule.nodeKey,
      starChart,
    )
    if (planetLabel) tags.push(planetLabel)
    if (nodeLabel) tags.push(`节点 ${nodeLabel}`)
    if (rule.missionType !== 'ANY') {
      tags.push(getMissionTypeLabel(rule.missionType))
    }
    return tags
  }

  if (rule.category === 'arbitration') {
    const tags: string[] = []
    const { planetLabel, nodeLabel } = resolveLocationParts(
      rule.planetKey,
      rule.nodeKey,
      starChart,
    )
    if (planetLabel) tags.push(planetLabel)
    if (nodeLabel) tags.push(`节点 ${nodeLabel}`)
    if (rule.missionType !== 'ANY') {
      tags.push(getMissionTypeLabel(rule.missionType))
    }
    if (rule.faction && rule.faction !== 'ANY') {
      tags.push(rule.faction)
    }
    if (tags.length === 0) {
      tags.push('全部整点')
    }
    return tags
  }

  if (rule.category === 'openWorld') {
    if (rule.worldId === 'duviri') {
      const tags: string[] = ['双衍王境']
      for (const island of rule.duviriIslands ?? []) {
        const text = DUVIRI_ISLAND_LABEL_MAP[island]
        if (text) tags.push(text)
      }
      for (const mood of rule.duviriMoods ?? []) {
        const text = DUVIRI_MOOD_LABEL_MAP[mood]
        if (text) tags.push(text)
      }
      if (tags.length === 1) {
        const fallbackMood = duviriTargetKeyToMood(rule.targetKey)
        if (fallbackMood) tags.push(DUVIRI_MOOD_LABEL_MAP[fallbackMood])
      }
      tags.push(
        rule.leadMinutes <= 0 ? '到达即提醒' : `提前 ${rule.leadMinutes} 分钟`,
      )
      return tags
    }

    const owMeta = findOpenWorldTargetMeta(rule.targetKey)
    if (!owMeta) {
      return [
        rule.leadMinutes <= 0 ? '到达即提醒' : `提前 ${rule.leadMinutes} 分钟`,
      ]
    }
    if (rule.worldId === 'zariman') {
      return [owMeta.worldName, owMeta.option.label]
    }
    return [
      owMeta.worldName,
      owMeta.option.label,
      rule.leadMinutes <= 0 ? '到达即提醒' : `提前 ${rule.leadMinutes} 分钟`,
    ]
  }

  if (rule.category === 'areaBounty') {
    const tags: string[] = [
      rule.area === 'any' ? '全部区域' : AREA_BOUNTY_AREA_LABELS[rule.area],
    ]
    if (rule.area === 'hex' && rule.onlyAntivirus) {
      tags.push('仅杀毒赏金')
    } else if (rule.tier && rule.tier !== 'any') {
      tags.push(AREA_BOUNTY_TIER_LABELS[rule.tier])
    }
    if (rule.missionType !== 'any') tags.push(rule.missionType)
    if (rule.area === 'hex' && rule.hexAlly !== 'any') tags.push(rule.hexAlly)
    if (rule.challengeKeyword.trim()) {
      tags.push(rule.challengeKeyword.trim())
    }
    const excluded = (rule.excludedChallenges ?? [])
      .map((s) => s.trim())
      .filter(Boolean)
    if (excluded.length === 1) {
      tags.push(`排除：${excluded[0]}`)
    } else if (excluded.length > 1) {
      tags.push(`排除 ${excluded.length} 项挑战`)
    }
    if (rule.rewardKeyword?.trim()) {
      tags.push(`掉落：${rule.rewardKeyword.trim()}`)
    }
    return tags
  }

  if (rule.category === 'fornaxBounty') {
    const tags: string[] = [
      rule.hub === 'any' ? '全部枢纽' : FORNAX_BOUNTY_HUB_LABELS[rule.hub],
    ]
    if (rule.tier && rule.tier !== 'any') {
      tags.push(FORNAX_BOUNTY_TIER_LABELS[rule.tier])
    }
    if (rule.missionType !== 'any') tags.push(rule.missionType)
    if (rule.challengeKeyword.trim()) tags.push(rule.challengeKeyword.trim())
    const excluded = (rule.excludedChallenges ?? [])
      .map((s) => s.trim())
      .filter(Boolean)
    if (excluded.length === 1) {
      tags.push(`排除：${excluded[0]}`)
    } else if (excluded.length > 1) {
      tags.push(`排除 ${excluded.length} 项挑战`)
    }
    if (rule.rewardKeyword.trim()) {
      tags.push(`掉落：${rule.rewardKeyword.trim()}`)
    }
    return tags
  }

  if (rule.category === 'plainBounty') {
    const tags: string[] = [
      rule.plain === 'any' ? '全部平原' : PLAIN_BOUNTY_PLAIN_LABELS[rule.plain],
    ]
    if (rule.tier && rule.tier !== 'any') {
      tags.push(PLAIN_BOUNTY_TIER_LABELS[rule.tier])
    }
    if (rule.bountyRot !== 'any') tags.push(`赏金 ${rule.bountyRot} 轮`)
    if (rule.plain === 'deimos' && rule.vaultRot !== 'any') {
      tags.push(`隔离库 ${rule.vaultRot} 轮`)
    }
    if (rule.missionType && rule.missionType !== 'any') {
      tags.push(rule.missionType)
    }
    if (rule.rewardKeyword.trim()) {
      tags.push(rule.rewardKeyword.trim())
    }
    return tags
  }

  if (rule.category === 'vendorWeapon') {
    const tags: string[] = [VENDOR_WEAPON_VENDOR_LABELS[rule.vendor]]
    if (rule.weaponKey !== 'any') {
      const display = resolveVendorWeaponZhName(rule.weaponKey)
      tags.push(display || rule.weaponKey)
    }
    if (rule.element !== 'any') {
      tags.push(VALENCE_ELEMENT_LABEL_MAP[rule.element] ?? rule.element)
    }
    if (rule.minValence > 0) {
      tags.push(rule.minValence >= 60 ? '60% 满效价' : `≥${rule.minValence}%`)
    }
    if (rule.ignoreMaxed) tags.push('忽略已满 60%')
    return tags
  }

  if (rule.category === 'incursion') {
    const tags: string[] = [
      rule.missionType === 'any' ? '全部侵袭任务' : rule.missionType,
    ]
    if (rule.onlyUnchecked) tags.push('仅未打卡')
    return tags
  }

  if (rule.category === 'sortie') {
    if (rule.excludedMissions.length > 0) {
      return [`排除：${rule.excludedMissions.join('、')}`]
    }
    return ['每日刷新提醒']
  }

  const tags: string[] = [
    `${WEEKLY_DAY_LABEL_MAP[rule.dayOfWeek] ?? '周日'} ${rule.time}`,
  ]
  for (const target of rule.targets) {
    const label = WEEKLY_TODO_TARGET_LABEL_MAP[target]
    if (label) tags.push(label)
  }
  return tags
}

export function hasValidFissureRuleCriteria(
  rule: Pick<
    FissureAlertRuleItem,
    'fissureMode' | 'tierCode' | 'planetKey' | 'nodeKey' | 'missionType'
  >,
): boolean {
  return (
    rule.fissureMode !== 'ANY' ||
    rule.tierCode !== 'ANY' ||
    rule.planetKey !== 'ANY' ||
    rule.nodeKey !== 'ANY' ||
    rule.missionType !== 'ANY'
  )
}

// ==================== 北京时间（Asia/Shanghai）与跨午夜免打扰计算 ====================

const beijingHourMinutePartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
})

export function isValidHmString(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(value)
}

export function parseHmToMinutes(hm: string, fallbackMinutes: number): number {
  if (!isValidHmString(hm)) return fallbackMinutes
  const [hStr, mStr] = hm.split(':')
  return Number(hStr) * 60 + Number(mStr)
}

export function getBeijingTimeOfDay(nowMs: number): {
  hour: number
  minute: number
  totalMinutes: number
  hmText: string
} {
  const parts = beijingHourMinutePartsFormatter.formatToParts(new Date(nowMs))
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
  const rawMinute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0
  const minute = Number.isFinite(rawMinute) ? rawMinute : 0
  const hmText = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`

  return {
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
    hmText,
  }
}

/**
 * 判断指定时刻是否处于北京时间（UTC+8）免打扰时段内。
 * 完整覆盖同日区间、跨午夜区间（如 23:00 至 08:00）与全天免打扰。
 */
export function isWithinBeijingQuietHours(
  nowMs: number,
  quietStart: string,
  quietEnd: string,
): boolean {
  const startMin = parseHmToMinutes(quietStart, 23 * 60)
  const endMin = parseHmToMinutes(quietEnd, 8 * 60)
  const { totalMinutes: currentMin } = getBeijingTimeOfDay(nowMs)

  if (startMin === endMin) {
    return true
  }

  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin
  }

  // 跨午夜时段（起始时间晚于结束时间，例如 23:00 至次日 08:00）
  return currentMin >= startMin || currentMin < endMin
}

export function isAlertSilencedByDnd(
  nowMs: number,
  config: QuietHoursConfig,
): boolean {
  if (config.dndEnabled) return true
  if (config.quietHoursEnabled) {
    return isWithinBeijingQuietHours(nowMs, config.quietStart, config.quietEnd)
  }
  return false
}

// ==================== 稳定事件去重 ID 与 24h 自动过期清理 ====================

const MONGO_OID_REGEX = /^[a-f0-9]{24}$/i

export function buildOpenWorldDedupId(
  worldId: OpenWorldId,
  nextStateLabel: string,
  expiryMs: number,
): string {
  const minuteSlot = Math.round(expiryMs / 60_000)
  return `ow:${worldId}:${nextStateLabel}:${minuteSlot}`
}

/**
 * 检查本轮开放世界切换是否已触发过提醒。
 * 同时检查 minuteSlot ± 1，彻底免疫官方 CetusSyndicate.Expiry 在不同轮询批次间的秒级微抖动。
 */
export function hasNotifiedOpenWorldTransition(
  notifiedEvents: Record<string, number>,
  worldId: OpenWorldId,
  nextStateLabel: string,
  expiryMs: number,
  runtimeDedupLock?: ReadonlySet<string>,
): boolean {
  const centerSlot = Math.round(expiryMs / 60_000)
  for (let delta = -1; delta <= 1; delta += 1) {
    const candidateKey = `ow:${worldId}:${nextStateLabel}:${centerSlot + delta}`
    if (
      candidateKey in notifiedEvents ||
      Boolean(runtimeDedupLock?.has(candidateKey))
    ) {
      return true
    }
  }
  return false
}

export function buildFissureDedupId(item: FissureItem): string {
  if (MONGO_OID_REGEX.test(item.id)) {
    return `fissure:oid:${item.id.toLowerCase()}`
  }
  const stableNode = item.nodeCode || item.nodeName
  const expirySec = Math.round(item.expiryMs / 1000)
  return `fissure:${item.category}:${stableNode}:${item.tierCode}:${expirySec}`
}

export function buildArbitrationDedupId(entry: ArbitrationEntry): string {
  return `arby:${entry.hourStartMs}`
}

/**
 * 清理超过保留期的历史去重记录：
 * - 周常催办（weekly:）与无尽回廊关注（circuit:）保留 8 天，确保同一北京时间自然周内绝不重复提醒；
 * - 虚空商人（baro:）保留 4 天，完整覆盖 48 小时驻留与提前预告窗口；
 * - 其余实时事件（含 duviri:）保留 24 小时。
 */
export function pruneExpiredDedupRecords(
  notifiedEvents: Record<string, number>,
  nowMs: number,
): { cleaned: Record<string, number>; removedCount: number } {
  const cleaned: Record<string, number> = {}
  let removedCount = 0

  for (const [id, triggeredAtMs] of Object.entries(notifiedEvents)) {
    const retentionMs =
      id.startsWith('weekly:') || id.startsWith('circuit:')
        ? WEEKLY_DEDUP_RETENTION_MS
        : id.startsWith('baro:') || id.startsWith('vendor:')
          ? BARO_DEDUP_RETENTION_MS
          : DEDUP_RETENTION_MS
    if (
      typeof triggeredAtMs === 'number' &&
      Number.isFinite(triggeredAtMs) &&
      nowMs - triggeredAtMs <= retentionMs &&
      triggeredAtMs <= nowMs + 60_000
    ) {
      cleaned[id] = triggeredAtMs
    } else {
      removedCount += 1
    }
  }

  return { cleaned, removedCount }
}

/**
 * 检查基于分钟槽的周期去重键是否已触发（兼容 ±1 分钟抖动）
 */
function hasNotifiedSlotKey(
  notifiedEvents: Record<string, number>,
  prefix: string,
  expiryMs: number,
  runtimeDedupLock?: ReadonlySet<string>,
  batchDedupSet?: ReadonlySet<string>,
): boolean {
  const centerSlot = Math.round(expiryMs / 60_000)
  for (let delta = -1; delta <= 1; delta += 1) {
    const key = `${prefix}:${centerSlot + delta}`
    if (
      key in notifiedEvents ||
      Boolean(runtimeDedupLock?.has(key)) ||
      Boolean(batchDedupSet?.has(key))
    ) {
      return true
    }
  }
  return false
}

/**
 * 计算周常催办规则在当前北京时间周（周一 08:00 跨周）内的真实触发时间戳 triggerAt。
 * 例：周一 09:00 映射至本周初（cycleStartMs + 1h）；周一 07:00 映射至本周跨周前最后一小时（cycleStartMs + 7d - 1h）。
 */
export function computeWeeklyTriggerAtMs(
  cycleStartMs: number,
  dayOfWeek: WeeklyDayOfWeek,
  time: string,
): number {
  const daysFromMonday = (dayOfWeek + 6) % 7
  const hmMinutes = parseHmToMinutes(time, 20 * 60)
  const minutesSinceMondayMidnight = daysFromMonday * 1440 + hmMinutes
  const weekMinutes = 7 * 1440
  const offsetMinutes =
    (minutesSinceMondayMidnight - 8 * 60 + weekMinutes) % weekMinutes
  return cycleStartMs + offsetMinutes * 60_000
}

// ==================== 核心多规则内部 Key 匹配与同事件合并评估 ====================

function uniqueRuleNames(
  hittingRules: readonly AlertRule[],
  starChart: StarChartIndex,
): string[] {
  return Array.from(
    new Set(hittingRules.map((rule) => getRuleDisplayName(rule, starChart))),
  )
}

function pickRulesSoundPreset(
  hittingRules: readonly AlertRule[],
): SoundPresetId | undefined {
  for (const rule of hittingRules) {
    if (rule.soundPreset) return rule.soundPreset
  }
  return undefined
}

export function evaluateAlertRules(
  input: AlertEvaluationInput,
): MatchedAlertEvent[] {
  const {
    nowMs,
    openWorlds,
    fissures,
    arbitration,
    isFissuresReady,
    isArbitrationReady,
    voidTrader = null,
    isVoidTraderReady = false,
    baroAlert,
    baroWishlistSummary,
    circuit,
    circuitAlert,
    circuitMastered,
    areaBounties,
    fornaxBounties,
    openWorldBounties,
    vendorRotations,
    vendorMaxed,
    incursions,
    isIncursionsReady = false,
    incursionCheckedIds = [],
    sortie = null,
    isSortieReady = false,
    isEndgameReady = false,
    weeklyCompletion,
    rules,
    starChart = EMPTY_STAR_CHART_INDEX,
    quietConfig,
    notifiedEvents,
    runtimeDedupLock,
  } = input

  // 1. 全局勿扰或北京时间免打扰时段生效时，静默拦截
  if (isAlertSilencedByDnd(nowMs, quietConfig)) {
    return []
  }

  const enabledRules = rules.filter((r) => r.enabled)
  const hasActiveBaro = Boolean(
    baroAlert?.enabled &&
      (baroAlert.notifyOnArrival || baroAlert.notifyBeforeDeparture),
  )
  const hasActiveCircuitWatch = Boolean(
    circuitAlert?.enabled &&
      (circuitAlert.watchedWarframes.length > 0 ||
        circuitAlert.watchedIncarnons.length > 0),
  )

  if (enabledRules.length === 0 && !hasActiveBaro && !hasActiveCircuitWatch) {
    return []
  }

  const openWorldRules = enabledRules.filter(
    (r): r is OpenWorldAlertRuleItem => r.category === 'openWorld',
  )
  const fissureRules = enabledRules.filter(
    (r): r is FissureAlertRuleItem =>
      r.category === 'fissure' && hasValidFissureRuleCriteria(r),
  )
  const arbitrationRules = enabledRules.filter(
    (r): r is ArbitrationAlertRuleItem => r.category === 'arbitration',
  )
  const areaBountyRules = enabledRules.filter(
    (r): r is AreaBountyAlertRuleItem => r.category === 'areaBounty',
  )
  const fornaxBountyRules = enabledRules.filter(
    (r): r is FornaxBountyAlertRuleItem => r.category === 'fornaxBounty',
  )
  const plainBountyRules = enabledRules.filter(
    (r): r is PlainBountyAlertRuleItem => r.category === 'plainBounty',
  )
  const vendorWeaponRules = enabledRules.filter(
    (r): r is VendorWeaponAlertRuleItem => r.category === 'vendorWeapon',
  )
  const incursionRules = enabledRules.filter(
    (r): r is IncursionAlertRuleItem => r.category === 'incursion',
  )
  const sortieRules = enabledRules.filter(
    (r): r is SortieAlertRuleItem => r.category === 'sortie',
  )
  const weeklyTodoRules = enabledRules.filter(
    (r): r is WeeklyTodoAlertRuleItem =>
      r.category === 'weeklyTodo' && r.targets.length > 0,
  )

  const matched: MatchedAlertEvent[] = []
  const batchDedupSet = new Set<string>()

  // 2. 世界状态提醒评估（夜灵平野 / 奥布山谷 / 魔胎之境 + 双衍王境多选浮岛/情绪 + 扎里曼占领派系）
  if (openWorldRules.length > 0) {
    // 2.1 三大平原开放世界（cetus / vallis / cambion）
    for (const item of openWorlds) {
      if (item.id === 'duviri') continue
      if (!item.isReady || item.expiryMs === null) continue

      const remainingMs = item.expiryMs - nowMs
      if (remainingMs <= 0) continue

      if (
        hasNotifiedOpenWorldTransition(
          notifiedEvents,
          item.id,
          item.nextStateLabel,
          item.expiryMs,
          runtimeDedupLock,
        )
      ) {
        continue
      }

      const candidateTarget = `${item.id}:${item.nextStateLabel}` as OpenWorldTargetKey
      const hittingRules = openWorldRules.filter((rule) => {
        if (rule.worldId === 'zariman' || rule.worldId === 'duviri') return false
        if (rule.worldId !== item.id && rule.targetKey !== candidateTarget) {
          return false
        }
        if (rule.targetKey !== candidateTarget) return false
        const leadMs = Math.max(1, rule.leadMinutes) * 60_000
        return remainingMs <= leadMs
      })

      if (hittingRules.length === 0) continue

      const dedupId = buildOpenWorldDedupId(
        item.id,
        item.nextStateLabel,
        item.expiryMs,
      )
      if (batchDedupSet.has(dedupId)) continue
      batchDedupSet.add(dedupId)

      const remainDesc =
        remainingMs >= 60_000
          ? `约 ${Math.ceil(remainingMs / 60_000)} 分钟`
          : `${Math.max(1, Math.ceil(remainingMs / 1000))} 秒`

      const ruleNames = uniqueRuleNames(hittingRules, starChart)

      matched.push({
        dedupId,
        source: 'openWorld',
        title: `【世界状态】${item.name}即将进入「${item.nextStateLabel}」`,
        body: `距切换剩余 ${remainDesc}（预计北京时间 ${formatBeijingHourMinute(item.expiryMs)} 切换）\n命中规则：${ruleNames.join('、')}`,
        matchedRuleIds: hittingRules.map((r) => r.id),
        matchedRuleNames: ruleNames,
        soundPreset: pickRulesSoundPreset(hittingRules),
      })
    }

    // 2.1.5 双衍王境 5 情绪与双浮岛多选组合去重评估（duviri:${targetMood}:${startMs}）
    const duviriRules = openWorldRules.filter((r) => r.worldId === 'duviri')
    const duviriItem = openWorlds.find((item) => item.id === 'duviri')
    if (
      duviriRules.length > 0 &&
      duviriItem &&
      duviriItem.isReady &&
      duviriItem.expiryMs !== null &&
      duviriItem.expiryMs > nowMs
    ) {
      const currentMood = getDuviriMoodByLabel(duviriItem.stateLabel)
      if (currentMood) {
        const nextMood =
          getDuviriMoodByLabel(duviriItem.nextStateLabel) ??
          getNextDuviriMood(currentMood)
        const currentStartMs = duviriItem.expiryMs - DUVIRI_MOOD_DURATION_MS
        const currentEndMs = duviriItem.expiryMs
        const nextStartMs = duviriItem.expiryMs
        const nextEndMs = nextStartMs + DUVIRI_MOOD_DURATION_MS
        const remainingToNextMs = nextStartMs - nowMs

        // (a) 当前情绪命中（含提前量为 0 或本轮周期内首次观测到已处于目标情绪）
        const currentMoodKey = currentMood.englishLabel as DuviriMoodTarget
        const currentDedupId = `duviri:${currentMoodKey}:${currentStartMs}`
        if (
          !(currentDedupId in notifiedEvents) &&
          !runtimeDedupLock?.has(currentDedupId) &&
          !batchDedupSet.has(currentDedupId)
        ) {
          const hittingCurrent = duviriRules.filter((rule) => {
            const expanded = expandDuviriTargetMoods(
              rule.duviriIslands,
              rule.duviriMoods,
              rule.targetKey,
            )
            return expanded.includes(currentMoodKey)
          })

          if (hittingCurrent.length > 0) {
            batchDedupSet.add(currentDedupId)
            const islandDesc = formatDuviriOpenIslandsLabel(currentMood)
            const ruleNames = uniqueRuleNames(hittingCurrent, starChart)
            matched.push({
              dedupId: currentDedupId,
              source: 'openWorld',
              title: islandDesc
                ? `双衍王境：${currentMood.label}（${islandDesc}）`
                : `双衍王境：${currentMood.label}`,
              body: `本轮剩余 ${formatCountdown(currentEndMs, nowMs, { padHours: false })}（北京时间 ${formatBeijingHourMinute(currentEndMs)} 结束）\n命中规则：${ruleNames.join('、')}`,
              matchedRuleIds: hittingCurrent.map((r) => r.id),
              matchedRuleNames: ruleNames,
              soundPreset: pickRulesSoundPreset(hittingCurrent),
            })
          }
        }

        // (b) 下轮情绪在提前分钟数窗口内命中
        const nextMoodKey = nextMood.englishLabel as DuviriMoodTarget
        const nextDedupId = `duviri:${nextMoodKey}:${nextStartMs}`
        if (
          remainingToNextMs > 0 &&
          !(nextDedupId in notifiedEvents) &&
          !runtimeDedupLock?.has(nextDedupId) &&
          !batchDedupSet.has(nextDedupId)
        ) {
          const hittingNext = duviriRules.filter((rule) => {
            if (rule.leadMinutes <= 0) return false
            if (remainingToNextMs > rule.leadMinutes * 60_000) return false
            const expanded = expandDuviriTargetMoods(
              rule.duviriIslands,
              rule.duviriMoods,
              rule.targetKey,
            )
            return expanded.includes(nextMoodKey)
          })

          if (hittingNext.length > 0) {
            batchDedupSet.add(nextDedupId)
            const islandDesc = formatDuviriOpenIslandsLabel(nextMood)
            const remainDesc =
              remainingToNextMs >= 60_000
                ? `约 ${Math.ceil(remainingToNextMs / 60_000)} 分钟`
                : `${Math.max(1, Math.ceil(remainingToNextMs / 1000))} 秒`
            const ruleNames = uniqueRuleNames(hittingNext, starChart)
            matched.push({
              dedupId: nextDedupId,
              source: 'openWorld',
              title: islandDesc
                ? `双衍王境即将进入：${nextMood.label}（${islandDesc}）`
                : `双衍王境即将进入：${nextMood.label}`,
              body: `距切换剩余 ${remainDesc}（北京时间 ${formatBeijingHourMinute(nextStartMs)} 开始，${formatBeijingHourMinute(nextEndMs)} 结束）\n命中规则：${ruleNames.join('、')}`,
              matchedRuleIds: hittingNext.map((r) => r.id),
              matchedRuleNames: ruleNames,
              soundPreset: pickRulesSoundPreset(hittingNext),
            })
          }
        }
      }
    }

    // 2.2 世界状态 -> 扎里曼占领派系匹配
    const zarimanHub = areaBounties?.zariman
    if (
      isEndgameReady &&
      zarimanHub &&
      zarimanHub.activeFaction &&
      zarimanHub.expiryMs !== null &&
      zarimanHub.expiryMs > nowMs
    ) {
      const activeFaction = zarimanHub.activeFaction
      const candidateTarget = `zariman:${activeFaction}` as OpenWorldTargetKey
      const hittingZarimanRules = openWorldRules.filter(
        (rule) =>
          rule.worldId === 'zariman' && rule.targetKey === candidateTarget,
      )

      if (
        hittingZarimanRules.length > 0 &&
        !hasNotifiedOpenWorldTransition(
          notifiedEvents,
          'zariman',
          activeFaction,
          zarimanHub.expiryMs,
          runtimeDedupLock,
        )
      ) {
        const dedupId = buildOpenWorldDedupId(
          'zariman',
          activeFaction,
          zarimanHub.expiryMs,
        )
        if (!batchDedupSet.has(dedupId)) {
          batchDedupSet.add(dedupId)
          const ruleNames = uniqueRuleNames(hittingZarimanRules, starChart)
          matched.push({
            dedupId,
            source: 'openWorld',
            title: `【世界状态】扎里曼当前占领派系：${activeFaction}`,
            body: `剩余 ${formatCountdown(zarimanHub.expiryMs, nowMs)}（预计北京时间 ${formatBeijingHourMinute(zarimanHub.expiryMs)} 轮换）\n命中规则：${ruleNames.join('、')}`,
            matchedRuleIds: hittingZarimanRules.map((r) => r.id),
            matchedRuleNames: ruleNames,
            soundPreset: pickRulesSoundPreset(hittingZarimanRules),
          })
        }
      }
    }
  }

  // 3. 虚空裂缝五维内部 Key 组合评估（模式 AND 纪元 AND 星球 AND 节点 AND 任务类型）
  if (fissureRules.length > 0 && isFissuresReady) {
    const allLiveFissures: FissureItem[] = [
      ...fissures.normal,
      ...fissures.steelPath,
      ...fissures.voidStorms,
    ]

    for (const item of allLiveFissures) {
      if (item.expiryMs <= nowMs) continue
      // 等待星图节点简中词典就绪后再匹配，避免启动首帧字典尚未解析完成时误判或显示内部代号
      if (item.missionType === '未知任务' || item.planetName === '未知星域') {
        continue
      }

      const dedupId = buildFissureDedupId(item)
      if (
        dedupId in notifiedEvents ||
        Boolean(runtimeDedupLock?.has(dedupId)) ||
        batchDedupSet.has(dedupId)
      ) {
        continue
      }

      const indexedNode = item.nodeCode
        ? starChart.nodeByKey.get(item.nodeCode)
        : undefined
      const itemPlanetKey = resolveEventPlanetKey(
        item.nodeCode,
        item.planetName,
        starChart,
      )
      // 裂缝的任务类型以世界状态实时 MissionType 归一化枚举为准，缺失时回退节点默认任务枚举
      const itemMissionKey =
        resolveMissionTypeKey(item.missionType) ??
        indexedNode?.defaultMissionKey ??
        null

      const hittingRules = fissureRules.filter((rule) => {
        if (rule.fissureMode !== 'ANY' && item.category !== rule.fissureMode) {
          return false
        }
        if (rule.tierCode !== 'ANY' && item.tierCode !== rule.tierCode) {
          return false
        }
        if (rule.nodeKey !== 'ANY' && item.nodeCode !== rule.nodeKey) {
          return false
        }
        if (rule.planetKey !== 'ANY' && itemPlanetKey !== rule.planetKey) {
          return false
        }
        if (rule.missionType !== 'ANY' && itemMissionKey !== rule.missionType) {
          return false
        }
        return true
      })

      if (hittingRules.length === 0) continue

      batchDedupSet.add(dedupId)
      const categoryLabel = FISSURE_CATEGORY_ALERT_LABEL[item.category]
      const ruleNames = uniqueRuleNames(hittingRules, starChart)

      matched.push({
        dedupId,
        source: 'fissure',
        title: `【${categoryLabel}】${item.tierName} · ${item.missionType}`,
        body: `${item.planetName} · ${item.nodeName}（${item.faction} · 剩余 ${formatCountdown(item.expiryMs, nowMs)}）\n命中规则：${ruleNames.join('、')}`,
        matchedRuleIds: hittingRules.map((r) => r.id),
        matchedRuleNames: ruleNames,
        soundPreset: pickRulesSoundPreset(hittingRules),
      })
    }
  }

  // 4. 整点仲裁三维内部 Key 组合评估（星球 AND 节点 AND 任务类型）
  if (arbitrationRules.length > 0 && isArbitrationReady) {
    const current = arbitration.current
    if (
      current &&
      current.expiryMs > nowMs &&
      current.missionType !== '未知任务' &&
      current.planetName !== '未知星域'
    ) {
      const dedupId = buildArbitrationDedupId(current)
      if (
        !(dedupId in notifiedEvents) &&
        !runtimeDedupLock?.has(dedupId) &&
        !batchDedupSet.has(dedupId)
      ) {
        const indexedNode = current.nodeCode
          ? starChart.nodeByKey.get(current.nodeCode)
          : undefined
        const arbyPlanetKey = resolveEventPlanetKey(
          current.nodeCode,
          current.planetName,
          starChart,
        )
        // 仲裁节点任务固定取自 ExportRegions，优先读索引节点的内部 MissionTypeKey，彻底免疫词典微差
        const arbyMissionKey =
          indexedNode?.defaultMissionKey ??
          resolveMissionTypeKey(current.missionType)

        const hittingRules = arbitrationRules.filter((rule) => {
          if (rule.nodeKey !== 'ANY' && current.nodeCode !== rule.nodeKey) {
            return false
          }
          if (rule.planetKey !== 'ANY' && arbyPlanetKey !== rule.planetKey) {
            return false
          }
          if (
            rule.missionType !== 'ANY' &&
            arbyMissionKey !== rule.missionType
          ) {
            return false
          }
          if (
            rule.faction &&
            rule.faction !== 'ANY' &&
            current.faction !== rule.faction
          ) {
            return false
          }
          return true
        })

        if (hittingRules.length > 0) {
          batchDedupSet.add(dedupId)
          const ruleNames = uniqueRuleNames(hittingRules, starChart)

          matched.push({
            dedupId,
            source: 'arbitration',
            title: `【整点仲裁】${current.missionType} · ${current.faction}`,
            body: `${current.planetName} · ${current.nodeName}（剩余 ${formatCountdown(current.expiryMs, nowMs)}）\n命中规则：${ruleNames.join('、')}`,
            matchedRuleIds: hittingRules.map((r) => r.id),
            matchedRuleNames: ruleNames,
            soundPreset: pickRulesSoundPreset(hittingRules),
          })
        }
      }
    }
  }

  // 5. 区域赏金匹配（扎里曼 / 解剖圣所 / 1999，每轮 2.5h 每条规则最多提醒一次）
  if (areaBountyRules.length > 0 && isEndgameReady && areaBounties) {
    const hubByRuleArea: Record<
      Exclude<AreaBountyFilterArea, 'any'>,
      AreaBountyHubData
    > = {
      zariman: areaBounties.zariman,
      sanctum: areaBounties.sanctum,
      hex: areaBounties.hex1999,
    }

    for (const rule of areaBountyRules) {
      const targetHubs: AreaBountyHubData[] =
        rule.area === 'any'
          ? [areaBounties.zariman, areaBounties.sanctum, areaBounties.hex1999]
          : [hubByRuleArea[rule.area]]

      const activeHubs = targetHubs.filter(
        (h) =>
          h.items.length > 0 &&
          (h.expiryMs ?? areaBounties.expiryMs) !== null &&
          ((h.expiryMs ?? areaBounties.expiryMs) as number) > nowMs,
      )
      if (activeHubs.length === 0) continue

      const cycleExpiryMs =
        activeHubs[0].expiryMs ?? areaBounties.expiryMs ?? null
      if (cycleExpiryMs === null || cycleExpiryMs <= nowMs) continue

      const dedupPrefix = `area:${rule.id}`
      if (
        hasNotifiedSlotKey(
          notifiedEvents,
          dedupPrefix,
          cycleExpiryMs,
          runtimeDedupLock,
          batchDedupSet,
        )
      ) {
        continue
      }

      const rawKw = rule.challengeKeyword.trim().toLowerCase()
      const normKw = rawKw
        ? normalizeChallengeTemplate(rule.challengeKeyword).toLowerCase()
        : ''
      const excludedMatchers = (rule.excludedChallenges ?? [])
        .map((entry) => {
          const raw = entry.trim().toLowerCase()
          const norm = raw ? normalizeChallengeTemplate(entry).toLowerCase() : ''
          return { raw, norm }
        })
        .filter((m) => m.raw.length > 0)
      const ruleTier: AreaBountyTier = rule.tier ?? 'any'
      const matchedEntries: Array<{ hubName: string; item: AreaBountyItem }> =
        []

      for (const hub of activeHubs) {
        const isHexHub = hub.id === 'hex1999'
        for (const item of hub.items) {
          const ignoreTierForAntivirus =
            rule.area === 'hex' && isHexHub && rule.onlyAntivirus

          if (ignoreTierForAntivirus) {
            if (!item.isAntivirus) continue
          } else if (ruleTier !== 'any') {
            if (item.isAntivirus) continue
            if (ruleTier === 'highest') {
              const highestIdx = isHexHub ? 6 : 5
              if (item.tierIndex !== highestIdx) continue
            } else if (ruleTier === 'high') {
              const validIndices = isHexHub ? [5, 6] : [4, 5]
              if (!validIndices.includes(item.tierIndex)) continue
            } else {
              if (item.tierIndex !== Number(ruleTier)) continue
            }
          }

          if (
            rule.missionType !== 'any' &&
            item.missionType.trim() !== rule.missionType.trim()
          ) {
            continue
          }
          if (rule.area === 'hex' && isHexHub) {
            if (
              rule.hexAlly !== 'any' &&
              (item.allyName ?? '').trim() !== rule.hexAlly.trim()
            ) {
              continue
            }
          }

          const rawHaystack =
            `${item.challengeName} ${item.challengeDescription}`.toLowerCase()
          const normHaystack = `${normalizeChallengeTemplate(item.challengeName)} ${normalizeChallengeTemplate(item.challengeDescription)}`.toLowerCase()

          // 排除挑战条件判定：命中任意一项排除条件即跳过该赏金
          if (excludedMatchers.length > 0) {
            const isExcluded = excludedMatchers.some(
              (m) =>
                rawHaystack.includes(m.raw) ||
                (m.norm.length > 0 && normHaystack.includes(m.norm)),
            )
            if (isExcluded) {
              continue
            }
          }

          if (rawKw.length > 0) {
            const hitRaw = rawHaystack.includes(rawKw)
            const hitNorm =
              normKw.length > 0 && normHaystack.includes(normKw)
            if (!hitRaw && !hitNorm) {
              continue
            }
          }

          const rewardKw = (rule.rewardKeyword ?? '').trim().toLowerCase()
          if (rewardKw.length > 0) {
            const hasRewardHit = (item.rewards ?? []).some((r) =>
              r.name.toLowerCase().includes(rewardKw),
            )
            if (!hasRewardHit) continue
          }

          matchedEntries.push({ hubName: hub.name, item })
        }
      }

      if (matchedEntries.length === 0) continue

      const dedupId = `${dedupPrefix}:${Math.round(cycleExpiryMs / 60_000)}`
      batchDedupSet.add(dedupId)

      const ruleName = getRuleDisplayName(rule, starChart)
      const first = matchedEntries[0]
      const title =
        matchedEntries.length === 1
          ? `【区域赏金】${first.hubName} · ${first.item.missionType}`
          : `【区域赏金】${rule.area === 'any' ? '多区域' : AREA_BOUNTY_AREA_LABELS[rule.area]}命中 ${matchedEntries.length} 项赏金`

      const previewLines = matchedEntries.slice(0, 3).map(({ hubName, item }) => {
        const challengeSummary =
          item.challengeDescription.trim() || item.challengeName.trim()
        const tag = item.isAntivirus
          ? '杀毒赏金'
          : item.allyName
            ? item.allyName
            : ''
        const prefix = tag
          ? `${hubName}·${item.missionType}（${tag}）`
          : `${hubName}·${item.missionType}`
        return challengeSummary ? `${prefix}：${challengeSummary}` : prefix
      })
      if (matchedEntries.length > 3) {
        previewLines.push(`等共 ${matchedEntries.length} 项赏金`)
      }

      matched.push({
        dedupId,
        source: 'areaBounty',
        title,
        body: `${previewLines.join('\n')}\n剩余 ${formatCountdown(cycleExpiryMs, nowMs)} · 规则：${ruleName}`,
        matchedRuleIds: [rule.id],
        matchedRuleNames: [ruleName],
        soundPreset: rule.soundPreset,
      })
    }
  }

  // 5.5 熔城赏金匹配（Tau 星系：终绽休息室 / 万生巢 90-BF / 长者锈园）
  if (fornaxBountyRules.length > 0 && isEndgameReady && fornaxBounties) {
    const hubById: Record<
      Exclude<FornaxBountyFilterHub, 'any'>,
      FornaxBountyHubData
    > = {
      casino: fornaxBounties.casino,
      docks: fornaxBounties.docks,
      junkyard: fornaxBounties.junkyard,
    }

    for (const rule of fornaxBountyRules) {
      const targetHubs: FornaxBountyHubData[] =
        rule.hub === 'any'
          ? [fornaxBounties.casino, fornaxBounties.docks, fornaxBounties.junkyard]
          : [hubById[rule.hub]]

      const activeHubs = targetHubs.filter(
        (h) =>
          h.items.length > 0 &&
          (h.expiryMs ?? fornaxBounties.expiryMs) !== null &&
          ((h.expiryMs ?? fornaxBounties.expiryMs) as number) > nowMs,
      )
      if (activeHubs.length === 0) continue

      const cycleExpiryMs =
        activeHubs[0].expiryMs ?? fornaxBounties.expiryMs ?? null
      if (cycleExpiryMs === null || cycleExpiryMs <= nowMs) continue

      const dedupPrefix = `fornax:${rule.id}`
      if (
        hasNotifiedSlotKey(
          notifiedEvents,
          dedupPrefix,
          cycleExpiryMs,
          runtimeDedupLock,
          batchDedupSet,
        )
      ) {
        continue
      }

      const rawKw = rule.challengeKeyword.trim().toLowerCase()
      const normKw = rawKw
        ? normalizeChallengeTemplate(rule.challengeKeyword).toLowerCase()
        : ''
      const rewardKw = rule.rewardKeyword.trim().toLowerCase()
      const excludedMatchers = (rule.excludedChallenges ?? [])
        .map((entry) => {
          const raw = entry.trim().toLowerCase()
          const norm = raw ? normalizeChallengeTemplate(entry).toLowerCase() : ''
          return { raw, norm }
        })
        .filter((m) => m.raw.length > 0)
      const ruleTier: FornaxBountyTier = rule.tier ?? 'any'
      const matchedEntries: Array<{ hubName: string; item: FornaxBountyItem }> =
        []

      for (const hub of activeHubs) {
        for (const item of hub.items) {
          if (ruleTier !== 'any') {
            if (ruleTier === 'highest') {
              if (item.tierIndex !== 4) continue
            } else if (ruleTier === 'high') {
              if (item.tierIndex !== 3 && item.tierIndex !== 4) continue
            } else if (item.tierIndex !== Number(ruleTier)) {
              continue
            }
          }

          if (
            rule.missionType !== 'any' &&
            item.missionType.trim() !== rule.missionType.trim()
          ) {
            continue
          }

          const rawHaystack =
            `${item.challengeName} ${item.challengeDescription}`.toLowerCase()
          const normHaystack = `${normalizeChallengeTemplate(item.challengeName)} ${normalizeChallengeTemplate(item.challengeDescription)}`.toLowerCase()

          if (excludedMatchers.length > 0) {
            const isExcluded = excludedMatchers.some(
              (m) =>
                rawHaystack.includes(m.raw) ||
                (m.norm.length > 0 && normHaystack.includes(m.norm)),
            )
            if (isExcluded) continue
          }

          if (rawKw.length > 0) {
            const hitRaw = rawHaystack.includes(rawKw)
            const hitNorm =
              normKw.length > 0 && normHaystack.includes(normKw)
            if (!hitRaw && !hitNorm) continue
          }

          if (rewardKw.length > 0) {
            const allRewards = [...(item.rewards ?? []), ...(item.coreRewards ?? [])]
            const hasRewardHit = allRewards.some((r) =>
              r.name.toLowerCase().includes(rewardKw),
            )
            if (!hasRewardHit) continue
          }

          matchedEntries.push({ hubName: hub.name, item })
        }
      }

      if (matchedEntries.length === 0) continue

      const dedupId = `${dedupPrefix}:${Math.round(cycleExpiryMs / 60_000)}`
      batchDedupSet.add(dedupId)

      const ruleName = getRuleDisplayName(rule, starChart)
      const first = matchedEntries[0]
      const title =
        matchedEntries.length === 1
          ? `【熔城赏金】${first.hubName} · ${first.item.missionType}`
          : `【熔城赏金】${rule.hub === 'any' ? 'Tau 星系' : FORNAX_BOUNTY_HUB_LABELS[rule.hub]}命中 ${matchedEntries.length} 项赏金`

      const previewLines = matchedEntries.slice(0, 3).map(({ hubName, item }) => {
        const challengeSummary =
          item.challengeDescription.trim() || item.challengeName.trim()
        const prefix = `${hubName}·${item.tierIndex}阶 ${item.missionType}`
        return challengeSummary ? `${prefix}：${challengeSummary}` : prefix
      })
      if (matchedEntries.length > 3) {
        previewLines.push(`等共 ${matchedEntries.length} 项赏金`)
      }

      matched.push({
        dedupId,
        source: 'fornaxBounty',
        title,
        body: `${previewLines.join('\n')}\n剩余 ${formatCountdown(cycleExpiryMs, nowMs)} · 规则：${ruleName}`,
        matchedRuleIds: [rule.id],
        matchedRuleNames: [ruleName],
        soundPreset: rule.soundPreset,
      })
    }
  }

  // 6. 平原赏金匹配（夜灵平野 / 奥布山谷 / 魔胎之境，按平原周期 expiry + ruleId 去重）
  if (plainBountyRules.length > 0 && isEndgameReady && openWorldBounties) {
    const hubByPlain: Record<
      Exclude<PlainBountyFilterPlain, 'any'>,
      OpenWorldBountyHubData
    > = {
      cetus: openWorldBounties.cetus,
      solaris: openWorldBounties.vallis,
      deimos: openWorldBounties.cambion,
    }

    for (const rule of plainBountyRules) {
      const targetHubs: OpenWorldBountyHubData[] =
        rule.plain === 'any'
          ? [
              openWorldBounties.cetus,
              openWorldBounties.vallis,
              openWorldBounties.cambion,
            ]
          : [hubByPlain[rule.plain]]

      const kw = rule.rewardKeyword.trim().toLowerCase()

      for (const hub of targetHubs) {
        if (
          hub.allJobs.length === 0 ||
          hub.expiryMs === null ||
          hub.expiryMs <= nowMs
        ) {
          continue
        }

        if (rule.bountyRot !== 'any' && hub.rotation !== rule.bountyRot) {
          continue
        }
        if (
          rule.plain === 'deimos' &&
          hub.id === 'cambion' &&
          rule.vaultRot !== 'any' &&
          hub.vaultRotation !== rule.vaultRot
        ) {
          continue
        }

        const ruleTier: PlainBountyTier = rule.tier ?? 'any'
        const rawTierMatchedJobs =
          ruleTier === 'any'
            ? hub.allJobs
            : hub.allJobs.filter((job) => {
                if (ruleTier === 'highest') {
                  return job.category === 'normal' && job.tierIndex === 5
                }
                if (ruleTier === 'steel') {
                  return job.category === 'steel-path'
                }
                if (ruleTier === 'narmer') {
                  return job.category === 'narmer'
                }
                if (ruleTier === 'vault') {
                  return job.category === 'vault'
                }
                return (
                  job.category === 'normal' &&
                  job.tierIndex === Number(ruleTier)
                )
              })

        const ruleMission = (rule.missionType ?? 'any').trim()
        const tierMatchedJobs =
          ruleMission && ruleMission !== 'any'
            ? rawTierMatchedJobs.filter(
                (job) => resolvePlainBountyMissionTag(job) === ruleMission,
              )
            : rawTierMatchedJobs

        if (
          (ruleTier !== 'any' || (ruleMission && ruleMission !== 'any')) &&
          tierMatchedJobs.length === 0
        ) {
          continue
        }

        const matchedJobTitles: string[] = []
        const matchedRewards: string[] = []

        if (kw.length > 0) {
          const matchedRewardSet = new Set<string>()
          for (const reward of hub.featuredRewards) {
            if (reward.toLowerCase().includes(kw)) {
              matchedRewardSet.add(reward)
            }
          }
          for (const job of tierMatchedJobs) {
            const categoryText =
              job.category === 'narmer'
                ? '合一众'
                : job.category === 'vault'
                  ? '隔离库'
                  : job.category === 'steel-path'
                    ? '钢铁'
                    : ''
            const endlessText = job.isEndless ? '无尽' : ''
            const rewardNamesText = (job.rewards ?? [])
              .map((r) => r.name)
              .join(' ')
            for (const r of job.rewards ?? []) {
              if (r.name.toLowerCase().includes(kw)) {
                matchedRewardSet.add(r.name)
              }
            }
            const haystack = `${job.title} ${job.locationLabel ?? ''} ${categoryText} ${endlessText} ${rewardNamesText}`.toLowerCase()
            if (haystack.includes(kw)) {
              matchedJobTitles.push(job.title)
            }
          }
          matchedRewards.push(...matchedRewardSet)
          if (matchedJobTitles.length === 0 && matchedRewards.length === 0) {
            continue
          }
        } else if (ruleTier !== 'any') {
          for (const job of tierMatchedJobs) {
            matchedJobTitles.push(job.title)
          }
        }

        const dedupPrefix = `plain:${rule.id}:${hub.id}`
        if (
          hasNotifiedSlotKey(
            notifiedEvents,
            dedupPrefix,
            hub.expiryMs,
            runtimeDedupLock,
            batchDedupSet,
          )
        ) {
          continue
        }

        const dedupId = `${dedupPrefix}:${Math.round(hub.expiryMs / 60_000)}`
        batchDedupSet.add(dedupId)

        const ruleName = getRuleDisplayName(rule, starChart)
        const rotParts: string[] = []
        if (hub.rotation) rotParts.push(`赏金 ${hub.rotation} 轮`)
        if (hub.id === 'cambion' && hub.vaultRotation) {
          rotParts.push(`隔离库 ${hub.vaultRotation} 轮`)
        }
        const rotDesc = rotParts.length > 0 ? rotParts.join(' · ') : '当前轮次'

        const detailParts: string[] = []
        if (matchedRewards.length > 0) {
          detailParts.push(`代表奖励：${matchedRewards.join('、')}`)
        } else if (hub.featuredRewards.length > 0) {
          detailParts.push(`代表奖励：${hub.featuredRewards.join('、')}`)
        }
        if (matchedJobTitles.length > 0) {
          const preview = matchedJobTitles.slice(0, 2).join('、')
          detailParts.push(
            matchedJobTitles.length > 2
              ? `匹配赏金：${preview} 等 ${matchedJobTitles.length} 项`
              : `匹配赏金：${preview}`,
          )
        }

        matched.push({
          dedupId,
          source: 'plainBounty',
          title: `【平原赏金】${hub.name} · ${rotDesc}`,
          body: `${detailParts.length > 0 ? `${detailParts.join('\n')}\n` : ''}剩余 ${formatCountdown(hub.expiryMs, nowMs)} · 规则：${ruleName}`,
          matchedRuleIds: [rule.id],
          matchedRuleNames: [ruleName],
          soundPreset: rule.soundPreset,
        })
      }
    }
  }

  // 6.5 武器数值轮换匹配（信条艾尔戈 / 终幕埃莉诺 4 天轮换，按 expiresAtMs + ruleId 去重）
  if (vendorWeaponRules.length > 0 && vendorRotations) {
    const maxedTenetSet = new Set(
      (vendorMaxed?.tenet ?? []).map((k) =>
        resolveCanonicalVendorWeaponKey('tenet', k),
      ),
    )
    const maxedCodaSet = new Set(
      (vendorMaxed?.coda ?? []).map((k) =>
        resolveCanonicalVendorWeaponKey('coda', k),
      ),
    )

    const channels: Array<{
      vendor: 'tenet' | 'coda'
      vendorName: string
      snapshot: VendorRotationSnapshot | null
      maxedSet: Set<string>
    }> = [
      {
        vendor: 'tenet',
        vendorName: '信条商店',
        snapshot: vendorRotations.tenet,
        maxedSet: maxedTenetSet,
      },
      {
        vendor: 'coda',
        vendorName: '终幕商店',
        snapshot: vendorRotations.coda,
        maxedSet: maxedCodaSet,
      },
    ]

    for (const rule of vendorWeaponRules) {
      const targetChannels =
        rule.vendor === 'any'
          ? channels
          : channels.filter((c) => c.vendor === rule.vendor)

      for (const ch of targetChannels) {
        const snap = ch.snapshot
        if (!snap || snap.items.length === 0 || snap.expiresAtMs <= nowMs) {
          continue
        }

        const dedupId = `vendor:${rule.id}:${ch.vendor}:${snap.expiresAtMs}`
        if (
          dedupId in notifiedEvents ||
          Boolean(runtimeDedupLock?.has(dedupId)) ||
          batchDedupSet.has(dedupId)
        ) {
          continue
        }

        const matchedWeapons = snap.items.filter((item) => {
          const canonical = resolveCanonicalVendorWeaponKey(ch.vendor, item.key)
          if (rule.weaponKey !== 'any') {
            const ruleCanonical = resolveCanonicalVendorWeaponKey(
              ch.vendor,
              rule.weaponKey,
            )
            if (canonical !== ruleCanonical && item.key !== rule.weaponKey) {
              return false
            }
          }
          if (rule.element !== 'any' && item.element !== rule.element) {
            return false
          }
          if (rule.minValence > 0 && item.percent1dp < rule.minValence) {
            return false
          }
          if (rule.ignoreMaxed && ch.maxedSet.has(canonical)) {
            return false
          }
          return true
        })

        if (matchedWeapons.length === 0) continue

        batchDedupSet.add(dedupId)
        const ruleName = getRuleDisplayName(rule, starChart)
        const weaponLines = matchedWeapons.slice(0, 3).map((item) => {
          const name = resolveVendorWeaponZhName(item.key)
          const elem = VALENCE_ELEMENT_LABEL_MAP[item.element] ?? item.element
          return `${name}（${item.percent1dp.toFixed(1)}% ${elem}）`
        })
        if (matchedWeapons.length > 3) {
          weaponLines.push(`等共 ${matchedWeapons.length} 把`)
        }

        matched.push({
          dedupId,
          source: 'vendorWeapon',
          title: `【${ch.vendorName}】发现 ${matchedWeapons.length} 把符合条件的武器`,
          body: `${weaponLines.join('、')}\n轮换截止北京时间 ${formatBeijingShortDateTime(snap.expiresAtMs)} · 规则：${ruleName}`,
          matchedRuleIds: [rule.id],
          matchedRuleNames: [ruleName],
          soundPreset: rule.soundPreset,
        })
      }
    }
  }

  // 6.6 钢铁之路侵袭匹配（每日北京时间 08:00 刷新 5 个节点）
  if (
    incursionRules.length > 0 &&
    isIncursionsReady &&
    incursions &&
    incursions.items.length > 0 &&
    incursions.resetExpiryMs > nowMs
  ) {
    const dailyCycleStartMs = getBeijingDailyCycleStartMs(nowMs)
    const checkedSet = new Set(incursionCheckedIds)

    for (const rule of incursionRules) {
      const dedupId = `incursion:${rule.id}:${dailyCycleStartMs}`
      if (
        dedupId in notifiedEvents ||
        Boolean(runtimeDedupLock?.has(dedupId)) ||
        batchDedupSet.has(dedupId)
      ) {
        continue
      }

      const matchingItems = incursions.items.filter((item) => {
        if (
          rule.missionType !== 'any' &&
          item.missionType.trim() !== rule.missionType.trim()
        ) {
          return false
        }
        if (rule.onlyUnchecked && checkedSet.has(item.id)) {
          return false
        }
        return true
      })

      if (matchingItems.length === 0) continue

      batchDedupSet.add(dedupId)
      const ruleName = getRuleDisplayName(rule, starChart)
      const preview = matchingItems
        .slice(0, 3)
        .map((item) => `${item.missionType}（${item.planetName} · ${item.nodeName}）`)
        .join('、')

      matched.push({
        dedupId,
        source: 'incursion',
        title: `【钢铁侵袭】今日命中 ${matchingItems.length} 项任务`,
        body: `${preview}${matchingItems.length > 3 ? ` 等共 ${matchingItems.length} 项` : ''}\n剩余 ${formatCountdown(incursions.resetExpiryMs, nowMs)} · 规则：${ruleName}`,
        matchedRuleIds: [rule.id],
        matchedRuleNames: [ruleName],
        soundPreset: rule.soundPreset,
      })
    }
  }

  // 6.7 每日突击匹配（支持排除指定任务类型，如无间谍/无防御）
  if (
    sortieRules.length > 0 &&
    isSortieReady &&
    sortie &&
    sortie.stages.length > 0 &&
    sortie.expiryMs !== null &&
    sortie.expiryMs > nowMs
  ) {
    const sortieCycleKey = sortie.id || String(Math.round(sortie.expiryMs / 60_000))
    const stageMissionTypes = sortie.stages.map((s) => s.missionType.trim())

    for (const rule of sortieRules) {
      const dedupId = `sortie:${rule.id}:${sortieCycleKey}`
      if (
        dedupId in notifiedEvents ||
        Boolean(runtimeDedupLock?.has(dedupId)) ||
        batchDedupSet.has(dedupId)
      ) {
        continue
      }

      if (rule.excludedMissions.length > 0) {
        const hasExcluded = stageMissionTypes.some((m) =>
          rule.excludedMissions.some((ex) => m.includes(ex)),
        )
        if (hasExcluded) continue
      }

      batchDedupSet.add(dedupId)
      const ruleName = getRuleDisplayName(rule, starChart)
      const stagesSummary = sortie.stages
        .map((s) => `${s.stageIndex}. ${s.missionType}`)
        .join(' → ')

      matched.push({
        dedupId,
        source: 'sortie',
        title: `【每日突击】${sortie.bossName} · 今日已刷新`,
        body: `${stagesSummary}\n剩余 ${formatCountdown(sortie.expiryMs, nowMs)} · 规则：${ruleName}`,
        matchedRuleIds: [rule.id],
        matchedRuleNames: [ruleName],
        soundPreset: rule.soundPreset,
      })
    }
  }

  // 7. 周常催办精确判定（严格按北京时间周一 08:00 跨周，联动 useWeeklyCheck）
  if (weeklyTodoRules.length > 0 && weeklyCompletion) {
    const cycleStartMs = getWeeklyCycleStartMs(nowMs)
    const cycleEndMs = cycleStartMs + MS_PER_WEEK
    const currentWeekKey = getWeeklyCycleKey(nowMs)

    for (const rule of weeklyTodoRules) {
      const triggerAtMs = computeWeeklyTriggerAtMs(
        cycleStartMs,
        rule.dayOfWeek,
        rule.time,
      )
      if (nowMs < triggerAtMs || nowMs >= cycleEndMs) {
        continue
      }

      const unfinishedNames = rule.targets
        .filter((target) => !weeklyCompletion[target])
        .map((target) => WEEKLY_TODO_TARGET_LABEL_MAP[target])
        .filter(Boolean)

      if (unfinishedNames.length === 0) {
        continue
      }

      const dedupId = `weekly:${rule.id}:${currentWeekKey}`
      if (
        dedupId in notifiedEvents ||
        Boolean(runtimeDedupLock?.has(dedupId)) ||
        batchDedupSet.has(dedupId)
      ) {
        continue
      }
      batchDedupSet.add(dedupId)

      const ruleName = getRuleDisplayName(rule, starChart)
      matched.push({
        dedupId,
        source: 'weeklyTodo',
        title: `【周常催办】${ruleName}`,
        body: `本周尚未完成：${unfinishedNames.join('、')}`,
        matchedRuleIds: [rule.id],
        matchedRuleNames: [ruleName],
        soundPreset: rule.soundPreset,
      })
    }
  }

  // 8. 虚空商人到达 / 离去防忘提醒（复用 worldState VoidTraders 数据，零新增请求）
  if (
    hasActiveBaro &&
    baroAlert &&
    isVoidTraderReady &&
    voidTrader &&
    isValidTimestampMs(voidTrader.activationMs) &&
    isValidTimestampMs(voidTrader.expiryMs)
  ) {
    const activationMs = voidTrader.activationMs
    const expiryMs = voidTrader.expiryMs
    const locationText = voidTrader.location || '中继站'
    const departTimeText = formatBeijingShortDateTime(expiryMs)
    const remainingToDepartMs = expiryMs - nowMs
    const inDepartureWindow =
      voidTrader.isActive &&
      remainingToDepartMs > 0 &&
      remainingToDepartMs <= baroAlert.departureLeadHours * 3_600_000

    // 8.1 到达提醒（提前预告或到达瞬间/本周期首次观测到已抵达）
    if (baroAlert.notifyOnArrival && nowMs < expiryMs) {
      const arriveDedupId = `baro:arrive:${activationMs}`
      const alreadyNotified =
        arriveDedupId in notifiedEvents ||
        Boolean(runtimeDedupLock?.has(arriveDedupId)) ||
        batchDedupSet.has(arriveDedupId)

      if (!alreadyNotified) {
        const msUntilArrival = activationMs - nowMs
        const leadMs = baroAlert.arrivalLeadMinutes * 60_000

        if (msUntilArrival > 0 && leadMs > 0 && msUntilArrival <= leadMs) {
          batchDedupSet.add(arriveDedupId)
          const remainDesc =
            msUntilArrival >= 60_000
              ? `约 ${Math.ceil(msUntilArrival / 60_000)} 分钟`
              : `${Math.max(1, Math.ceil(msUntilArrival / 1000))} 秒`
          matched.push({
            dedupId: arriveDedupId,
            source: 'baro',
            title: "Baro Ki'Teer 即将抵达",
            body: `预计 ${remainDesc} 后抵达 ${locationText} · 北京时间 ${departTimeText} 离开`,
            matchedRuleIds: ['baro:arrive'],
            matchedRuleNames: ['虚空商人到达提醒'],
            soundPreset: baroAlert.soundPreset,
          })
        } else if (
          voidTrader.isActive &&
          nowMs >= activationMs &&
          !(baroAlert.notifyBeforeDeparture && inDepartureWindow)
        ) {
          batchDedupSet.add(arriveDedupId)
          const itemCountPart =
            voidTrader.items.length > 0
              ? ` · 本期共 ${voidTrader.items.length} 件商品`
              : ''
          matched.push({
            dedupId: arriveDedupId,
            source: 'baro',
            title: "Baro Ki'Teer 已抵达",
            body: `${locationText}${itemCountPart} · 北京时间 ${departTimeText} 离开`,
            matchedRuleIds: ['baro:arrive'],
            matchedRuleNames: ['虚空商人到达提醒'],
            soundPreset: baroAlert.soundPreset,
          })
        }
      }
    }

    // 8.2 离去前防忘兜底提醒（联动本期采购清单已选件数）
    if (baroAlert.notifyBeforeDeparture && inDepartureWindow) {
      const departDedupId = `baro:depart:${expiryMs}:${baroAlert.departureLeadHours}h`
      if (
        !(departDedupId in notifiedEvents) &&
        !runtimeDedupLock?.has(departDedupId) &&
        !batchDedupSet.has(departDedupId)
      ) {
        batchDedupSet.add(departDedupId)
        const remainHours = Math.floor(remainingToDepartMs / 3_600_000)
        const remainMins = Math.ceil(
          (remainingToDepartMs % 3_600_000) / 60_000,
        )
        const remainText =
          remainHours > 0
            ? remainMins > 0 && remainMins < 60
              ? `${remainHours} 小时 ${remainMins} 分钟`
              : `${remainHours + (remainMins >= 60 ? 1 : 0)} 小时`
            : `${Math.max(1, remainMins)} 分钟`

        const wishlistSuffix =
          baroWishlistSummary && baroWishlistSummary.selectedItemCount > 0
            ? ` · 采购清单已选 ${baroWishlistSummary.selectedItemCount} 项（共 ${baroWishlistSummary.totalQuantity} 件）`
            : ''

        matched.push({
          dedupId: departDedupId,
          source: 'baro',
          title: "Baro Ki'Teer 即将离开",
          body: `${locationText} · 剩余 ${remainText}（北京时间 ${departTimeText} 离开）${wishlistSuffix}`,
          matchedRuleIds: ['baro:depart'],
          matchedRuleNames: ['虚空商人离去前提醒'],
          soundPreset: baroAlert.soundPreset,
        })
      }
    }
  }

  // 9. 无尽回廊星标关注提醒（与轮换日历双向联动，多命中聚合为单条通知）
  if (
    hasActiveCircuitWatch &&
    circuitAlert &&
    isEndgameReady &&
    circuit &&
    circuit.expiryMs > nowMs
  ) {
    const liveNormalRaw =
      circuit.normalWarframeKeys.length > 0
        ? circuit.normalWarframeKeys
        : circuit.normalWarframes
    const liveSteelRaw =
      circuit.steelPathIncarnonKeys.length > 0
        ? circuit.steelPathIncarnonKeys
        : circuit.steelPathIncarnons

    if (liveNormalRaw.length > 0 || liveSteelRaw.length > 0) {
      const masteredNormalSet = new Set(
        circuitAlert.ignoreMastered
          ? (circuitMastered?.warframes ?? []).map((k) =>
              resolveCanonicalCircuitKey('normal', k),
            )
          : [],
      )
      const masteredSteelSet = new Set(
        circuitAlert.ignoreMastered
          ? (circuitMastered?.incarnons ?? []).map((k) =>
              resolveCanonicalCircuitKey('steel', k),
            )
          : [],
      )

      const watchedNormalSet = new Set(
        circuitAlert.watchedWarframes
          .map((k) => resolveCanonicalCircuitKey('normal', k))
          .filter(Boolean),
      )
      const watchedSteelSet = new Set(
        circuitAlert.watchedIncarnons
          .map((k) => resolveCanonicalCircuitKey('steel', k))
          .filter(Boolean),
      )

      const liveNormalCanonical: string[] = []
      const matchedNormal: Array<{ key: string; displayName: string }> = []
      liveNormalRaw.forEach((raw, idx) => {
        const canonical = resolveCanonicalCircuitKey('normal', raw)
        if (!canonical) return
        liveNormalCanonical.push(canonical)
        if (
          watchedNormalSet.has(canonical) &&
          !masteredNormalSet.has(canonical) &&
          !matchedNormal.some((item) => item.key === canonical)
        ) {
          matchedNormal.push({
            key: canonical,
            displayName:
              circuit.normalWarframes[idx] ||
              getCircuitItemDisplayName('normal', canonical),
          })
        }
      })

      const liveSteelCanonical: string[] = []
      const matchedSteel: Array<{ key: string; displayName: string }> = []
      liveSteelRaw.forEach((raw, idx) => {
        const canonical = resolveCanonicalCircuitKey('steel', raw)
        if (!canonical) return
        liveSteelCanonical.push(canonical)
        if (
          watchedSteelSet.has(canonical) &&
          !masteredSteelSet.has(canonical) &&
          !matchedSteel.some((item) => item.key === canonical)
        ) {
          matchedSteel.push({
            key: canonical,
            displayName:
              circuit.steelPathIncarnons[idx] ||
              getCircuitItemDisplayName('steel', canonical),
          })
        }
      })

      if (matchedNormal.length > 0 || matchedSteel.length > 0) {
        const sortedMatchedKeys = [
          ...matchedNormal.map((item) => `n:${item.key}`),
          ...matchedSteel.map((item) => `s:${item.key}`),
        ]
          .sort()
          .join(',')
        const circuitDedupId = `circuit:watch:${circuit.expiryMs}:${sortedMatchedKeys}`

        if (
          !(circuitDedupId in notifiedEvents) &&
          !runtimeDedupLock?.has(circuitDedupId) &&
          !batchDedupSet.has(circuitDedupId)
        ) {
          batchDedupSet.add(circuitDedupId)

          const bodyLines: string[] = []
          if (matchedNormal.length > 0) {
            const normalRot = anchorCircuitTrack(
              'normal',
              liveNormalCanonical,
              circuit.expiryMs,
            )
            const groupLabel = normalRot.currentGroup
              ? `普通 ${normalRot.currentGroup} 组`
              : '普通回廊'
            bodyLines.push(
              `${groupLabel}：${matchedNormal.map((i) => i.displayName).join('、')}`,
            )
          }
          if (matchedSteel.length > 0) {
            const steelRot = anchorCircuitTrack(
              'steel',
              liveSteelCanonical,
              circuit.expiryMs,
            )
            const groupLabel = steelRot.currentGroup
              ? `钢铁 ${steelRot.currentGroup} 组`
              : '钢铁回廊'
            bodyLines.push(
              `${groupLabel}：${matchedSteel.map((i) => i.displayName).join('、')}`,
            )
          }
          bodyLines.push(
            `截止北京时间 ${formatBeijingShortDateTime(circuit.expiryMs)}`,
          )

          matched.push({
            dedupId: circuitDedupId,
            source: 'circuitWatch',
            title: '无尽回廊命中关注（本周已刷新）',
            body: bodyLines.join('\n'),
            matchedRuleIds: ['circuit:watch'],
            matchedRuleNames: ['无尽回廊星标关注'],
            soundPreset: circuitAlert.soundPreset,
          })
        }
      }
    }
  }

  return matched
}
