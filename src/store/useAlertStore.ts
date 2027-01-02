/**
 * 动态提醒规则列表、提示音偏好、免打扰时段与事件去重记录独立持久化状态库（M4.5）
 *
 * 硬性隔离与安全迁移约束：
 * 1. 使用独立存储键 wf-status-hub-alerts-v1，与 M3 布局存档键 wf-status-hub-layout-v1 完全物理隔离。
 * 2. persist 升级至 version: 2 并内置平滑 migrate + merge 双重防崩清洗逻辑：
 *    - 完整保留 M4 旧存档中的音量、提示音、自定义音效元数据、免打扰时段与 24h 去重记录；
 *    - 将旧版已启用的简单规则平滑转换为新版 AlertRule[]（未启用或复杂旧数据安全初始化为空列表），
 *      严禁因浏览器残留旧版 M4 缓存导致白屏或报错。
 * 3. 内置模块级同步 Set 去重锁（runtimeDedupLock），彻底防止 React 19 StrictMode 双次挂载重入弹窗。
 */

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { safeLocalStorage } from './safeStorage'
import {
  resolveCanonicalCircuitKey,
  type CircuitTrack,
} from '../data/circuitRotations'
import {
  VALENCE_ELEMENTS,
  type ValenceElementId,
} from '../data/vendorWeapons'
import { VOID_TIER_MAP, type VoidTierCode } from '../i18n/zh-CN'
import {
  ALL_DUVIRI_ISLAND_TARGETS,
  ALL_DUVIRI_MOOD_TARGETS,
  ALL_OPEN_WORLD_TARGET_KEYS,
  duviriMoodToTargetKey,
  duviriTargetKeyToMood,
  expandDuviriTargetMoods,
  hasValidFissureRuleCriteria,
  isValidHmString,
  pruneExpiredDedupRecords,
  type AlertEditorPreset,
  type AlertRule,
  type AlertRuleDraft,
  type ArbitrationAlertRuleItem,
  type AreaBountyAlertRuleItem,
  type AreaBountyFilterArea,
  type AreaBountyTier,
  type BaroAlertConfig,
  type BaroArrivalLeadMinutes,
  type BaroDepartureLeadHours,
  type BountyRotationFilter,
  type CircuitAlertConfig,
  type DuviriIslandTarget,
  type DuviriMoodTarget,
  type FilterAny,
  type FissureAlertRuleItem,
  type FornaxBountyAlertRuleItem,
  type FornaxBountyFilterHub,
  type FornaxBountyTier,
  type IncursionAlertRuleItem,
  type OpenWorldAlertRuleItem,
  type OpenWorldTargetKey,
  type PlainBountyAlertRuleItem,
  type PlainBountyFilterPlain,
  type PlainBountyTier,
  type QuietHoursConfig,
  type SortieAlertRuleItem,
  type VendorWeaponAlertRuleItem,
  type VendorWeaponFilterVendor,
  type WeeklyDayOfWeek,
  type WeeklyTodoAlertRuleItem,
  type WeeklyTodoTarget,
} from '../services/alertEngine'
import type { CustomAudioMeta } from '../services/customAudioStorage'
import type { SoundPresetId } from '../services/notifier'
import type { FissureCategory, OpenWorldId } from '../services/parsers/types'
import {
  isValidMissionTypeKey,
  resolveMissionTypeKey,
  type MissionTypeKey,
} from '../services/starChartIndex'

export const ALERT_STORAGE_KEY = 'wf-status-hub-alerts-v1'
export const ALERT_STORAGE_VERSION = 3

export type SettingsDrawerTab = 'layout' | 'alerts'

const VALID_SOUND_PRESETS: readonly SoundPresetId[] = [
  'chime',
  'pulse',
  'soft',
  'custom',
]

const VALID_FISSURE_CATEGORIES: readonly FissureCategory[] = [
  'normal',
  'steel-path',
  'void-storm',
]

const VALID_OPEN_WORLD_IDS: readonly OpenWorldId[] = [
  'cetus',
  'vallis',
  'cambion',
  'duviri',
  'zariman',
]

const VALID_AREA_BOUNTY_AREAS: readonly AreaBountyFilterArea[] = [
  'any',
  'zariman',
  'sanctum',
  'hex',
]

const VALID_AREA_BOUNTY_TIERS: readonly AreaBountyTier[] = [
  'any',
  'highest',
  'high',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
]

const VALID_PLAIN_BOUNTY_PLAINS: readonly PlainBountyFilterPlain[] = [
  'any',
  'cetus',
  'solaris',
  'deimos',
]

const VALID_PLAIN_BOUNTY_TIERS: readonly PlainBountyTier[] = [
  'any',
  'highest',
  'steel',
  'narmer',
  'vault',
  '1',
  '2',
  '3',
  '4',
  '5',
]

const VALID_FORNAX_BOUNTY_HUBS: readonly FornaxBountyFilterHub[] = [
  'any',
  'casino',
  'docks',
  'junkyard',
]

const VALID_FORNAX_BOUNTY_TIERS: readonly FornaxBountyTier[] = [
  'any',
  'highest',
  'high',
  '1',
  '2',
  '3',
  '4',
]

const VALID_VENDOR_WEAPON_VENDORS: readonly VendorWeaponFilterVendor[] = [
  'any',
  'tenet',
  'coda',
]

const VALID_VALENCE_ELEMENT_IDS: readonly ValenceElementId[] =
  VALENCE_ELEMENTS.map((e) => e.id)

const VALID_ROTATIONS: readonly BountyRotationFilter[] = ['any', 'A', 'B', 'C']

const VALID_WEEKLY_TARGETS: readonly WeeklyTodoTarget[] = [
  'deepArchimedea',
  'temporalArchimedea',
  'circuitNormal',
  'circuitSteel',
  'archonHunt',
]

export const DEFAULT_QUIET_CONFIG: QuietHoursConfig = {
  dndEnabled: false,
  quietHoursEnabled: false,
  quietStart: '23:00',
  quietEnd: '08:00',
}

export const DEFAULT_BARO_ALERT_CONFIG: BaroAlertConfig = {
  enabled: false,
  notifyOnArrival: true,
  arrivalLeadMinutes: 0,
  notifyBeforeDeparture: true,
  departureLeadHours: 3,
}

export const DEFAULT_CIRCUIT_ALERT_CONFIG: CircuitAlertConfig = {
  enabled: true,
  watchedWarframes: [],
  watchedIncarnons: [],
  ignoreMastered: true,
}

const VALID_BARO_ARRIVAL_LEADS: readonly BaroArrivalLeadMinutes[] = [0, 30, 60]
const VALID_BARO_DEPARTURE_LEADS: readonly BaroDepartureLeadHours[] = [1, 3, 6]

export function countActiveAlertEntries(
  slice: Pick<PersistedAlertSlice, 'rules' | 'baroAlert' | 'circuitAlert'>,
): number {
  let count = slice.rules.filter((rule) => rule.enabled).length
  if (
    slice.baroAlert.enabled &&
    (slice.baroAlert.notifyOnArrival || slice.baroAlert.notifyBeforeDeparture)
  ) {
    count += 1
  }
  if (
    slice.circuitAlert.enabled &&
    (slice.circuitAlert.watchedWarframes.length > 0 ||
      slice.circuitAlert.watchedIncarnons.length > 0)
  ) {
    count += 1
  }
  return count
}

/**
 * 模块级同步内存去重锁：与 persisted notifiedEvents 同步维护，
 * 确保同一事件在同一事件循环 / StrictMode 双次 Effect 中绝不二次触发。
 */
const runtimeDedupLock = new Set<string>()

export function getRuntimeDedupLock(): ReadonlySet<string> {
  return runtimeDedupLock
}

function syncRuntimeDedupLock(events: Record<string, number>): void {
  runtimeDedupLock.clear()
  for (const id of Object.keys(events)) {
    runtimeDedupLock.add(id)
  }
}

export interface PersistedAlertSlice {
  soundPreset: SoundPresetId
  volume: number
  muted: boolean
  customAudioMeta: CustomAudioMeta | null
  quietConfig: QuietHoursConfig
  baroAlert: BaroAlertConfig
  circuitAlert: CircuitAlertConfig
  rules: AlertRule[]
  notifiedEvents: Record<string, number>
}

export interface AlertStoreState extends PersistedAlertSlice {
  /** 设置抽屉当前激活标签页（非持久化瞬态） */
  settingsTab: SettingsDrawerTab
  setSettingsTab: (tab: SettingsDrawerTab) => void

  /** 卡片栏内「添加提醒」快捷入口传入的预选编辑器参数（非持久化瞬态） */
  pendingEditorPreset: AlertEditorPreset | null
  openQuickAlertEditor: (preset: AlertEditorPreset) => void
  clearPendingEditorPreset: () => void

  setSoundPreset: (preset: SoundPresetId) => void
  setVolume: (volume: number) => void
  setMuted: (muted: boolean) => void
  toggleMuted: () => void
  setCustomAudioMeta: (meta: CustomAudioMeta | null) => void

  setDndEnabled: (enabled: boolean) => void
  toggleDndEnabled: () => void
  setQuietHoursEnabled: (enabled: boolean) => void
  setQuietStart: (hm: string) => void
  setQuietEnd: (hm: string) => void

  /** M7.9 虚空商人到达/离去防忘提醒配置 */
  updateBaroAlertConfig: (patch: Partial<BaroAlertConfig>) => void

  /** M7.9 无尽回廊星标关注提醒配置与双向打标 */
  toggleCircuitWatch: (track: CircuitTrack, key: string) => void
  clearCircuitWatches: (track?: CircuitTrack) => void
  updateCircuitAlertConfig: (patch: Partial<CircuitAlertConfig>) => void

  /** 动态规则列表增删改查 */
  addRule: (draft: AlertRuleDraft) => AlertRule
  updateRule: (id: string, draft: AlertRuleDraft) => void
  removeRule: (id: string) => void
  toggleRuleEnabled: (id: string) => void
  setRuleEnabled: (id: string, enabled: boolean) => void

  markEventsNotified: (dedupIds: readonly string[], nowMs: number) => void
  pruneExpiredEvents: (nowMs: number) => void
  clearNotifiedHistory: () => void

  /** M7.8 分项备份热导入：经现有迁移与校验逻辑清洗后无刷新生效，不中断轮询 */
  importAlertSlice: (
    raw: unknown,
    sourceVersion?: number,
  ) => PersistedAlertSlice
}

function generateRuleId(): string {
  return `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function clampLeadMinutes(
  raw: unknown,
  fallback = 10,
  allowZero = false,
): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback
  const minVal = allowZero ? 0 : 1
  return Math.min(60, Math.max(minVal, Math.round(raw)))
}

function sanitizeCircuitKeyList(track: CircuitTrack, raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const canonical = resolveCanonicalCircuitKey(track, item)
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical)
      result.push(canonical)
    }
  }
  return result
}

function sanitizeOptionalSoundPreset(raw: unknown): SoundPresetId | undefined {
  if (
    typeof raw === 'string' &&
    (VALID_SOUND_PRESETS as readonly string[]).includes(raw)
  ) {
    return raw as SoundPresetId
  }
  return undefined
}

function sanitizeBaroAlertConfig(raw: unknown): BaroAlertConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BARO_ALERT_CONFIG }
  }
  const rec = raw as Record<string, unknown>
  const arrivalLeadMinutes: BaroArrivalLeadMinutes =
    typeof rec.arrivalLeadMinutes === 'number' &&
    (VALID_BARO_ARRIVAL_LEADS as readonly number[]).includes(
      rec.arrivalLeadMinutes,
    )
      ? (rec.arrivalLeadMinutes as BaroArrivalLeadMinutes)
      : DEFAULT_BARO_ALERT_CONFIG.arrivalLeadMinutes

  const departureLeadHours: BaroDepartureLeadHours =
    typeof rec.departureLeadHours === 'number' &&
    (VALID_BARO_DEPARTURE_LEADS as readonly number[]).includes(
      rec.departureLeadHours,
    )
      ? (rec.departureLeadHours as BaroDepartureLeadHours)
      : DEFAULT_BARO_ALERT_CONFIG.departureLeadHours

  const soundPreset = sanitizeOptionalSoundPreset(rec.soundPreset)

  return {
    enabled:
      typeof rec.enabled === 'boolean'
        ? rec.enabled
        : DEFAULT_BARO_ALERT_CONFIG.enabled,
    notifyOnArrival:
      typeof rec.notifyOnArrival === 'boolean'
        ? rec.notifyOnArrival
        : DEFAULT_BARO_ALERT_CONFIG.notifyOnArrival,
    arrivalLeadMinutes,
    notifyBeforeDeparture:
      typeof rec.notifyBeforeDeparture === 'boolean'
        ? rec.notifyBeforeDeparture
        : DEFAULT_BARO_ALERT_CONFIG.notifyBeforeDeparture,
    departureLeadHours,
    ...(soundPreset ? { soundPreset } : {}),
  }
}

function sanitizeCircuitAlertConfig(raw: unknown): CircuitAlertConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_CIRCUIT_ALERT_CONFIG,
      watchedWarframes: [],
      watchedIncarnons: [],
    }
  }
  const rec = raw as Record<string, unknown>
  const soundPreset = sanitizeOptionalSoundPreset(rec.soundPreset)
  return {
    enabled:
      typeof rec.enabled === 'boolean'
        ? rec.enabled
        : DEFAULT_CIRCUIT_ALERT_CONFIG.enabled,
    watchedWarframes: sanitizeCircuitKeyList('normal', rec.watchedWarframes),
    watchedIncarnons: sanitizeCircuitKeyList('steel', rec.watchedIncarnons),
    ignoreMastered:
      typeof rec.ignoreMastered === 'boolean'
        ? rec.ignoreMastered
        : DEFAULT_CIRCUIT_ALERT_CONFIG.ignoreMastered,
    ...(soundPreset ? { soundPreset } : {}),
  }
}

function clampVolume(raw: unknown, fallback = 70): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback
  return Math.min(100, Math.max(0, Math.round(raw)))
}

function sanitizeLabel(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.trim().slice(0, 48)
}

function sanitizeKeyOrAny(raw: unknown): string | FilterAny {
  if (typeof raw !== 'string') return 'ANY'
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : 'ANY'
}

function sanitizeMissionOrAny(raw: unknown): MissionTypeKey | FilterAny {
  if (raw === 'ANY' || !raw || typeof raw !== 'string') return 'ANY'
  if (isValidMissionTypeKey(raw)) return raw
  return resolveMissionTypeKey(raw) ?? 'ANY'
}

function sanitizeCustomAudioMeta(raw: unknown): CustomAudioMeta | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  if (
    typeof rec.fileName !== 'string' ||
    !rec.fileName.trim() ||
    typeof rec.sizeBytes !== 'number' ||
    !Number.isFinite(rec.sizeBytes) ||
    rec.sizeBytes <= 0
  ) {
    return null
  }
  return {
    fileName: rec.fileName.trim(),
    sizeBytes: Math.round(rec.sizeBytes),
    mimeType:
      typeof rec.mimeType === 'string' && rec.mimeType.trim()
        ? rec.mimeType.trim()
        : 'audio/mpeg',
    updatedAtMs:
      typeof rec.updatedAtMs === 'number' && Number.isFinite(rec.updatedAtMs)
        ? rec.updatedAtMs
        : Date.now(),
  }
}

function sanitizeQuietConfig(raw: unknown): QuietHoursConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_QUIET_CONFIG }
  const rec = raw as Record<string, unknown>
  return {
    dndEnabled:
      typeof rec.dndEnabled === 'boolean'
        ? rec.dndEnabled
        : DEFAULT_QUIET_CONFIG.dndEnabled,
    quietHoursEnabled:
      typeof rec.quietHoursEnabled === 'boolean'
        ? rec.quietHoursEnabled
        : DEFAULT_QUIET_CONFIG.quietHoursEnabled,
    quietStart: isValidHmString(rec.quietStart)
      ? rec.quietStart
      : DEFAULT_QUIET_CONFIG.quietStart,
    quietEnd: isValidHmString(rec.quietEnd)
      ? rec.quietEnd
      : DEFAULT_QUIET_CONFIG.quietEnd,
  }
}

function sanitizeSingleAlertRule(raw: unknown): AlertRule | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>

  const id =
    typeof rec.id === 'string' && rec.id.trim().length > 0
      ? rec.id.trim()
      : generateRuleId()
  const enabled = typeof rec.enabled === 'boolean' ? rec.enabled : true
  const label = sanitizeLabel(rec.label)
  const soundPreset = sanitizeOptionalSoundPreset(rec.soundPreset)
  const soundPatch = soundPreset ? { soundPreset } : {}
  const createdAtMs =
    typeof rec.createdAtMs === 'number' && Number.isFinite(rec.createdAtMs)
      ? rec.createdAtMs
      : Date.now()

  if (rec.category === 'fissure') {
    const fissureMode: FissureCategory | FilterAny =
      typeof rec.fissureMode === 'string' &&
      (VALID_FISSURE_CATEGORIES as readonly string[]).includes(rec.fissureMode)
        ? (rec.fissureMode as FissureCategory)
        : 'ANY'

    const tierCode: VoidTierCode | FilterAny =
      typeof rec.tierCode === 'string' && rec.tierCode in VOID_TIER_MAP
        ? (rec.tierCode as VoidTierCode)
        : 'ANY'

    const planetKey = sanitizeKeyOrAny(rec.planetKey)
    const nodeKey = planetKey === 'ANY' ? 'ANY' : sanitizeKeyOrAny(rec.nodeKey)
    const missionType = sanitizeMissionOrAny(rec.missionType)

    const rule: FissureAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'fissure',
      fissureMode,
      tierCode,
      planetKey,
      nodeKey,
      missionType,
      ...soundPatch,
      createdAtMs,
    }

    // 若 5 个维度全为 ANY，自动关闭其启用态以防无脑全量刷屏，但保留条目供用户编辑修正
    if (!hasValidFissureRuleCriteria(rule)) {
      rule.enabled = false
    }
    return rule
  }

  if (rec.category === 'arbitration') {
    const planetKey = sanitizeKeyOrAny(rec.planetKey)
    const nodeKey = planetKey === 'ANY' ? 'ANY' : sanitizeKeyOrAny(rec.nodeKey)
    const missionType = sanitizeMissionOrAny(rec.missionType)
    const faction = sanitizeKeyOrAny(rec.faction)

    const rule: ArbitrationAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'arbitration',
      planetKey,
      nodeKey,
      missionType,
      ...(faction !== 'ANY' ? { faction } : {}),
      ...soundPatch,
      createdAtMs,
    }
    return rule
  }

  if (rec.category === 'openWorld') {
    const rawTarget = rec.targetKey
    const isExplicitDuviri = rec.worldId === 'duviri'

    if (
      !isExplicitDuviri &&
      (typeof rawTarget !== 'string' ||
        !(ALL_OPEN_WORLD_TARGET_KEYS as readonly string[]).includes(rawTarget))
    ) {
      return null
    }

    if (
      isExplicitDuviri ||
      (typeof rawTarget === 'string' && rawTarget.startsWith('duviri:'))
    ) {
      const duviriIslands: DuviriIslandTarget[] = Array.isArray(
        rec.duviriIslands,
      )
        ? Array.from(
            new Set(
              rec.duviriIslands.filter(
                (item): item is DuviriIslandTarget =>
                  typeof item === 'string' &&
                  (ALL_DUVIRI_ISLAND_TARGETS as readonly string[]).includes(
                    item,
                  ),
              ),
            ),
          )
        : []

      let duviriMoods: DuviriMoodTarget[] = Array.isArray(rec.duviriMoods)
        ? Array.from(
            new Set(
              rec.duviriMoods.filter(
                (item): item is DuviriMoodTarget =>
                  typeof item === 'string' &&
                  (ALL_DUVIRI_MOOD_TARGETS as readonly string[]).includes(item),
              ),
            ),
          )
        : []

      const validTargetKey: OpenWorldTargetKey | null =
        typeof rawTarget === 'string' &&
        (ALL_OPEN_WORLD_TARGET_KEYS as readonly string[]).includes(rawTarget) &&
        rawTarget.startsWith('duviri:')
          ? (rawTarget as OpenWorldTargetKey)
          : null

      if (duviriIslands.length === 0 && duviriMoods.length === 0) {
        const derivedMood = validTargetKey
          ? duviriTargetKeyToMood(validTargetKey)
          : null
        duviriMoods = [derivedMood ?? 'Sorrow']
      }

      const expanded = expandDuviriTargetMoods(
        duviriIslands,
        duviriMoods,
        validTargetKey ?? undefined,
      )
      const canonicalTargetKey: OpenWorldTargetKey =
        validTargetKey ??
        (expanded[0] ? duviriMoodToTargetKey(expanded[0]) : 'duviri:悲伤')

      const rule: OpenWorldAlertRuleItem = {
        id,
        enabled,
        label,
        category: 'openWorld',
        worldId: 'duviri',
        targetKey: canonicalTargetKey,
        leadMinutes: clampLeadMinutes(rec.leadMinutes, 5, true),
        duviriIslands,
        duviriMoods,
        ...soundPatch,
        createdAtMs,
      }
      return rule
    }

    const targetKey = rawTarget as OpenWorldTargetKey
    const derivedWorldId = targetKey.split(':')[0] as OpenWorldId
    const worldId: OpenWorldId =
      typeof rec.worldId === 'string' &&
      (VALID_OPEN_WORLD_IDS as readonly string[]).includes(rec.worldId) &&
      rec.worldId === derivedWorldId
        ? (rec.worldId as OpenWorldId)
        : derivedWorldId

    const rule: OpenWorldAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'openWorld',
      worldId,
      targetKey,
      leadMinutes: clampLeadMinutes(rec.leadMinutes, 10, false),
      ...soundPatch,
      createdAtMs,
    }
    return rule
  }

  if (rec.category === 'areaBounty') {
    const area: AreaBountyFilterArea =
      typeof rec.area === 'string' &&
      (VALID_AREA_BOUNTY_AREAS as readonly string[]).includes(rec.area)
        ? (rec.area as AreaBountyFilterArea)
        : 'any'

    const rawTier =
      typeof rec.tier === 'string' &&
      (VALID_AREA_BOUNTY_TIERS as readonly string[]).includes(rec.tier)
        ? (rec.tier as AreaBountyTier)
        : 'any'
    const tier: AreaBountyTier =
      rawTier === '6' && area !== 'hex' && area !== 'any' ? 'any' : rawTier

    const rawMission =
      typeof rec.missionType === 'string' ? rec.missionType.trim() : ''
    const missionType =
      rawMission.length > 0 && rawMission.toLowerCase() !== 'any'
        ? rawMission.slice(0, 32)
        : 'any'

    const challengeKeyword =
      typeof rec.challengeKeyword === 'string'
        ? rec.challengeKeyword.trim().slice(0, 64)
        : ''

    const challengeLower = challengeKeyword.toLowerCase()
    const rawExcluded = Array.isArray(rec.excludedChallenges)
      ? rec.excludedChallenges
      : []
    const excludedSeen = new Set<string>()
    const excludedChallenges: string[] = []
    for (const item of rawExcluded) {
      if (typeof item !== 'string') continue
      const trimmed = item.trim().slice(0, 64)
      if (!trimmed) continue
      const lower = trimmed.toLowerCase()
      if (lower === challengeLower || excludedSeen.has(lower)) continue
      excludedSeen.add(lower)
      excludedChallenges.push(trimmed)
    }

    const rawAlly = typeof rec.hexAlly === 'string' ? rec.hexAlly.trim() : ''
    const hexAlly =
      area === 'hex' && rawAlly.length > 0 && rawAlly.toLowerCase() !== 'any'
        ? rawAlly.slice(0, 24)
        : 'any'

    const onlyAntivirus =
      area === 'hex' && typeof rec.onlyAntivirus === 'boolean'
        ? rec.onlyAntivirus
        : false

    const rewardKeyword =
      typeof rec.rewardKeyword === 'string'
        ? rec.rewardKeyword.trim().slice(0, 64)
        : ''

    const rule: AreaBountyAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'areaBounty',
      area,
      tier,
      missionType,
      challengeKeyword,
      excludedChallenges,
      hexAlly,
      onlyAntivirus,
      ...(rewardKeyword ? { rewardKeyword } : {}),
      ...soundPatch,
      createdAtMs,
    }
    return rule
  }

  if (rec.category === 'fornaxBounty') {
    const hub: FornaxBountyFilterHub =
      typeof rec.hub === 'string' &&
      (VALID_FORNAX_BOUNTY_HUBS as readonly string[]).includes(rec.hub)
        ? (rec.hub as FornaxBountyFilterHub)
        : 'any'

    const tier: FornaxBountyTier =
      typeof rec.tier === 'string' &&
      (VALID_FORNAX_BOUNTY_TIERS as readonly string[]).includes(rec.tier)
        ? (rec.tier as FornaxBountyTier)
        : 'any'

    const rawMission =
      typeof rec.missionType === 'string' ? rec.missionType.trim() : ''
    const missionType =
      rawMission.length > 0 && rawMission.toLowerCase() !== 'any'
        ? rawMission.slice(0, 32)
        : 'any'

    const challengeKeyword =
      typeof rec.challengeKeyword === 'string'
        ? rec.challengeKeyword.trim().slice(0, 64)
        : ''

    const challengeLower = challengeKeyword.toLowerCase()
    const rawExcluded = Array.isArray(rec.excludedChallenges)
      ? rec.excludedChallenges
      : []
    const excludedSeen = new Set<string>()
    const excludedChallenges: string[] = []
    for (const item of rawExcluded) {
      if (typeof item !== 'string') continue
      const trimmed = item.trim().slice(0, 64)
      if (!trimmed) continue
      const lower = trimmed.toLowerCase()
      if (lower === challengeLower || excludedSeen.has(lower)) continue
      excludedSeen.add(lower)
      excludedChallenges.push(trimmed)
    }

    const rewardKeyword =
      typeof rec.rewardKeyword === 'string'
        ? rec.rewardKeyword.trim().slice(0, 64)
        : ''

    const rule: FornaxBountyAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'fornaxBounty',
      hub,
      tier,
      missionType,
      challengeKeyword,
      excludedChallenges,
      rewardKeyword,
      ...soundPatch,
      createdAtMs,
    }
    return rule
  }

  if (rec.category === 'plainBounty') {
    const plain: PlainBountyFilterPlain =
      typeof rec.plain === 'string' &&
      (VALID_PLAIN_BOUNTY_PLAINS as readonly string[]).includes(rec.plain)
        ? (rec.plain as PlainBountyFilterPlain)
        : 'any'

    const rawTier =
      typeof rec.tier === 'string' &&
      (VALID_PLAIN_BOUNTY_TIERS as readonly string[]).includes(rec.tier)
        ? (rec.tier as PlainBountyTier)
        : 'any'
    const tier: PlainBountyTier =
      (rawTier === 'narmer' && plain === 'deimos') ||
      (rawTier === 'vault' && (plain === 'cetus' || plain === 'solaris'))
        ? 'any'
        : rawTier

    const bountyRot: BountyRotationFilter =
      typeof rec.bountyRot === 'string' &&
      (VALID_ROTATIONS as readonly string[]).includes(rec.bountyRot)
        ? (rec.bountyRot as BountyRotationFilter)
        : 'any'

    const vaultRot: BountyRotationFilter =
      plain === 'deimos' &&
      typeof rec.vaultRot === 'string' &&
      (VALID_ROTATIONS as readonly string[]).includes(rec.vaultRot)
        ? (rec.vaultRot as BountyRotationFilter)
        : 'any'

    const rawMission =
      typeof rec.missionType === 'string' ? rec.missionType.trim() : ''
    const missionType =
      rawMission.length > 0 && rawMission.toLowerCase() !== 'any'
        ? rawMission.slice(0, 32)
        : undefined

    const rewardKeyword =
      typeof rec.rewardKeyword === 'string'
        ? rec.rewardKeyword.trim().slice(0, 64)
        : ''

    const rule: PlainBountyAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'plainBounty',
      plain,
      tier,
      bountyRot,
      vaultRot,
      ...(missionType ? { missionType } : {}),
      rewardKeyword,
      ...soundPatch,
      createdAtMs,
    }
    return rule
  }

  if (rec.category === 'vendorWeapon') {
    const vendor: VendorWeaponFilterVendor =
      typeof rec.vendor === 'string' &&
      (VALID_VENDOR_WEAPON_VENDORS as readonly string[]).includes(rec.vendor)
        ? (rec.vendor as VendorWeaponFilterVendor)
        : 'any'

    const rawWeaponKey =
      typeof rec.weaponKey === 'string' ? rec.weaponKey.trim() : ''
    const weaponKey =
      rawWeaponKey.length > 0 && rawWeaponKey.toLowerCase() !== 'any'
        ? rawWeaponKey.slice(0, 64)
        : 'any'

    const element: ValenceElementId | 'any' =
      typeof rec.element === 'string' &&
      (VALID_VALENCE_ELEMENT_IDS as readonly string[]).includes(
        rec.element as ValenceElementId,
      )
        ? (rec.element as ValenceElementId)
        : 'any'

    const minValence =
      typeof rec.minValence === 'number' && Number.isFinite(rec.minValence)
        ? Math.min(60, Math.max(0, Math.round(rec.minValence)))
        : 55

    const ignoreMaxed =
      typeof rec.ignoreMaxed === 'boolean' ? rec.ignoreMaxed : true

    const rule: VendorWeaponAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'vendorWeapon',
      vendor,
      weaponKey,
      element,
      minValence,
      ignoreMaxed,
      ...soundPatch,
      createdAtMs,
    }
    return rule
  }

  if (rec.category === 'incursion') {
    const rawMission =
      typeof rec.missionType === 'string' ? rec.missionType.trim() : ''
    const missionType =
      rawMission.length > 0 && rawMission.toLowerCase() !== 'any'
        ? rawMission.slice(0, 32)
        : 'any'

    const onlyUnchecked =
      typeof rec.onlyUnchecked === 'boolean' ? rec.onlyUnchecked : true

    const rule: IncursionAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'incursion',
      missionType,
      onlyUnchecked,
      ...soundPatch,
      createdAtMs,
    }
    return rule
  }

  if (rec.category === 'sortie') {
    const rawExcluded = Array.isArray(rec.excludedMissions)
      ? rec.excludedMissions
      : []
    const seen = new Set<string>()
    const excludedMissions: string[] = []
    for (const item of rawExcluded) {
      if (typeof item !== 'string') continue
      const trimmed = item.trim().slice(0, 32)
      if (!trimmed || seen.has(trimmed)) continue
      seen.add(trimmed)
      excludedMissions.push(trimmed)
    }

    const rule: SortieAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'sortie',
      excludedMissions,
      ...soundPatch,
      createdAtMs,
    }
    return rule
  }

  if (rec.category === 'weeklyTodo') {
    const rawTargets = Array.isArray(rec.targets) ? rec.targets : []
    const targets = Array.from(
      new Set(
        rawTargets.filter(
          (t): t is WeeklyTodoTarget =>
            typeof t === 'string' &&
            (VALID_WEEKLY_TARGETS as readonly string[]).includes(t),
        ),
      ),
    )
    const safeTargets: WeeklyTodoTarget[] =
      targets.length > 0
        ? targets
        : ['deepArchimedea', 'temporalArchimedea']

    const rawDay =
      typeof rec.dayOfWeek === 'number' && Number.isInteger(rec.dayOfWeek)
        ? rec.dayOfWeek
        : 0
    const dayOfWeek = (
      rawDay >= 0 && rawDay <= 6 ? rawDay : 0
    ) as WeeklyDayOfWeek

    const time = isValidHmString(rec.time) ? rec.time : '20:00'

    const rule: WeeklyTodoAlertRuleItem = {
      id,
      enabled,
      label,
      category: 'weeklyTodo',
      targets: safeTargets,
      dayOfWeek,
      time,
      ...soundPatch,
      createdAtMs,
    }
    return rule
  }

  return null
}

function sanitizeAlertRules(raw: unknown): AlertRule[] {
  if (!Array.isArray(raw)) return []
  const seenIds = new Set<string>()
  const result: AlertRule[] = []

  for (const item of raw) {
    const sanitized = sanitizeSingleAlertRule(item)
    if (!sanitized) continue
    const uniqueRule = seenIds.has(sanitized.id)
      ? { ...sanitized, id: generateRuleId() }
      : sanitized
    seenIds.add(uniqueRule.id)
    result.push(uniqueRule)
  }

  return result
}

function buildRuleFromDraft(
  draft: AlertRuleDraft,
  id: string,
  createdAtMs: number,
): AlertRule {
  const sanitized = sanitizeSingleAlertRule({
    ...draft,
    id,
    createdAtMs,
  })
  if (sanitized) return sanitized

  // 极端异常入参下的安全回退规则（默认关闭）
  return {
    id,
    enabled: false,
    label: sanitizeLabel(draft.label),
    category: 'openWorld',
    worldId: 'cetus',
    targetKey: 'cetus:夜晚',
    leadMinutes: 10,
    createdAtMs,
  }
}

/**
 * 将 M4 旧版（version: 1）固定开关配置平滑迁移为 M4.5 动态规则列表：
 * - 若旧版开关处于关闭状态（默认态），直接返回空列表 []，保持界面清爽；
 * - 若用户在旧版中主动开启过简单规则，自动转换为对应的新版规则条目，不丢配置；
 * - 任何不规范结构一律安全回退为 []，绝不抛错崩溃。
 */
function migrateLegacyV1Rules(legacyRecord: Record<string, unknown>): AlertRule[] {
  const migrated: AlertRule[] = []
  const nowMs = Date.now()

  try {
    // 1. 迁移已启用的开放世界旧规则
    const owRaw = legacyRecord.openWorldRule
    if (owRaw && typeof owRaw === 'object') {
      const ow = owRaw as Record<string, unknown>
      if (ow.enabled === true && Array.isArray(ow.targets)) {
        const leadMinutes = clampLeadMinutes(ow.leadMinutes, 10)
        for (const t of ow.targets) {
          if (
            typeof t === 'string' &&
            (ALL_OPEN_WORLD_TARGET_KEYS as readonly string[]).includes(t)
          ) {
            const targetKey = t as OpenWorldTargetKey
            const worldId = targetKey.split(':')[0] as OpenWorldId
            migrated.push({
              id: generateRuleId(),
              enabled: true,
              label: '',
              category: 'openWorld',
              worldId,
              targetKey,
              leadMinutes,
              createdAtMs: nowMs,
            })
          }
        }
      }
    }

    // 2. 迁移已启用的简单裂缝旧规则（组合数 <= 4 时精确转换，避免笛卡尔积爆炸）
    const fisRaw = legacyRecord.fissureRule
    if (fisRaw && typeof fisRaw === 'object') {
      const fis = fisRaw as Record<string, unknown>
      if (fis.enabled === true) {
        const cats: Array<FissureCategory | FilterAny> =
          Array.isArray(fis.categories) && fis.categories.length > 0
            ? fis.categories.filter(
                (c): c is FissureCategory =>
                  typeof c === 'string' &&
                  (VALID_FISSURE_CATEGORIES as readonly string[]).includes(c),
              )
            : ['ANY']

        const tiers: Array<VoidTierCode | FilterAny> =
          Array.isArray(fis.tiers) && fis.tiers.length > 0
            ? fis.tiers.filter(
                (t): t is VoidTierCode =>
                  typeof t === 'string' && t in VOID_TIER_MAP,
              )
            : ['ANY']

        const missions: Array<MissionTypeKey | FilterAny> =
          Array.isArray(fis.missionTypes) && fis.missionTypes.length > 0
            ? Array.from(
                new Set(
                  fis.missionTypes
                    .map((m) =>
                      typeof m === 'string' ? resolveMissionTypeKey(m) : null,
                    )
                    .filter((k): k is MissionTypeKey => k !== null),
                ),
              )
            : ['ANY']

        const safeCats: Array<FissureCategory | FilterAny> =
          cats.length > 0 ? cats : ['ANY']
        const safeTiers: Array<VoidTierCode | FilterAny> =
          tiers.length > 0 ? tiers : ['ANY']
        const safeMissions: Array<MissionTypeKey | FilterAny> =
          missions.length > 0 ? missions : ['ANY']

        const comboCount =
          safeCats.length * safeTiers.length * safeMissions.length

        if (comboCount >= 1 && comboCount <= 4) {
          for (const fissureMode of safeCats) {
            for (const tierCode of safeTiers) {
              for (const missionType of safeMissions) {
                const candidate: FissureAlertRuleItem = {
                  id: generateRuleId(),
                  enabled: true,
                  label: '',
                  category: 'fissure',
                  fissureMode,
                  tierCode,
                  planetKey: 'ANY',
                  nodeKey: 'ANY',
                  missionType,
                  createdAtMs: nowMs,
                }
                if (hasValidFissureRuleCriteria(candidate)) {
                  migrated.push(candidate)
                }
              }
            }
          }
        }
      }
    }

    // 3. 迁移已启用的简单仲裁旧规则（任务数 <= 4 时精确转换）
    const arbyRaw = legacyRecord.arbitrationRule
    if (arbyRaw && typeof arbyRaw === 'object') {
      const arby = arbyRaw as Record<string, unknown>
      if (arby.enabled === true && Array.isArray(arby.missionTypes)) {
        const missionKeys = Array.from(
          new Set(
            arby.missionTypes
              .map((m) =>
                typeof m === 'string' ? resolveMissionTypeKey(m) : null,
              )
              .filter((k): k is MissionTypeKey => k !== null),
          ),
        )
        if (missionKeys.length >= 1 && missionKeys.length <= 4) {
          for (const missionType of missionKeys) {
            migrated.push({
              id: generateRuleId(),
              enabled: true,
              label: '',
              category: 'arbitration',
              planetKey: 'ANY',
              nodeKey: 'ANY',
              missionType,
              createdAtMs: nowMs,
            })
          }
        }
      }
    }
  } catch (err) {
    console.warn('[useAlertStore] 旧版提醒规则迁移已安全回退为空列表:', err)
    return []
  }

  return migrated
}

function sanitizeNotifiedEvents(
  raw: unknown,
  nowMs: number,
): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {}
  const candidate = raw as Record<string, number>
  return pruneExpiredDedupRecords(candidate, nowMs).cleaned
}

/**
 * M7.9 无损增量迁移（v2 → v3）：
 * - 100% 保留旧版 v2 的全部提醒规则、免打扰时段、提示音配置与去重历史；
 * - 为旧版 v2 存档平滑补齐 baroAlert 与 circuitAlert 默认值；
 * - 将旧版单选双衍王境规则自动补充 duviriIslands / duviriMoods 结构字段。
 */
export function migrateAlertsV2ToV3(
  rawV2: Record<string, unknown>,
): Record<string, unknown> {
  const migratedRules = Array.isArray(rawV2.rules)
    ? rawV2.rules.map((item) => {
        if (!item || typeof item !== 'object') return item
        const rec = item as Record<string, unknown>
        if (rec.category === 'openWorld' && rec.worldId === 'duviri') {
          const hasIslands = Array.isArray(rec.duviriIslands)
          const hasMoods = Array.isArray(rec.duviriMoods)
          if (!hasIslands && !hasMoods) {
            const rawTarget =
              typeof rec.targetKey === 'string'
                ? (rec.targetKey as OpenWorldTargetKey)
                : 'duviri:悲伤'
            const derivedMood = duviriTargetKeyToMood(rawTarget) ?? 'Sorrow'
            return {
              ...rec,
              duviriIslands: [],
              duviriMoods: [derivedMood],
            }
          }
        }
        return item
      })
    : rawV2.rules

  return {
    ...rawV2,
    rules: migratedRules,
    baroAlert:
      rawV2.baroAlert && typeof rawV2.baroAlert === 'object'
        ? rawV2.baroAlert
        : { ...DEFAULT_BARO_ALERT_CONFIG },
    circuitAlert:
      rawV2.circuitAlert && typeof rawV2.circuitAlert === 'object'
        ? rawV2.circuitAlert
        : {
            ...DEFAULT_CIRCUIT_ALERT_CONFIG,
            watchedWarframes: [],
            watchedIncarnons: [],
          },
  }
}

/**
 * 统一提醒状态清洗与迁移函数（同时服务于 persist.migrate 与 M7.8/M7.9 分项备份热导入）
 */
export function sanitizeAlertBackupSlice(
  persistedState: unknown,
  version: number = ALERT_STORAGE_VERSION,
): PersistedAlertSlice {
  const nowMs = Date.now()
  let raw: Record<string, unknown> =
    persistedState && typeof persistedState === 'object'
      ? { ...(persistedState as Record<string, unknown>) }
      : {}

  if (version < 2 && !Array.isArray(raw.rules)) {
    raw = {
      ...raw,
      rules: migrateLegacyV1Rules(raw),
    }
  }

  if (version < 3) {
    raw = migrateAlertsV2ToV3(raw)
  }

  const presetCandidate = raw.soundPreset
  const soundPreset: SoundPresetId =
    typeof presetCandidate === 'string' &&
    (VALID_SOUND_PRESETS as readonly string[]).includes(presetCandidate)
      ? (presetCandidate as SoundPresetId)
      : 'chime'

  const rules = sanitizeAlertRules(raw.rules)
  const notifiedEvents = sanitizeNotifiedEvents(raw.notifiedEvents, nowMs)

  return {
    soundPreset,
    volume: clampVolume(raw.volume, 70),
    muted: typeof raw.muted === 'boolean' ? raw.muted : false,
    customAudioMeta: sanitizeCustomAudioMeta(raw.customAudioMeta),
    quietConfig: sanitizeQuietConfig(raw.quietConfig),
    baroAlert: sanitizeBaroAlertConfig(raw.baroAlert),
    circuitAlert: sanitizeCircuitAlertConfig(raw.circuitAlert),
    rules,
    notifiedEvents,
  }
}

export const useAlertStore = create<AlertStoreState>()(
  persist(
    (set) => ({
      settingsTab: 'layout',
      setSettingsTab: (tab) => set({ settingsTab: tab }),

      pendingEditorPreset: null,
      openQuickAlertEditor: (preset) =>
        set({
          settingsTab: 'alerts',
          pendingEditorPreset: preset,
        }),
      clearPendingEditorPreset: () => set({ pendingEditorPreset: null }),

      soundPreset: 'chime',
      volume: 70,
      muted: false,
      customAudioMeta: null,
      quietConfig: { ...DEFAULT_QUIET_CONFIG },
      baroAlert: { ...DEFAULT_BARO_ALERT_CONFIG },
      circuitAlert: {
        ...DEFAULT_CIRCUIT_ALERT_CONFIG,
        watchedWarframes: [],
        watchedIncarnons: [],
      },
      rules: [],
      notifiedEvents: {},

      setSoundPreset: (preset) => set({ soundPreset: preset }),
      setVolume: (volume) => set({ volume: clampVolume(volume, 70) }),
      setMuted: (muted) => set({ muted }),
      toggleMuted: () => set((state) => ({ muted: !state.muted })),
      setCustomAudioMeta: (meta) => set({ customAudioMeta: meta }),

      setDndEnabled: (enabled) =>
        set((state) => ({
          quietConfig: { ...state.quietConfig, dndEnabled: enabled },
        })),
      toggleDndEnabled: () =>
        set((state) => ({
          quietConfig: {
            ...state.quietConfig,
            dndEnabled: !state.quietConfig.dndEnabled,
          },
        })),
      setQuietHoursEnabled: (enabled) =>
        set((state) => ({
          quietConfig: { ...state.quietConfig, quietHoursEnabled: enabled },
        })),
      setQuietStart: (hm) =>
        set((state) =>
          isValidHmString(hm)
            ? { quietConfig: { ...state.quietConfig, quietStart: hm } }
            : state,
        ),
      setQuietEnd: (hm) =>
        set((state) =>
          isValidHmString(hm)
            ? { quietConfig: { ...state.quietConfig, quietEnd: hm } }
            : state,
        ),

      updateBaroAlertConfig: (patch) =>
        set((state) => ({
          baroAlert: sanitizeBaroAlertConfig({
            ...state.baroAlert,
            ...patch,
          }),
        })),

      toggleCircuitWatch: (track, key) =>
        set((state) => {
          const canonical = resolveCanonicalCircuitKey(track, key)
          if (!canonical) return state
          const field =
            track === 'normal' ? 'watchedWarframes' : 'watchedIncarnons'
          const currentList = state.circuitAlert[field]
          const exists = currentList.includes(canonical)
          const nextList = exists
            ? currentList.filter((item) => item !== canonical)
            : [...currentList, canonical]
          return {
            circuitAlert: {
              ...state.circuitAlert,
              [field]: nextList,
            },
          }
        }),

      clearCircuitWatches: (track) =>
        set((state) => {
          if (track === 'normal') {
            return {
              circuitAlert: {
                ...state.circuitAlert,
                watchedWarframes: [],
              },
            }
          }
          if (track === 'steel') {
            return {
              circuitAlert: {
                ...state.circuitAlert,
                watchedIncarnons: [],
              },
            }
          }
          return {
            circuitAlert: {
              ...state.circuitAlert,
              watchedWarframes: [],
              watchedIncarnons: [],
            },
          }
        }),

      updateCircuitAlertConfig: (patch) =>
        set((state) => ({
          circuitAlert: sanitizeCircuitAlertConfig({
            ...state.circuitAlert,
            ...patch,
          }),
        })),

      addRule: (draft) => {
        const created = buildRuleFromDraft(draft, generateRuleId(), Date.now())
        set((state) => ({
          rules: [created, ...state.rules],
        }))
        return created
      },

      updateRule: (id, draft) =>
        set((state) => ({
          rules: state.rules.map((existing) =>
            existing.id === id
              ? buildRuleFromDraft(draft, existing.id, existing.createdAtMs)
              : existing,
          ),
        })),

      removeRule: (id) =>
        set((state) => ({
          rules: state.rules.filter((rule) => rule.id !== id),
        })),

      toggleRuleEnabled: (id) =>
        set((state) => ({
          rules: state.rules.map((rule) => {
            if (rule.id !== id) return rule
            const nextEnabled = !rule.enabled
            if (
              nextEnabled &&
              rule.category === 'fissure' &&
              !hasValidFissureRuleCriteria(rule)
            ) {
              return rule
            }
            return { ...rule, enabled: nextEnabled }
          }),
        })),

      setRuleEnabled: (id, enabled) =>
        set((state) => ({
          rules: state.rules.map((rule) => {
            if (rule.id !== id) return rule
            if (
              enabled &&
              rule.category === 'fissure' &&
              !hasValidFissureRuleCriteria(rule)
            ) {
              return rule
            }
            return { ...rule, enabled }
          }),
        })),

      markEventsNotified: (dedupIds, nowMs) => {
        if (dedupIds.length === 0) return
        // 第一时间写入模块级同步 Set 去重锁，阻断同一事件循环内的任何二次触发
        dedupIds.forEach((id) => {
          runtimeDedupLock.add(id)
        })

        set((state) => {
          const { cleaned } = pruneExpiredDedupRecords(
            state.notifiedEvents,
            nowMs,
          )
          const nextMap = { ...cleaned }
          dedupIds.forEach((id) => {
            nextMap[id] = nowMs
          })
          syncRuntimeDedupLock(nextMap)
          return { notifiedEvents: nextMap }
        })
      },

      pruneExpiredEvents: (nowMs) =>
        set((state) => {
          const { cleaned, removedCount } = pruneExpiredDedupRecords(
            state.notifiedEvents,
            nowMs,
          )
          if (removedCount === 0) return state
          syncRuntimeDedupLock(cleaned)
          return { notifiedEvents: cleaned }
        }),

      clearNotifiedHistory: () => {
        runtimeDedupLock.clear()
        set({ notifiedEvents: {} })
      },

      importAlertSlice: (raw, sourceVersion = ALERT_STORAGE_VERSION) => {
        const sanitized = sanitizeAlertBackupSlice(raw, sourceVersion)
        syncRuntimeDedupLock(sanitized.notifiedEvents)
        set({
          soundPreset: sanitized.soundPreset,
          volume: sanitized.volume,
          muted: sanitized.muted,
          customAudioMeta: sanitized.customAudioMeta,
          quietConfig: sanitized.quietConfig,
          baroAlert: sanitized.baroAlert,
          circuitAlert: sanitized.circuitAlert,
          rules: sanitized.rules,
          notifiedEvents: sanitized.notifiedEvents,
        })
        return sanitized
      },
    }),
    {
      name: ALERT_STORAGE_KEY,
      version: ALERT_STORAGE_VERSION,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state): PersistedAlertSlice => ({
        soundPreset: state.soundPreset,
        volume: state.volume,
        muted: state.muted,
        customAudioMeta: state.customAudioMeta,
        quietConfig: state.quietConfig,
        baroAlert: state.baroAlert,
        circuitAlert: state.circuitAlert,
        rules: state.rules,
        notifiedEvents: state.notifiedEvents,
      }),
      migrate: (persistedState: unknown, version: number): PersistedAlertSlice => {
        const sanitized = sanitizeAlertBackupSlice(persistedState, version)
        syncRuntimeDedupLock(sanitized.notifiedEvents)
        return sanitized
      },
      merge: (persistedState, currentState) => {
        const raw =
          persistedState && typeof persistedState === 'object'
            ? (persistedState as Partial<PersistedAlertSlice> &
                Record<string, unknown>)
            : {}

        const presetCandidate = raw.soundPreset
        const soundPreset: SoundPresetId =
          typeof presetCandidate === 'string' &&
          (VALID_SOUND_PRESETS as readonly string[]).includes(presetCandidate)
            ? (presetCandidate as SoundPresetId)
            : 'chime'

        const notifiedEvents = sanitizeNotifiedEvents(
          raw.notifiedEvents,
          Date.now(),
        )
        syncRuntimeDedupLock(notifiedEvents)

        return {
          ...currentState,
          settingsTab: 'layout',
          pendingEditorPreset: null,
          soundPreset,
          volume: clampVolume(raw.volume, 70),
          muted: typeof raw.muted === 'boolean' ? raw.muted : false,
          customAudioMeta: sanitizeCustomAudioMeta(raw.customAudioMeta),
          quietConfig: sanitizeQuietConfig(raw.quietConfig),
          baroAlert: sanitizeBaroAlertConfig(raw.baroAlert),
          circuitAlert: sanitizeCircuitAlertConfig(raw.circuitAlert),
          rules: Array.isArray(raw.rules)
            ? sanitizeAlertRules(raw.rules)
            : migrateLegacyV1Rules(raw),
          notifiedEvents,
        }
      },
    },
  ),
)

// 同源多标签页提醒配置同步：任一标签页切换勿扰/增删规则后，其余标签页立即热同步
if (typeof window !== 'undefined') {
  const handleAlertStorageSync = (event: StorageEvent) => {
    if (event.key === ALERT_STORAGE_KEY) {
      void useAlertStore.persist.rehydrate()
    }
  }
  window.addEventListener('storage', handleAlertStorageSync)
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      window.removeEventListener('storage', handleAlertStorageSync)
    })
  }
}
