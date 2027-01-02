/**
 * 静态字典、节点导出表与排期表内存单例缓存层
 * 硬性约束：
 * 1. dicts/zh.json、ExportRegions.json、arbys.txt、sp-incursions.txt 仅在会话启动时下载一次并驻留内存。
 * 2. 60 秒后台轮询中严禁重复下载上述大体积静态资源。
 * 3. 若首次加载因网络波动失败，自动释放失败的 Promise 槽位，支持单卡点击“重试”恢复。
 */

import { BOUNTY_REWARD_CATALOG } from '../../data/bountyRewardCatalog'
import { humanizeItemTypeFallback, sanitizeGameMarkup } from '../../i18n/zh-CN'
import type {
  BaroItemCategory,
  BaroLastManifestSnapshot,
  VoidTraderItem,
} from '../parsers/types'
import type {
  ExportBountiesMap,
  ExportBountyMeta,
  ExportChallengeMeta,
  ExportChallengesMap,
  ExportRewardsMap,
  RawExportRewardEntry,
} from '../../types/endgame'
import { unixSecToMs } from '../../utils/time'
import {
  API_ENDPOINTS,
  fetchJsonWithRetry,
  fetchJsonWithTimeout,
  fetchTextWithRetry,
  fetchTextWithTimeout,
} from './endpoints'

const LEGACY_EXPORT_REGIONS_CACHE_KEY = 'wf-status-hub-export-regions-v1'
const EXPORT_REGIONS_CACHE_STORAGE_KEY = 'wf-status-hub-export-regions-v2'
const EXPORT_BOUNTIES_CACHE_STORAGE_KEY = 'wf-status-hub-export-bounties-v1'
const LEGACY_EXPORT_CHALLENGES_CACHE_STORAGE_KEY_V1 =
  'wf-status-hub-export-challenges-v1'
const LEGACY_EXPORT_CHALLENGES_CACHE_STORAGE_KEY_V2 =
  'wf-status-hub-export-challenges-v2'
const EXPORT_CHALLENGES_CACHE_STORAGE_KEY = 'wf-status-hub-export-challenges-v3'
const EXPORT_REWARDS_CACHE_STORAGE_KEY = 'wf-status-hub-export-rewards-v1'
const LEGACY_EXPORT_NIGHTWAVE_CACHE_STORAGE_KEY_V1 =
  'wf-status-hub-export-nightwave-v1'
const EXPORT_NIGHTWAVE_CACHE_STORAGE_KEY = 'wf-status-hub-export-nightwave-v2'
const EXPORT_CALENDAR_UPGRADES_CACHE_STORAGE_KEY =
  'wf-status-hub-export-calendar-upgrades-v1'
const REWARD_ITEM_NAMES_CACHE_STORAGE_KEY = 'wf-status-hub-reward-item-names-v1'
const LEGACY_BARO_NAMES_CACHE_STORAGE_KEY = 'wf-status-hub-baro-names-v1'
const BARO_NAMES_CACHE_STORAGE_KEY = 'wf-status-hub-baro-names-v2'
const BARO_LAST_MANIFEST_STORAGE_KEY = 'wf-status-hub-baro-last-manifest-v1'
const ORACLE_CONQUEST_DICT_CACHE_KEY = 'wf-status-hub-oracle-conquest-dict-cache-v1'
const STATIC_CACHE_STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000

function isCacheStale(savedAtMs: number | null): boolean {
  if (savedAtMs === null) return true
  return Date.now() - savedAtMs > STATIC_CACHE_STALE_AFTER_MS
}
const ARBYS_CACHE_STORAGE_KEY = 'wf-status-hub-arbys-cache-v1'
const INCURSIONS_CACHE_STORAGE_KEY = 'wf-status-hub-incursions-cache-v1'
const SCHEDULE_TIMEOUT_MS = 25_000
const SCHEDULE_RETRIES = 2
const SCHEDULE_RETRY_DELAY_MS = 1_500

function readStoredScheduleText(storageKey: string): string | null {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { text?: unknown } | null
    if (parsed && typeof parsed.text === 'string' && parsed.text.trim().length > 0) {
      return parsed.text
    }
    return null
  } catch {
    return null
  }
}

function writeStoredScheduleText(storageKey: string, text: string): void {
  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ text, savedAt: Date.now() }),
    )
  } catch {
    // 忽略隐私模式或配额超限导致的本地缓存写入失败
  }
}

export type ZhDictMap = Record<string, string>

export interface ExportRegionNode {
  uniqueName?: string
  name?: string
  systemIndex?: number
  systemName?: string
  nodeType?: number
  masteryReq?: number
  missionIndex?: number
  missionName?: string
  factionIndex?: number
  faction?: string
  factionName?: string
  minEnemyLevel?: number
  maxEnemyLevel?: number
}

export type ExportRegionsMap = Record<string, ExportRegionNode>

export interface ExportNightwaveChallengeMeta {
  name?: string
  description?: string
  standing?: number
  required?: number
}

export type ExportNightwaveMap = Record<string, ExportNightwaveChallengeMeta>

export interface ExportNightwaveRewardMeta {
  uniqueName: string
  name?: string
  description?: string
  itemCount?: number
}

export interface ExportCalendarUpgradeMeta {
  name?: string
  description?: string
  stats?: string[]
}

export type ExportCalendarUpgradesMap = Record<
  string,
  ExportCalendarUpgradeMeta
>

export interface ParsedArbysSchedule {
  /** key: UTC 整点秒级时间戳, value: SolNode ID */
  byHourSec: Map<number, string>
}

export interface ParsedIncursionsSchedule {
  /** key: UTC 每日 00:00 秒级时间戳（对应北京时间 08:00）, value: 当日 5 个节点 ID */
  byDaySec: Map<number, string[]>
}

interface RawBrowseItemData {
  name?: string
  resultType?: string
  category?: string
  era?: string
}

export type DataSourceKey = 'dict' | 'regions' | 'rewards' | 'oracle'

export type DataSourceStatus = 'idle' | 'ok' | 'stale' | 'fallback' | 'error'

export interface DataSourceHealthEntry {
  status: DataSourceStatus
  /** 当前是否依赖本地缓存或内置静态兜底展示 */
  usingCacheOrFallback: boolean
  /** 最近一次请求失败原因（仅在降级或失败态存在） */
  error: string | null
  /** 上一次成功同步或本地缓存写入时间戳 */
  updatedAtMs: number | null
}

export type DataSourceHealthSnapshot = Record<
  DataSourceKey,
  DataSourceHealthEntry
>

const DEFAULT_HEALTH_ENTRY: DataSourceHealthEntry = {
  status: 'idle',
  usingCacheOrFallback: false,
  error: null,
  updatedAtMs: null,
}

let dataSourceHealthSnapshot: DataSourceHealthSnapshot = {
  dict: { ...DEFAULT_HEALTH_ENTRY },
  regions: { ...DEFAULT_HEALTH_ENTRY },
  rewards: { ...DEFAULT_HEALTH_ENTRY },
  oracle: { ...DEFAULT_HEALTH_ENTRY },
}

const dataSourceHealthListeners = new Set<() => void>()

function updateDataSourceHealth(
  key: DataSourceKey,
  next: DataSourceHealthEntry,
): void {
  const prev = dataSourceHealthSnapshot[key]
  if (
    prev.status === next.status &&
    prev.usingCacheOrFallback === next.usingCacheOrFallback &&
    prev.error === next.error &&
    prev.updatedAtMs === next.updatedAtMs
  ) {
    return
  }
  dataSourceHealthSnapshot = {
    ...dataSourceHealthSnapshot,
    [key]: next,
  }
  dataSourceHealthListeners.forEach((listener) => listener())
}

export function getDataSourceHealth(): DataSourceHealthSnapshot {
  return dataSourceHealthSnapshot
}

export function subscribeDataSourceHealth(listener: () => void): () => void {
  dataSourceHealthListeners.add(listener)
  return () => {
    dataSourceHealthListeners.delete(listener)
  }
}

function formatErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.trim() ? err.message : fallback
}

function parseSavedAtMs(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? Math.trunc(raw)
    : null
}

let zhDictPromise: Promise<ZhDictMap> | null = null
let cachedZhDictValue: ZhDictMap | null = null
let primaryExportDictValue: ZhDictMap | null = null
let hasPrimaryExportDict = false
let hasOracleSupplementLoaded = false
let oracleSupplementSavedAtMs: number | null = null
const zhDictListeners = new Set<(dict: ZhDictMap) => void>()

let exportRegionsPromise: Promise<ExportRegionsMap> | null = null
let cachedExportRegionsValue: ExportRegionsMap | null = null
let exportRegionsSavedAtMs: number | null = null
const exportRegionsListeners = new Set<(regions: ExportRegionsMap) => void>()

let exportBountiesPromise: Promise<ExportBountiesMap> | null = null
let cachedExportBountiesValue: ExportBountiesMap | null = null
let exportBountiesSavedAtMs: number | null = null
const exportBountiesListeners = new Set<(bounties: ExportBountiesMap) => void>()

let exportChallengesPromise: Promise<ExportChallengesMap> | null = null
let cachedExportChallengesValue: ExportChallengesMap | null = null
let exportChallengesSavedAtMs: number | null = null
const exportChallengesListeners = new Set<(challenges: ExportChallengesMap) => void>()

let exportRewardsPromise: Promise<ExportRewardsMap> | null = null
let cachedExportRewardsValue: ExportRewardsMap | null = null
let exportRewardsSavedAtMs: number | null = null
const exportRewardsListeners = new Set<(rewards: ExportRewardsMap) => void>()

let exportNightwavePromise: Promise<ExportNightwaveMap> | null = null
let cachedExportNightwaveValue: ExportNightwaveMap | null = null
let cachedExportNightwaveRewards: ExportNightwaveRewardMeta[] | null = null
let exportNightwaveSavedAtMs: number | null = null
const exportNightwaveListeners = new Set<(nw: ExportNightwaveMap) => void>()
const exportNightwaveRewardsListeners = new Set<
  (rewards: ExportNightwaveRewardMeta[]) => void
>()

let exportCalendarUpgradesPromise: Promise<ExportCalendarUpgradesMap> | null =
  null
let cachedExportCalendarUpgradesValue: ExportCalendarUpgradesMap | null = null
let exportCalendarUpgradesSavedAtMs: number | null = null
const exportCalendarUpgradesListeners = new Set<
  (upgrades: ExportCalendarUpgradesMap) => void
>()

let cachedDynamicRewardNames: Record<string, string> | null = null
let cachedBaroItemNames: Record<string, string> | null = null

let arbysSchedulePromise: Promise<ParsedArbysSchedule> | null = null
let incursionsSchedulePromise: Promise<ParsedIncursionsSchedule> | null = null

export function hasPrimaryZhDict(): boolean {
  return hasPrimaryExportDict
}

export function getStoredZhDict(): ZhDictMap | null {
  return cachedZhDictValue
}

export function subscribeZhDictLoaded(listener: (dict: ZhDictMap) => void): () => void {
  if (cachedZhDictValue) {
    listener(cachedZhDictValue)
  }
  zhDictListeners.add(listener)
  return () => {
    zhDictListeners.delete(listener)
  }
}

export function subscribeExportRegionsLoaded(
  listener: (regions: ExportRegionsMap) => void,
): () => void {
  if (cachedExportRegionsValue) {
    listener(cachedExportRegionsValue)
  }
  exportRegionsListeners.add(listener)
  return () => {
    exportRegionsListeners.delete(listener)
  }
}

export function subscribeExportBountiesLoaded(
  listener: (bounties: ExportBountiesMap) => void,
): () => void {
  if (cachedExportBountiesValue) {
    listener(cachedExportBountiesValue)
  }
  exportBountiesListeners.add(listener)
  return () => {
    exportBountiesListeners.delete(listener)
  }
}

export function subscribeExportChallengesLoaded(
  listener: (challenges: ExportChallengesMap) => void,
): () => void {
  if (cachedExportChallengesValue) {
    listener(cachedExportChallengesValue)
  }
  exportChallengesListeners.add(listener)
  return () => {
    exportChallengesListeners.delete(listener)
  }
}

export function subscribeExportRewardsLoaded(
  listener: (rewards: ExportRewardsMap) => void,
): () => void {
  if (cachedExportRewardsValue) {
    listener(cachedExportRewardsValue)
  }
  exportRewardsListeners.add(listener)
  return () => {
    exportRewardsListeners.delete(listener)
  }
}

export function subscribeExportNightwaveLoaded(
  listener: (nw: ExportNightwaveMap) => void,
): () => void {
  if (cachedExportNightwaveValue) {
    listener(cachedExportNightwaveValue)
  }
  exportNightwaveListeners.add(listener)
  return () => {
    exportNightwaveListeners.delete(listener)
  }
}

export function subscribeExportNightwaveRewardsLoaded(
  listener: (rewards: ExportNightwaveRewardMeta[]) => void,
): () => void {
  if (cachedExportNightwaveRewards) {
    listener(cachedExportNightwaveRewards)
  }
  exportNightwaveRewardsListeners.add(listener)
  return () => {
    exportNightwaveRewardsListeners.delete(listener)
  }
}

export function subscribeExportCalendarUpgradesLoaded(
  listener: (upgrades: ExportCalendarUpgradesMap) => void,
): () => void {
  if (cachedExportCalendarUpgradesValue) {
    listener(cachedExportCalendarUpgradesValue)
  }
  exportCalendarUpgradesListeners.add(listener)
  return () => {
    exportCalendarUpgradesListeners.delete(listener)
  }
}

/**
 * 精简提取 ExportRegions.json 中面板实际使用的最小节点元数据，
 * 剔除奖励表等冗余字段以控制 localStorage 体积，并校验数据非空有效。
 */
function compactExportRegions(raw: unknown): ExportRegionsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('星图节点字典格式无效')
  }

  const compacted: ExportRegionsMap = {}
  let validCount = 0

  for (const [nodeCode, rawNode] of Object.entries(
    raw as Record<string, unknown>,
  )) {
    if (!nodeCode || !rawNode || typeof rawNode !== 'object') continue
    const rec = rawNode as Record<string, unknown>
    const slim: ExportRegionNode = {}

    if (typeof rec.uniqueName === 'string' && rec.uniqueName) {
      slim.uniqueName = rec.uniqueName
    }
    if (typeof rec.name === 'string' && rec.name) {
      slim.name = rec.name
    }
    if (typeof rec.systemIndex === 'number' && Number.isFinite(rec.systemIndex)) {
      slim.systemIndex = rec.systemIndex
    }
    if (typeof rec.systemName === 'string' && rec.systemName) {
      slim.systemName = rec.systemName
    }
    if (typeof rec.missionName === 'string' && rec.missionName) {
      slim.missionName = rec.missionName
    }
    if (typeof rec.faction === 'string' && rec.faction) {
      slim.faction = rec.faction
    }
    if (typeof rec.factionName === 'string' && rec.factionName) {
      slim.factionName = rec.factionName
    }
    if (
      typeof rec.factionIndex === 'number' &&
      Number.isFinite(rec.factionIndex)
    ) {
      slim.factionIndex = rec.factionIndex
    }
    if (
      typeof rec.minEnemyLevel === 'number' &&
      Number.isFinite(rec.minEnemyLevel)
    ) {
      slim.minEnemyLevel = rec.minEnemyLevel
    }
    if (
      typeof rec.maxEnemyLevel === 'number' &&
      Number.isFinite(rec.maxEnemyLevel)
    ) {
      slim.maxEnemyLevel = rec.maxEnemyLevel
    }

    if (slim.name || slim.systemName || slim.missionName) {
      compacted[nodeCode] = slim
      validCount += 1
    }
  }

  if (validCount === 0) {
    throw new Error('星图节点字典内容为空')
  }

  return compacted
}

function writeStoredExportRegions(regions: ExportRegionsMap): number {
  const now = Date.now()
  exportRegionsSavedAtMs = now
  try {
    window.localStorage.removeItem(LEGACY_EXPORT_REGIONS_CACHE_KEY)
    window.localStorage.setItem(
      EXPORT_REGIONS_CACHE_STORAGE_KEY,
      JSON.stringify({ data: regions, savedAt: now }),
    )
  } catch {
    // 忽略隐私模式或配额超限导致的本地缓存写入失败
  }
  return now
}

/**
 * 同步读取 localStorage 中的精简星图字典缓存（Stale-While-Revalidate）：
 * 即使超过 7 天也不主动丢弃旧缓存，确保首屏秒开与上游 522/断网时零空白，由后台静默校验刷新。
 */
export function getStoredExportRegions(): ExportRegionsMap | null {
  if (cachedExportRegionsValue) {
    return cachedExportRegionsValue
  }

  try {
    window.localStorage.removeItem(LEGACY_EXPORT_REGIONS_CACHE_KEY)
    const raw = window.localStorage.getItem(EXPORT_REGIONS_CACHE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as {
      data?: unknown
      savedAt?: unknown
    } | null
    if (!parsed || typeof parsed !== 'object') return null

    const compacted = compactExportRegions(parsed.data)
    cachedExportRegionsValue = compacted
    exportRegionsSavedAtMs = parseSavedAtMs(parsed.savedAt)
    return compacted
  } catch {
    return null
  }
}

const itemDataPromiseCache = new Map<string, Promise<RawBrowseItemData>>()
const resolvedItemNameCache = new Map<string, string>()

function parseArbysText(rawText: string): ParsedArbysSchedule {
  const byHourSec = new Map<number, string>()
  const lines = rawText.split(/\r?\n/)

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    const parts = line.split(',')
    if (parts.length < 2) continue
    const secStr = parts[0].trim()
    const nodeId = parts[1].trim()
    if (unixSecToMs(secStr) !== null && nodeId) {
      byHourSec.set(Number(secStr), nodeId)
    }
  }

  if (byHourSec.size === 0) {
    throw new Error('仲裁排期表内容为空或格式无法识别')
  }

  return { byHourSec }
}

function parseIncursionsText(rawText: string): ParsedIncursionsSchedule {
  const byDaySec = new Map<number, string[]>()
  const lines = rawText.split(/\r?\n/)

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    const parts = line.split(';')
    if (parts.length < 2) continue
    const secStr = parts[0].trim()
    const nodes = parts[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (unixSecToMs(secStr) !== null && nodes.length > 0) {
      byDaySec.set(Number(secStr), nodes)
    }
  }

  if (byDaySec.size === 0) {
    throw new Error('钢铁侵袭排期表内容为空或格式无法识别')
  }

  return { byDaySec }
}

function readStoredOracleSupplementDict(): ZhDictMap | null {
  try {
    const raw = window.localStorage.getItem(ORACLE_CONQUEST_DICT_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { data?: unknown; savedAt?: unknown } | null
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return null
    }
    const result: ZhDictMap = {}
    for (const [k, v] of Object.entries(parsed.data as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim().length > 0) {
        result[k] = v
      }
    }
    if (Object.keys(result).length === 0) return null
    oracleSupplementSavedAtMs = parseSavedAtMs(parsed.savedAt)
    return result
  } catch {
    return null
  }
}

function writeStoredOracleSupplementDict(oracleDict: ZhDictMap): number | null {
  const supplement: ZhDictMap = {}
  for (const [k, v] of Object.entries(oracleDict)) {
    if (
      typeof v === 'string' &&
      v.trim().length > 0 &&
      (k.startsWith('/Lotus/Language/Conquest/') ||
        k.startsWith('/Lotus/Language/1999Echoes/'))
    ) {
      supplement[k] = v
    }
  }
  if (Object.keys(supplement).length === 0) return null
  const now = Date.now()
  oracleSupplementSavedAtMs = now
  try {
    window.localStorage.setItem(
      ORACLE_CONQUEST_DICT_CACHE_KEY,
      JSON.stringify({ data: supplement, savedAt: now }),
    )
  } catch {
    // 忽略隐私模式或配额超限导致的本地缓存写入失败
  }
  return now
}

function mergeZhDicts(
  primaryExportDict: ZhDictMap | null,
  supplementOracleDict: ZhDictMap | null,
): ZhDictMap {
  const merged: ZhDictMap = {
    ...(supplementOracleDict ?? {}),
  }
  if (primaryExportDict) {
    for (const [k, v] of Object.entries(primaryExportDict)) {
      if (typeof v === 'string' && v.trim().length > 0) {
        merged[k] = v
      }
    }
  }
  return merged
}

let oracleSupplementInFlight = false

function triggerOracleSupplementFetch(forceNoStore = false): Promise<ZhDictMap | null> {
  if (oracleSupplementInFlight) {
    return Promise.resolve(null)
  }
  oracleSupplementInFlight = true
  return fetchJsonWithTimeout<ZhDictMap>(API_ENDPOINTS.ZH_DICT, {
    timeoutMs: 10_000,
    noStore: forceNoStore,
  })
    .then((oracleDict) => {
      if (!oracleDict || typeof oracleDict !== 'object') {
        throw new Error('oracle zh.json 返回格式无效')
      }
      const oracleCount = Object.keys(oracleDict).length
      if (oracleCount === 0) {
        throw new Error('oracle zh.json 返回内容为空')
      }
      hasOracleSupplementLoaded = true
      const savedAt = writeStoredOracleSupplementDict(oracleDict) ?? Date.now()
      updateDataSourceHealth('oracle', {
        status: 'ok',
        usingCacheOrFallback: false,
        error: null,
        updatedAtMs: savedAt,
      })
      if (primaryExportDictValue || cachedZhDictValue) {
        const enriched = mergeZhDicts(
          primaryExportDictValue ?? cachedZhDictValue,
          oracleDict,
        )
        cachedZhDictValue = enriched
        zhDictListeners.forEach((listener) => listener(enriched))
      }
      return oracleDict
    })
    .catch((err) => {
      updateDataSourceHealth('oracle', {
        status: 'fallback',
        usingCacheOrFallback: true,
        error: formatErrorMessage(err, 'oracle.browse.wf 词典不可达'),
        updatedAtMs: oracleSupplementSavedAtMs,
      })
      return null
    })
    .finally(() => {
      oracleSupplementInFlight = false
    })
}

export function getZhDictCached(forceReload = false): Promise<ZhDictMap> {
  // 若主词典 dict.zh.json 尚未拉取成功，强制刷新或重新调用时必须清空旧槽位以重新发起网络请求
  if (forceReload && !hasPrimaryExportDict) {
    zhDictPromise = null
  }

  // 主词典已成功但 oracle 仍处于降级态时，手动刷新允许静默重试一次 oracle 补充词典
  if (forceReload && hasPrimaryExportDict && !hasOracleSupplementLoaded) {
    void triggerOracleSupplementFetch(true)
  }

  if (!zhDictPromise) {
    const cachedSupplement = readStoredOracleSupplementDict()

    const exportPromise = fetchJsonWithRetry<ZhDictMap>(
      API_ENDPOINTS.EXPORT_ZH_DICT,
      {
        timeoutMs: 25_000,
        retries: 2,
        retryDelaysMs: [1_000, 2_000],
        noStore: forceReload,
      },
    )

    // oracle zh.json 保持非阻塞后台补充（10s 单次超时，绝不因 522 阻塞主词典 dict.zh.json 就绪）
    const oraclePromise: Promise<ZhDictMap | null> = hasOracleSupplementLoaded
      ? Promise.resolve(null)
      : triggerOracleSupplementFetch(
          forceReload || isCacheStale(oracleSupplementSavedAtMs),
        )

    zhDictPromise = exportPromise
      .then((exportDict) => {
        if (!exportDict || typeof exportDict !== 'object' || Object.keys(exportDict).length === 0) {
          throw new Error('dict.zh.json 返回内容为空')
        }
        primaryExportDictValue = exportDict
        hasPrimaryExportDict = true
        const merged = mergeZhDicts(
          exportDict,
          cachedZhDictValue ?? cachedSupplement,
        )
        cachedZhDictValue = merged
        updateDataSourceHealth('dict', {
          status: 'ok',
          usingCacheOrFallback: false,
          error: null,
          updatedAtMs: Date.now(),
        })
        zhDictListeners.forEach((listener) => listener(merged))
        return merged
      })
      .catch(async (exportErr) => {
        // 关键修复：无论是否命中补充兜底，主词典失败后必须立即释放 zhDictPromise，
        // 杜绝会话内被残缺词典永久锁死、导致点击「立即刷新」无法重拉 dict.zh.json。
        zhDictPromise = null
        const errMsg = formatErrorMessage(exportErr, 'dict.zh.json 拉取失败')

        const oracleDict = await oraclePromise
        if (oracleDict && Object.keys(oracleDict).length > 0) {
          const merged = mergeZhDicts(null, oracleDict)
          cachedZhDictValue = merged
          updateDataSourceHealth('dict', {
            status: 'fallback',
            usingCacheOrFallback: true,
            error: errMsg,
            updatedAtMs: Date.now(),
          })
          zhDictListeners.forEach((listener) => listener(merged))
          return merged
        }
        if (cachedSupplement && Object.keys(cachedSupplement).length > 0) {
          cachedZhDictValue = cachedSupplement
          updateDataSourceHealth('dict', {
            status: 'fallback',
            usingCacheOrFallback: true,
            error: errMsg,
            updatedAtMs: oracleSupplementSavedAtMs,
          })
          zhDictListeners.forEach((listener) => listener(cachedSupplement))
          return cachedSupplement
        }
        updateDataSourceHealth('dict', {
          status: 'error',
          usingCacheOrFallback: false,
          error: errMsg,
          updatedAtMs: null,
        })
        throw new Error('简中词典拉取失败（dict.zh.json 与 zh.json 均不可用）')
      })
  }
  return zhDictPromise
}

export function getExportRegionsCached(
  forceReload = false,
): Promise<ExportRegionsMap> {
  if (forceReload) {
    exportRegionsPromise = null
  }
  if (!exportRegionsPromise) {
    const staleBypassHttpCache =
      forceReload || isCacheStale(exportRegionsSavedAtMs)
    exportRegionsPromise = fetchJsonWithRetry<ExportRegionsMap>(
      API_ENDPOINTS.EXPORT_REGIONS,
      {
        timeoutMs: 20_000,
        retries: 2,
        retryDelaysMs: [1_000, 2_000],
        noStore: staleBypassHttpCache,
      },
    )
      .then((rawRegions) => {
        const compacted = compactExportRegions(rawRegions)
        cachedExportRegionsValue = compacted
        const savedAt = writeStoredExportRegions(compacted)
        updateDataSourceHealth('regions', {
          status: 'ok',
          usingCacheOrFallback: false,
          error: null,
          updatedAtMs: savedAt,
        })
        exportRegionsListeners.forEach((listener) => listener(compacted))
        return compacted
      })
      .catch((err) => {
        // 彻底失败后立即清空在途单例 Promise，确保下次重试必然发起全新网络请求且不覆盖已有有效缓存
        exportRegionsPromise = null
        const hasStoredCache = Boolean(
          cachedExportRegionsValue ?? getStoredExportRegions(),
        )
        updateDataSourceHealth('regions', {
          status: hasStoredCache ? 'stale' : 'fallback',
          usingCacheOrFallback: true,
          error: formatErrorMessage(err, '星图节点字典拉取失败'),
          updatedAtMs: exportRegionsSavedAtMs,
        })
        throw err
      })
  }
  return exportRegionsPromise
}

function compactExportBounties(raw: unknown): ExportBountiesMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('平原赏金字典格式无效')
  }
  const compacted: ExportBountiesMap = {}
  let validCount = 0

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !val || typeof val !== 'object') continue
    const rec = val as Record<string, unknown>
    const item: ExportBountyMeta = {}
    if (typeof rec.name === 'string' && rec.name) item.name = rec.name
    if (typeof rec.description === 'string' && rec.description) {
      item.description = rec.description
    }
    if (Array.isArray(rec.stages)) {
      item.stages = rec.stages.filter((s): s is string => typeof s === 'string')
    }
    if (item.name || item.description) {
      compacted[key] = item
      validCount += 1
    }
  }

  if (validCount === 0) {
    throw new Error('平原赏金字典内容为空')
  }
  return compacted
}

function compactExportChallenges(raw: unknown): ExportChallengesMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('区域赏金挑战字典格式无效')
  }
  const compacted: ExportChallengesMap = {}
  let validCount = 0

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !val || typeof val !== 'object') continue
    // 仅保留区域赏金（Zariman / EntratiLab / Vania 1999）与 1999 日历（Calendar1999）相关挑战，控制 localStorage 体积
    if (
      !key.includes('/Zariman/') &&
      !key.includes('/EntratiLab/') &&
      !key.includes('/Vania/') &&
      !key.includes('/Calendar1999/') &&
      !key.includes('/Calendar/') &&
      !key.includes('/1999/') &&
      !key.includes('/Seasons/')
    ) {
      continue
    }
    const rec = val as Record<string, unknown>
    const item: ExportChallengeMeta = {}
    if (typeof rec.name === 'string' && rec.name) item.name = rec.name
    if (typeof rec.description === 'string' && rec.description) {
      item.description = rec.description
    }
    if (
      typeof rec.requiredCount === 'number' &&
      Number.isFinite(rec.requiredCount)
    ) {
      item.requiredCount = rec.requiredCount
    }
    if (item.name || item.description) {
      compacted[key] = item
      validCount += 1
    }
  }

  if (validCount === 0) {
    throw new Error('区域赏金挑战字典内容为空')
  }
  return compacted
}

function isTargetBountyRewardTableKey(key: string): boolean {
  return (
    key.startsWith('/Lotus/Types/Game/MissionDecks/EidolonJobMissionRewards/') ||
    key.startsWith('/Lotus/Types/Game/MissionDecks/VenusJobMissionRewards/') ||
    key.startsWith('/Lotus/Types/Game/MissionDecks/DeimosMissionRewards/') ||
    key.startsWith('/Lotus/Types/Game/MissionDecks/ZarimanJobMissionRewards/') ||
    key.startsWith('/Lotus/Types/Game/MissionDecks/EntratiLabJobMissionReward/') ||
    /^\/Lotus\/Types\/Game\/MissionDecks\/1999MissionRewards\/(?:Tier[A-F]BountyRewards|InfestedLichBountyRewards)$/.test(
      key,
    )
  )
}

/**
 * 精简提取 ExportRewards.json 中三大区域赏金与三大平原赏金实际使用的掉落表，
 * 将 ~1.35MB 压缩至 ~40KB 以便本地 7 天持久化秒开。
 */
function compactExportRewards(raw: unknown): ExportRewardsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('赏金奖励池字典格式无效')
  }
  const compacted: ExportRewardsMap = {}
  let validCount = 0

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !isTargetBountyRewardTableKey(key) || !Array.isArray(val)) {
      continue
    }
    const stages: RawExportRewardEntry[][] = []
    for (const rawStage of val) {
      if (!Array.isArray(rawStage)) continue
      const entries: RawExportRewardEntry[] = []
      for (const rawItem of rawStage) {
        if (!rawItem || typeof rawItem !== 'object') continue
        const rec = rawItem as Record<string, unknown>
        if (typeof rec.type !== 'string' || !rec.type) continue
        entries.push({
          type: rec.type,
          itemCount:
            typeof rec.itemCount === 'number' && Number.isFinite(rec.itemCount)
              ? rec.itemCount
              : 1,
          probability:
            typeof rec.probability === 'number' &&
            Number.isFinite(rec.probability)
              ? rec.probability
              : undefined,
        })
      }
      stages.push(entries)
    }
    if (stages.length > 0) {
      compacted[key] = stages
      validCount += 1
    }
  }

  if (validCount === 0) {
    throw new Error('赏金奖励池字典内容为空')
  }
  return compacted
}

const GENERIC_RELIC_FALLBACK_RE = /^(?:古纪|前纪|中纪|后纪|安魂|全能|虚空)遗物$/
const CJK_CHAR_RE = /[\u4e00-\u9fa5]/

/**
 * 识别历史遗留或网络波动时可能写入的脏奖励名称（如泛化「古纪遗物」、裸露路径、未译英文投影名等），
 * 读取时自动清洗并禁止再次写入本地持久化缓存。
 */
function isPoisonedRewardItemName(itemType: string, rawName: string): boolean {
  const trimmed = rawName.trim()
  if (!trimmed) return true
  if (trimmed.includes('/Lotus/') || trimmed.includes('高阶')) return true
  if (GENERIC_RELIC_FALLBACK_RE.test(trimmed)) return true

  const norm = stripStoreItemsPrefix(itemType)
  if (norm.includes('/Projections/')) {
    if (/void\s*projection/i.test(trimmed) || !trimmed.includes('遗物')) {
      return true
    }
  }

  const humanized = sanitizeGameMarkup(humanizeItemTypeFallback(itemType))
  if (humanized && trimmed === humanized && !CJK_CHAR_RE.test(trimmed)) {
    return true
  }

  return false
}

export function getStoredExportBounties(): ExportBountiesMap | null {
  if (cachedExportBountiesValue) return cachedExportBountiesValue
  try {
    const raw = window.localStorage.getItem(EXPORT_BOUNTIES_CACHE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { data?: unknown; savedAt?: unknown } | null
    if (!parsed || typeof parsed !== 'object') return null
    const compacted = compactExportBounties(parsed.data)
    cachedExportBountiesValue = compacted
    exportBountiesSavedAtMs = parseSavedAtMs(parsed.savedAt)
    return compacted
  } catch {
    return null
  }
}

export function getStoredExportChallenges(): ExportChallengesMap | null {
  if (cachedExportChallengesValue) return cachedExportChallengesValue
  try {
    window.localStorage.removeItem(LEGACY_EXPORT_CHALLENGES_CACHE_STORAGE_KEY_V1)
    window.localStorage.removeItem(LEGACY_EXPORT_CHALLENGES_CACHE_STORAGE_KEY_V2)
    const raw = window.localStorage.getItem(EXPORT_CHALLENGES_CACHE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { data?: unknown; savedAt?: unknown } | null
    if (!parsed || typeof parsed !== 'object') return null
    const compacted = compactExportChallenges(parsed.data)
    cachedExportChallengesValue = compacted
    exportChallengesSavedAtMs = parseSavedAtMs(parsed.savedAt)
    return compacted
  } catch {
    return null
  }
}

export function getStoredExportRewards(): ExportRewardsMap | null {
  if (cachedExportRewardsValue) return cachedExportRewardsValue
  try {
    const raw = window.localStorage.getItem(EXPORT_REWARDS_CACHE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { data?: unknown; savedAt?: unknown } | null
    if (!parsed || typeof parsed !== 'object') return null
    const compacted = compactExportRewards(parsed.data)
    cachedExportRewardsValue = compacted
    exportRewardsSavedAtMs = parseSavedAtMs(parsed.savedAt)
    return compacted
  } catch {
    return null
  }
}

function compactExportNightwave(raw: unknown): ExportNightwaveMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('午夜电波任务字典格式无效')
  }
  const root = raw as Record<string, unknown>
  const source: Record<string, unknown> =
    root.challenges &&
    typeof root.challenges === 'object' &&
    !Array.isArray(root.challenges)
      ? (root.challenges as Record<string, unknown>)
      : root

  const compacted: ExportNightwaveMap = {}
  let validCount = 0

  for (const [key, val] of Object.entries(source)) {
    if (!key || !val || typeof val !== 'object' || Array.isArray(val)) continue
    const rec = val as Record<string, unknown>
    const item: ExportNightwaveChallengeMeta = {}
    if (typeof rec.name === 'string' && rec.name) item.name = rec.name
    if (typeof rec.description === 'string' && rec.description) {
      item.description = rec.description
    }
    if (typeof rec.standing === 'number' && Number.isFinite(rec.standing)) {
      item.standing = rec.standing
    }
    const reqVal =
      typeof rec.required === 'number' && Number.isFinite(rec.required)
        ? rec.required
        : typeof rec.requiredCount === 'number' &&
            Number.isFinite(rec.requiredCount)
          ? rec.requiredCount
          : undefined
    if (reqVal !== undefined) item.required = reqVal

    if (item.name || item.description || item.standing !== undefined) {
      compacted[key] = item
      validCount += 1
    }
  }

  if (validCount === 0) {
    throw new Error('午夜电波任务字典内容为空')
  }
  return compacted
}

/** 仅保留前 30 级专属奖励 + 第 31 级声望币样本（避免将 150 条重复声望币全量写入 localStorage） */
function compactExportNightwaveRewards(
  raw: unknown,
): ExportNightwaveRewardMeta[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []
  const rawRewards = (raw as Record<string, unknown>).rewards
  if (!Array.isArray(rawRewards)) return []

  const result: ExportNightwaveRewardMeta[] = []
  const limit = Math.min(rawRewards.length, 31)
  for (let i = 0; i < limit; i += 1) {
    const entry = rawRewards[i]
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const rec = entry as Record<string, unknown>
    const uniqueName =
      typeof rec.uniqueName === 'string' ? rec.uniqueName.trim() : ''
    if (!uniqueName) continue
    const item: ExportNightwaveRewardMeta = { uniqueName }
    if (typeof rec.name === 'string' && rec.name) item.name = rec.name
    if (typeof rec.description === 'string' && rec.description) {
      item.description = rec.description
    }
    if (
      typeof rec.itemCount === 'number' &&
      Number.isFinite(rec.itemCount) &&
      rec.itemCount > 0
    ) {
      item.itemCount = Math.trunc(rec.itemCount)
    }
    result.push(item)
  }
  return result
}

export function getStoredExportNightwaveRewards():
  | ExportNightwaveRewardMeta[]
  | null {
  if (cachedExportNightwaveRewards) return cachedExportNightwaveRewards
  getStoredExportNightwave()
  return cachedExportNightwaveRewards
}

export function getStoredExportNightwave(): ExportNightwaveMap | null {
  if (cachedExportNightwaveValue) return cachedExportNightwaveValue
  try {
    window.localStorage.removeItem(LEGACY_EXPORT_NIGHTWAVE_CACHE_STORAGE_KEY_V1)
    const raw = window.localStorage.getItem(EXPORT_NIGHTWAVE_CACHE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as {
      data?: unknown
      rewards?: unknown
      savedAt?: unknown
    } | null
    if (!parsed || typeof parsed !== 'object') return null
    const compacted = compactExportNightwave(parsed.data)
    cachedExportNightwaveValue = compacted
    if (Array.isArray(parsed.rewards)) {
      cachedExportNightwaveRewards = compactExportNightwaveRewards({
        rewards: parsed.rewards,
      })
    }
    exportNightwaveSavedAtMs = parseSavedAtMs(parsed.savedAt)
    return compacted
  } catch {
    return null
  }
}

export function getExportNightwaveCached(
  forceReload = false,
): Promise<ExportNightwaveMap> {
  if (forceReload) {
    exportNightwavePromise = null
  }
  if (!exportNightwavePromise) {
    const staleBypassHttpCache =
      forceReload || isCacheStale(exportNightwaveSavedAtMs)
    exportNightwavePromise = fetchJsonWithRetry<unknown>(
      API_ENDPOINTS.EXPORT_NIGHTWAVE,
      {
        timeoutMs: 20_000,
        retries: 2,
        retryDelaysMs: [1_000, 2_000],
        noStore: staleBypassHttpCache,
      },
    )
      .then((raw) => {
        const compacted = compactExportNightwave(raw)
        const rewards = compactExportNightwaveRewards(raw)
        cachedExportNightwaveValue = compacted
        cachedExportNightwaveRewards = rewards
        const now = Date.now()
        exportNightwaveSavedAtMs = now
        try {
          window.localStorage.removeItem(
            LEGACY_EXPORT_NIGHTWAVE_CACHE_STORAGE_KEY_V1,
          )
          window.localStorage.setItem(
            EXPORT_NIGHTWAVE_CACHE_STORAGE_KEY,
            JSON.stringify({ data: compacted, rewards, savedAt: now }),
          )
        } catch {
          // 忽略隐私模式或配额超限
        }
        exportNightwaveListeners.forEach((listener) => listener(compacted))
        exportNightwaveRewardsListeners.forEach((listener) => listener(rewards))
        return compacted
      })
      .catch((err) => {
        exportNightwavePromise = null
        throw err
      })
  }
  return exportNightwavePromise
}

function isCalendarUpgradeKey(
  key: string,
  extraPaths?: ReadonlySet<string>,
): boolean {
  if (extraPaths && extraPaths.has(key)) return true
  const lower = key.toLowerCase()
  return (
    lower.includes('/calendar/') ||
    lower.includes('/1999/') ||
    lower.includes('calendaroverride') ||
    lower.includes('calendarupgrade')
  )
}

/**
 * 严格裁剪 ExportUpgrades.json（原始体积数 MB），仅保留 1999 日历覆写相关条目与实际引用路径，
 * 将 localStorage 写入体积压至 ~10–30KB，杜绝撑爆配额。
 */
function compactExportCalendarUpgrades(
  raw: unknown,
  referencedPaths?: readonly string[],
): ExportCalendarUpgradesMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('1999 日历覆写词表格式无效')
  }
  const extraSet =
    referencedPaths && referencedPaths.length > 0
      ? new Set(referencedPaths)
      : undefined
  const compacted: ExportCalendarUpgradesMap = {}

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !val || typeof val !== 'object' || Array.isArray(val)) continue
    if (!isCalendarUpgradeKey(key, extraSet)) continue

    const rec = val as Record<string, unknown>
    const item: ExportCalendarUpgradeMeta = {}
    if (typeof rec.name === 'string' && rec.name) {
      item.name = rec.name
    }
    if (typeof rec.description === 'string' && rec.description) {
      item.description = rec.description
    }

    // ExportUpgrades 常见效果位于 levelStats[last].stats[] 或 levelStats[0].stats[]
    if (Array.isArray(rec.levelStats) && rec.levelStats.length > 0) {
      const targetLevel = rec.levelStats[rec.levelStats.length - 1]
      if (
        targetLevel &&
        typeof targetLevel === 'object' &&
        Array.isArray((targetLevel as { stats?: unknown }).stats)
      ) {
        const stats = (targetLevel as { stats: unknown[] }).stats.filter(
          (s): s is string => typeof s === 'string' && s.trim().length > 0,
        )
        if (stats.length > 0) {
          item.stats = stats
        }
      }
    } else if (Array.isArray(rec.stats)) {
      const stats = rec.stats.filter(
        (s): s is string => typeof s === 'string' && s.trim().length > 0,
      )
      if (stats.length > 0) {
        item.stats = stats
      }
    }

    if (item.name || item.description || (item.stats && item.stats.length > 0)) {
      compacted[key] = item
    }
  }

  return compacted
}

export function getStoredExportCalendarUpgrades(): ExportCalendarUpgradesMap | null {
  if (cachedExportCalendarUpgradesValue) return cachedExportCalendarUpgradesValue
  try {
    const raw = window.localStorage.getItem(
      EXPORT_CALENDAR_UPGRADES_CACHE_STORAGE_KEY,
    )
    if (!raw) return null
    const parsed = JSON.parse(raw) as { data?: unknown; savedAt?: unknown } | null
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return null
    }
    const compacted: ExportCalendarUpgradesMap = {}
    for (const [key, val] of Object.entries(
      parsed.data as Record<string, unknown>,
    )) {
      if (!key || !val || typeof val !== 'object' || Array.isArray(val)) continue
      const rec = val as Record<string, unknown>
      const item: ExportCalendarUpgradeMeta = {}
      if (typeof rec.name === 'string' && rec.name) item.name = rec.name
      if (typeof rec.description === 'string' && rec.description) {
        item.description = rec.description
      }
      if (Array.isArray(rec.stats)) {
        const stats = rec.stats.filter(
          (s): s is string => typeof s === 'string' && s.trim().length > 0,
        )
        if (stats.length > 0) item.stats = stats
      }
      if (item.name || item.description || (item.stats && item.stats.length > 0)) {
        compacted[key] = item
      }
    }
    if (Object.keys(compacted).length === 0) return null
    cachedExportCalendarUpgradesValue = compacted
    exportCalendarUpgradesSavedAtMs = parseSavedAtMs(parsed.savedAt)
    return compacted
  } catch {
    return null
  }
}

export function getExportCalendarUpgradesCached(
  forceReload = false,
  referencedPaths?: readonly string[],
): Promise<ExportCalendarUpgradesMap> {
  if (forceReload) {
    exportCalendarUpgradesPromise = null
  }
  if (!exportCalendarUpgradesPromise) {
    const staleBypassHttpCache =
      forceReload || isCacheStale(exportCalendarUpgradesSavedAtMs)
    exportCalendarUpgradesPromise = fetchJsonWithRetry<unknown>(
      API_ENDPOINTS.EXPORT_UPGRADES,
      {
        timeoutMs: 30_000,
        retries: 2,
        retryDelaysMs: [1_200, 2_400],
        noStore: staleBypassHttpCache,
      },
    )
      .then((raw) => {
        const compacted = compactExportCalendarUpgrades(raw, referencedPaths)
        const merged: ExportCalendarUpgradesMap = {
          ...(cachedExportCalendarUpgradesValue ?? {}),
          ...compacted,
        }
        cachedExportCalendarUpgradesValue = merged
        const now = Date.now()
        exportCalendarUpgradesSavedAtMs = now
        try {
          window.localStorage.setItem(
            EXPORT_CALENDAR_UPGRADES_CACHE_STORAGE_KEY,
            JSON.stringify({ data: merged, savedAt: now }),
          )
        } catch {
          // 忽略隐私模式或配额超限
        }
        exportCalendarUpgradesListeners.forEach((listener) => listener(merged))
        return merged
      })
      .catch((err) => {
        exportCalendarUpgradesPromise = null
        throw err
      })
  }
  return exportCalendarUpgradesPromise
}

export function getStoredRewardItemNames(): Record<string, string> {
  if (cachedDynamicRewardNames) return cachedDynamicRewardNames
  try {
    const raw = window.localStorage.getItem(REWARD_ITEM_NAMES_CACHE_STORAGE_KEY)
    if (!raw) {
      cachedDynamicRewardNames = {}
      return cachedDynamicRewardNames
    }
    const parsed = JSON.parse(raw) as { data?: unknown; savedAt?: unknown } | null
    if (!parsed || typeof parsed !== 'object') {
      cachedDynamicRewardNames = {}
      return cachedDynamicRewardNames
    }
    const result: Record<string, string> = {}
    let cleanedDirtyEntries = false
    if (parsed.data && typeof parsed.data === 'object') {
      for (const [k, v] of Object.entries(parsed.data as Record<string, unknown>)) {
        if (typeof v !== 'string') {
          cleanedDirtyEntries = true
          continue
        }
        const clean = sanitizeGameMarkup(v)
        if (!clean || isPoisonedRewardItemName(k, clean)) {
          cleanedDirtyEntries = true
          continue
        }
        result[k] = clean
        resolvedItemNameCache.set(k, clean)
      }
    }
    cachedDynamicRewardNames = result
    // 若清洗掉历史脏条目，立即回写净化后的缓存（保留原 savedAt，不伪造刷新时间）
    if (cleanedDirtyEntries) {
      try {
        window.localStorage.setItem(
          REWARD_ITEM_NAMES_CACHE_STORAGE_KEY,
          JSON.stringify({
            data: result,
            savedAt: parseSavedAtMs(parsed.savedAt) ?? Date.now(),
          }),
        )
      } catch {
        // 忽略隐私模式或配额受限
      }
    }
    return result
  } catch {
    cachedDynamicRewardNames = {}
    return cachedDynamicRewardNames
  }
}

export function getExportBountiesCached(
  forceReload = false,
): Promise<ExportBountiesMap> {
  if (forceReload) {
    exportBountiesPromise = null
  }
  if (!exportBountiesPromise) {
    exportBountiesPromise = fetchJsonWithRetry<ExportBountiesMap>(
      API_ENDPOINTS.EXPORT_BOUNTIES,
      {
        timeoutMs: 20_000,
        retries: 2,
        retryDelaysMs: [1_000, 2_000],
        noStore: forceReload || isCacheStale(exportBountiesSavedAtMs),
      },
    )
      .then((rawBounties) => {
        const compacted = compactExportBounties(rawBounties)
        const now = Date.now()
        cachedExportBountiesValue = compacted
        exportBountiesSavedAtMs = now
        try {
          window.localStorage.setItem(
            EXPORT_BOUNTIES_CACHE_STORAGE_KEY,
            JSON.stringify({ data: compacted, savedAt: now }),
          )
        } catch {
          // 忽略本地缓存写入受限
        }
        exportBountiesListeners.forEach((listener) => listener(compacted))
        return compacted
      })
      .catch((err) => {
        exportBountiesPromise = null
        throw err
      })
  }
  return exportBountiesPromise
}

export function getExportChallengesCached(
  forceReload = false,
): Promise<ExportChallengesMap> {
  if (forceReload) {
    exportChallengesPromise = null
  }
  if (!exportChallengesPromise) {
    exportChallengesPromise = fetchJsonWithRetry<ExportChallengesMap>(
      API_ENDPOINTS.EXPORT_CHALLENGES,
      {
        timeoutMs: 20_000,
        retries: 2,
        retryDelaysMs: [1_000, 2_000],
        noStore: forceReload || isCacheStale(exportChallengesSavedAtMs),
      },
    )
      .then((rawChallenges) => {
        const compacted = compactExportChallenges(rawChallenges)
        const now = Date.now()
        cachedExportChallengesValue = compacted
        exportChallengesSavedAtMs = now
        try {
          window.localStorage.setItem(
            EXPORT_CHALLENGES_CACHE_STORAGE_KEY,
            JSON.stringify({ data: compacted, savedAt: now }),
          )
        } catch {
          // 忽略本地缓存写入受限
        }
        exportChallengesListeners.forEach((listener) => listener(compacted))
        return compacted
      })
      .catch((err) => {
        exportChallengesPromise = null
        throw err
      })
  }
  return exportChallengesPromise
}

export function getExportRewardsCached(
  forceReload = false,
): Promise<ExportRewardsMap> {
  if (forceReload) {
    exportRewardsPromise = null
  }
  if (!exportRewardsPromise) {
    exportRewardsPromise = fetchJsonWithRetry<unknown>(
      API_ENDPOINTS.EXPORT_REWARDS,
      {
        timeoutMs: 25_000,
        retries: 2,
        retryDelaysMs: [1_200, 2_400],
        noStore: forceReload || isCacheStale(exportRewardsSavedAtMs),
      },
    )
      .then((rawRewards) => {
        const compacted = compactExportRewards(rawRewards)
        const now = Date.now()
        cachedExportRewardsValue = compacted
        exportRewardsSavedAtMs = now
        try {
          window.localStorage.setItem(
            EXPORT_REWARDS_CACHE_STORAGE_KEY,
            JSON.stringify({ data: compacted, savedAt: now }),
          )
        } catch {
          // 忽略本地缓存写入受限
        }
        updateDataSourceHealth('rewards', {
          status: 'ok',
          usingCacheOrFallback: false,
          error: null,
          updatedAtMs: now,
        })
        exportRewardsListeners.forEach((listener) => listener(compacted))
        return compacted
      })
      .catch((err) => {
        exportRewardsPromise = null
        const hasStoredCache = Boolean(
          cachedExportRewardsValue ?? getStoredExportRewards(),
        )
        updateDataSourceHealth('rewards', {
          status: hasStoredCache ? 'stale' : 'fallback',
          usingCacheOrFallback: true,
          error: formatErrorMessage(err, '赏金奖励池字典拉取失败'),
          updatedAtMs: exportRewardsSavedAtMs,
        })
        throw err
      })
  }
  return exportRewardsPromise
}

export function getStoredArbysSchedule(): ParsedArbysSchedule | null {
  const cachedText = readStoredScheduleText(ARBYS_CACHE_STORAGE_KEY)
  if (!cachedText) return null
  try {
    return parseArbysText(cachedText)
  } catch {
    return null
  }
}

export function getStoredIncursionsSchedule(): ParsedIncursionsSchedule | null {
  const cachedText = readStoredScheduleText(INCURSIONS_CACHE_STORAGE_KEY)
  if (!cachedText) return null
  try {
    return parseIncursionsText(cachedText)
  } catch {
    return null
  }
}

export function getArbysScheduleCached(forceReload = false): Promise<ParsedArbysSchedule> {
  if (forceReload) {
    arbysSchedulePromise = null
  }
  if (!arbysSchedulePromise) {
    arbysSchedulePromise = fetchTextWithRetry(API_ENDPOINTS.ARBYS_SCHEDULE, {
      timeoutMs: SCHEDULE_TIMEOUT_MS,
      retries: SCHEDULE_RETRIES,
      retryDelayMs: SCHEDULE_RETRY_DELAY_MS,
      noStore: forceReload,
    })
      .then((rawText) => {
        const parsed = parseArbysText(rawText)
        writeStoredScheduleText(ARBYS_CACHE_STORAGE_KEY, rawText)
        return parsed
      })
      .catch((err) => {
        arbysSchedulePromise = null
        throw err
      })
  }
  return arbysSchedulePromise
}

export function getIncursionsScheduleCached(
  forceReload = false,
): Promise<ParsedIncursionsSchedule> {
  if (forceReload) {
    incursionsSchedulePromise = null
  }
  if (!incursionsSchedulePromise) {
    incursionsSchedulePromise = fetchTextWithRetry(
      API_ENDPOINTS.INCURSIONS_SCHEDULE,
      {
        timeoutMs: SCHEDULE_TIMEOUT_MS,
        retries: SCHEDULE_RETRIES,
        retryDelayMs: SCHEDULE_RETRY_DELAY_MS,
        noStore: forceReload,
      },
    )
      .then((rawText) => {
        const parsed = parseIncursionsText(rawText)
        writeStoredScheduleText(INCURSIONS_CACHE_STORAGE_KEY, rawText)
        return parsed
      })
      .catch((err) => {
        incursionsSchedulePromise = null
        throw err
      })
  }
  return incursionsSchedulePromise
}

const VALID_ORACLE_ARBITRATION_NODE_RE =
  /^(?:SolNode|SettlementNode|CrewBattleNode|TauNode)\d+$/

/**
 * 校验 oracle/arbitration 返回文本是否为合法节点 ID，防止 Cloudflare 200 HTML 错误页污染状态
 */
export function parseValidOracleArbitrationNode(rawText: string): string | null {
  const nodeId = rawText.trim()
  if (!nodeId || !VALID_ORACLE_ARBITRATION_NODE_RE.test(nodeId)) {
    return null
  }
  return nodeId
}

/**
 * 仅在 arbys.txt 排期表未覆盖当前整点时作为轻量文本兜底
 */
export async function fetchOracleArbitrationFallback(): Promise<string | null> {
  try {
    const text = await fetchTextWithTimeout(API_ENDPOINTS.ORACLE_ARBITRATION, {
      timeoutMs: 8_000,
      noStore: true,
    })
    return parseValidOracleArbitrationNode(text)
  } catch {
    return null
  }
}

type BaroExportTableName =
  | 'ExportUpgrades.json'
  | 'ExportWeapons.json'
  | 'ExportCustoms.json'
  | 'ExportResources.json'
  | 'ExportRelics.json'
  | 'ExportArcanes.json'
  | 'ExportGear.json'
  | 'ExportSentinels.json'
  | 'ExportFlavour.json'
  | 'ExportKeys.json'
  | 'ExportWarframes.json'
  | 'ExportBundles.json'
  | 'ExportDrones.json'
  | 'ExportRecipes.json'

type ExportIndexMap = Map<string, RawBrowseItemData>

const baroExportIndexPromises = new Map<
  BaroExportTableName,
  Promise<ExportIndexMap>
>()

const RELIC_ERA_ZH_MAP: Record<string, string> = {
  Lith: '古纪',
  Meso: '前纪',
  Neo: '中纪',
  Axi: '后纪',
  Requiem: '安魂',
  Omnia: '全能',
}

const RELIC_TIER_PATH_ZH_MAP: Record<string, string> = {
  T1: '古纪',
  T2: '前纪',
  T3: '中纪',
  T4: '后纪',
  T5: '安魂',
  T6: '全能',
}

const VALID_BARO_CATEGORIES: ReadonlySet<string> = new Set<BaroItemCategory>([
  'mod',
  'weapon',
  'utility',
  'cosmetic',
])

let cachedLowerZhDictSource: ZhDictMap | null = null
let cachedLowerZhDictMap: Map<string, string> | null = null

function getLowerZhDictMap(zhDict: ZhDictMap | null): Map<string, string> | null {
  if (!zhDict) return null
  if (zhDict === cachedLowerZhDictSource && cachedLowerZhDictMap) {
    return cachedLowerZhDictMap
  }
  const map = new Map<string, string>()
  for (const [k, v] of Object.entries(zhDict)) {
    if (typeof v === 'string' && v.trim()) {
      map.set(k.toLowerCase(), v.trim())
    }
  }
  cachedLowerZhDictSource = zhDict
  cachedLowerZhDictMap = map
  return map
}

function lookupZhDictValue(
  zhDict: ZhDictMap | null,
  key: string | undefined | null,
): string | null {
  if (!zhDict || !key) return null
  const trimmed = key.trim()
  if (!trimmed) return null
  const direct = zhDict[trimmed]
  if (typeof direct === 'string' && direct.trim()) {
    return sanitizeGameMarkup(direct)
  }
  const lower = getLowerZhDictMap(zhDict)?.get(trimmed.toLowerCase())
  if (lower) {
    return sanitizeGameMarkup(lower)
  }
  return null
}

function stripStoreItemsPrefix(itemType: string): string {
  return itemType
    .trim()
    .replace(/^\/Lotus\/StoreItems\//i, '/Lotus/')
    .replace('/StoreItems/', '/')
}

function formatRelicNameFromMeta(
  era: string,
  category: string,
  zhDict: ZhDictMap | null,
): string {
  const eraLabel = RELIC_ERA_ZH_MAP[era] ?? era
  const relicTemplate = zhDict?.['/Lotus/Language/Relics/VoidProjectionName']
  const formatted = relicTemplate
    ? relicTemplate
        .split('|ERA|')
        .join(eraLabel)
        .split('|CATEGORY|')
        .join(category)
    : `${eraLabel} ${category} 遗物`
  return sanitizeGameMarkup(formatted)
}

function formatRelicFallbackFromPath(normPath: string): string | null {
  if (!normPath.includes('/Projections/')) return null
  const seg = normPath.split('/').pop() ?? ''
  const match = seg.match(/^(T[1-6])VoidProjection/i)
  if (!match) return '虚空遗物'
  const era = RELIC_TIER_PATH_ZH_MAP[match[1].toUpperCase()] ?? '虚空'
  return `${era}遗物`
}

function matchHighPriorityBaroSpecialName(itemType: string): string | null {
  if (/barosurplus|voidsurplus/i.test(itemType)) {
    return '虚空余剩箱'
  }
  return null
}

function matchFallbackBaroSpecialName(itemType: string): string | null {
  const lower = itemType.toLowerCase()
  if (lower.includes('sandsofinaros') || lower.includes('inarosquestkey')) {
    return '沙海遗踪蓝图'
  }
  if (lower.includes('resourcedropchancebooster')) return '资源掉落几率加成'
  if (lower.includes('moddropchancebooster')) return 'Mod 掉落几率加成'
  if (lower.includes('resourcebooster')) return '资源数量加成'
  if (lower.includes('affinitybooster')) return '经验值加成'
  if (lower.includes('creditbooster')) return '现金加成'
  return null
}

function buildNormalizedPathCandidates(itemType: string): string[] {
  const raw = itemType.trim()
  if (!raw) return []
  const stripLeadingStore = raw.replace(/^\/Lotus\/StoreItems\//i, '/Lotus/')
  const stripAnyStore = raw.replace(/\/StoreItems\//i, '/')
  return Array.from(new Set([raw, stripLeadingStore, stripAnyStore]))
}

function selectBaroExportTablesForPath(itemType: string): BaroExportTableName[] {
  const norm = stripStoreItemsPrefix(itemType)
  const lower = norm.toLowerCase()
  const tables: BaroExportTableName[] = []
  const add = (...names: BaroExportTableName[]) => {
    for (const name of names) {
      if (!tables.includes(name)) tables.push(name)
    }
  }

  if (lower.includes('blueprint')) {
    add('ExportRecipes.json')
  }

  if (lower.includes('/cosmeticenhancers/')) {
    add('ExportArcanes.json', 'ExportUpgrades.json')
  } else if (lower.includes('/upgrades/mods/') || lower.includes('/mods/')) {
    add('ExportUpgrades.json')
  }

  if (lower.includes('/projections/')) {
    add('ExportRelics.json')
  }

  if (lower.includes('/keys/')) {
    add('ExportKeys.json', 'ExportRecipes.json', 'ExportResources.json')
  }

  const isCosmeticSubpath =
    lower.includes('/skins/') ||
    lower.includes('/attachments/') ||
    lower.includes('/helmets/') ||
    lower.includes('/syandanas/') ||
    lower.includes('/scarves/') ||
    lower.includes('/armor/') ||
    lower.includes('/sigils/') ||
    lower.includes('/ephemera/') ||
    lower.includes('/effects/') ||
    lower.includes('/sugatras/') ||
    lower.includes('/sentinelaccessories/') ||
    lower.includes('/accessories/') ||
    lower.includes('/operator/') ||
    lower.includes('/clan/') ||
    lower.includes('/moapet/')

  if (lower.includes('/sentinels/') && !isCosmeticSubpath) {
    add('ExportSentinels.json', 'ExportWeapons.json', 'ExportCustoms.json')
  } else if (
    (lower.includes('/weapons/') || lower.includes('/archwing/')) &&
    !isCosmeticSubpath
  ) {
    add('ExportWeapons.json', 'ExportWarframes.json', 'ExportCustoms.json')
  }

  if (
    lower.includes('/restoratives/') ||
    lower.includes('/consumable') ||
    lower.includes('/gear/') ||
    lower.includes('/beacon')
  ) {
    add('ExportGear.json', 'ExportResources.json')
  }

  if (lower.includes('/drones/')) {
    add('ExportDrones.json', 'ExportResources.json')
  }

  if (
    lower.includes('/shipdecos/') ||
    lower.includes('/decorations/') ||
    lower.includes('/plushies/') ||
    lower.includes('/songitems/') ||
    lower.includes('/miscitems/') ||
    lower.includes('/resources/') ||
    lower.includes('/boosters/') ||
    lower.includes('/packages/') ||
    lower.includes('/photobooth')
  ) {
    add('ExportResources.json', 'ExportFlavour.json', 'ExportBundles.json', 'ExportGear.json')
  }

  if (
    lower.includes('/avatarimages/') ||
    lower.includes('/glyphs/') ||
    lower.includes('/colorpickers/') ||
    lower.includes('/emotes/') ||
    lower.includes('/music/') ||
    lower.includes('/flavour/') ||
    lower.includes('/scenes/') ||
    lower.includes('/noggles/')
  ) {
    add('ExportFlavour.json', 'ExportResources.json', 'ExportCustoms.json')
  }

  if (isCosmeticSubpath) {
    add('ExportCustoms.json', 'ExportFlavour.json')
  }

  if (tables.length === 0) {
    add(
      'ExportCustoms.json',
      'ExportResources.json',
      'ExportFlavour.json',
      'ExportBundles.json',
    )
  }

  return tables
}

function compactExportIndexTable(raw: unknown): ExportIndexMap {
  const index: ExportIndexMap = new Map()
  if (!raw || typeof raw !== 'object') return index

  const recordEntry = (keyHint: string | undefined, value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return
    const rec = value as Record<string, unknown>
    const uniqueName =
      typeof rec.uniqueName === 'string' && rec.uniqueName
        ? rec.uniqueName
        : keyHint
    if (!uniqueName) return

    const item: RawBrowseItemData = {}
    if (typeof rec.name === 'string' && rec.name) item.name = rec.name
    if (typeof rec.resultType === 'string' && rec.resultType) {
      item.resultType = rec.resultType
    }
    if (typeof rec.category === 'string' && rec.category) {
      item.category = rec.category
    }
    if (typeof rec.era === 'string' && rec.era) item.era = rec.era

    if (!item.name && !item.resultType && !(item.category && item.era)) return

    for (const cand of buildNormalizedPathCandidates(uniqueName)) {
      index.set(cand.toLowerCase(), item)
    }
  }

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      recordEntry(undefined, entry)
    }
    return index
  }

  const obj = raw as Record<string, unknown>
  for (const [key, val] of Object.entries(obj)) {
    if (Array.isArray(val)) {
      for (const entry of val) {
        recordEntry(undefined, entry)
      }
    } else {
      recordEntry(key, val)
    }
  }
  return index
}

function getBaroExportIndexCached(
  tableName: BaroExportTableName,
): Promise<ExportIndexMap> {
  let cached = baroExportIndexPromises.get(tableName)
  if (!cached) {
    cached = fetchJsonWithRetry<unknown>(
      `${API_ENDPOINTS.EXPORT_PLUS_PREFIX}/${tableName}`,
      {
        timeoutMs: 30_000,
        retries: 1,
        retryDelaysMs: [1_500],
      },
    )
      .then((raw) => compactExportIndexTable(raw))
      .catch((err) => {
        baroExportIndexPromises.delete(tableName)
        throw err
      })
    baroExportIndexPromises.set(tableName, cached)
  }
  return cached
}

function lookupInExportIndices(
  itemType: string,
  tables: readonly ExportIndexMap[],
): RawBrowseItemData | null {
  const candidates = buildNormalizedPathCandidates(itemType).map((c) =>
    c.toLowerCase(),
  )
  for (const table of tables) {
    for (const cand of candidates) {
      const hit = table.get(cand)
      if (hit) return hit
    }
  }
  return null
}

/**
 * 同步读取本地虚空商人商品官方简中译名精简缓存（Stale-While-Revalidate，超 7 天不丢弃旧缓存），
 * 并自动清理旧版 v1 脏缓存。
 */
export function getStoredBaroItemNames(): Record<string, string> {
  if (cachedBaroItemNames) return cachedBaroItemNames
  try {
    window.localStorage.removeItem(LEGACY_BARO_NAMES_CACHE_STORAGE_KEY)
    const raw = window.localStorage.getItem(BARO_NAMES_CACHE_STORAGE_KEY)
    if (!raw) {
      cachedBaroItemNames = {}
      return cachedBaroItemNames
    }
    const parsed = JSON.parse(raw) as {
      data?: unknown
      savedAt?: unknown
    } | null
    if (!parsed || typeof parsed !== 'object') {
      cachedBaroItemNames = {}
      return cachedBaroItemNames
    }
    const result: Record<string, string> = {}
    if (parsed.data && typeof parsed.data === 'object') {
      for (const [k, v] of Object.entries(
        parsed.data as Record<string, unknown>,
      )) {
        if (
          typeof v === 'string' &&
          v.trim() &&
          !v.includes('/Lotus/') &&
          !v.includes('高阶')
        ) {
          const clean = sanitizeGameMarkup(v)
          if (clean) {
            result[k] = clean
            resolvedItemNameCache.set(k, clean)
          }
        }
      }
    }
    cachedBaroItemNames = result
    return result
  } catch {
    cachedBaroItemNames = {}
    return cachedBaroItemNames
  }
}

function writeStoredBaroItemNames(data: Record<string, string>): void {
  cachedBaroItemNames = data
  try {
    window.localStorage.setItem(
      BARO_NAMES_CACHE_STORAGE_KEY,
      JSON.stringify({ data, savedAt: Date.now() }),
    )
  } catch {
    // 忽略本地缓存写入受限
  }
}

/**
 * 读取上期虚空商人到访货单本地存档（wf-status-hub-baro-last-manifest-v1），用于离开态离线回看
 */
export function getStoredBaroLastManifest(): BaroLastManifestSnapshot | null {
  try {
    const raw = window.localStorage.getItem(BARO_LAST_MANIFEST_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<BaroLastManifestSnapshot> | null
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
      return null
    }
    const items: VoidTraderItem[] = []
    for (const entry of parsed.items) {
      if (!entry || typeof entry !== 'object') continue
      const rec = entry as Partial<VoidTraderItem>
      const itemType =
        typeof rec.itemType === 'string'
          ? rec.itemType
          : typeof rec.rawItemType === 'string'
            ? rec.rawItemType
            : ''
      const name = typeof rec.name === 'string' ? rec.name.trim() : ''
      if (!name) continue
      const category: BaroItemCategory =
        typeof rec.category === 'string' && VALID_BARO_CATEGORIES.has(rec.category)
          ? (rec.category as BaroItemCategory)
          : 'cosmetic'
      items.push({
        id:
          typeof rec.id === 'string' && rec.id
            ? rec.id
            : `${itemType || 'item'}-${items.length}`,
        itemType,
        rawItemType: itemType,
        name,
        category,
        ducats:
          typeof rec.ducats === 'number' && Number.isFinite(rec.ducats)
            ? rec.ducats
            : 0,
        credits:
          typeof rec.credits === 'number' && Number.isFinite(rec.credits)
            ? rec.credits
            : 0,
        isSpecialOffer: Boolean(rec.isSpecialOffer),
      })
    }
    if (items.length === 0) return null
    return {
      activationMs:
        typeof parsed.activationMs === 'number' &&
        Number.isFinite(parsed.activationMs)
          ? parsed.activationMs
          : null,
      expiryMs:
        typeof parsed.expiryMs === 'number' && Number.isFinite(parsed.expiryMs)
          ? parsed.expiryMs
          : null,
      location:
        typeof parsed.location === 'string' && parsed.location.trim()
          ? parsed.location.trim()
          : '未知中继站',
      savedAtMs:
        typeof parsed.savedAtMs === 'number' &&
        Number.isFinite(parsed.savedAtMs)
          ? parsed.savedAtMs
          : Date.now(),
      items,
    }
  } catch {
    return null
  }
}

function isConfirmedBaroManifestItem(
  item: VoidTraderItem,
  storedBaro: Readonly<Record<string, string>>,
): boolean {
  const name = item.name.trim()
  if (!name || name.includes('/Lotus/') || name.includes('高阶')) {
    return false
  }
  if (CJK_CHAR_RE.test(name)) {
    return true
  }
  const itemType = item.itemType || item.rawItemType || ''
  if (!itemType) return false
  const norm = stripStoreItemsPrefix(itemType)
  if (
    storedBaro[itemType] === name ||
    storedBaro[norm] === name ||
    resolvedItemNameCache.get(itemType) === name ||
    resolvedItemNameCache.get(norm) === name
  ) {
    return true
  }
  return false
}

export function shouldOverwriteBaroLastManifest(
  existing: BaroLastManifestSnapshot | null,
  incoming: BaroLastManifestSnapshot,
  storedBaro: Readonly<Record<string, string>> = {},
): boolean {
  if (!incoming || !Array.isArray(incoming.items) || incoming.items.length === 0) {
    return false
  }
  if (!existing || !Array.isArray(existing.items) || existing.items.length === 0) {
    return true
  }

  let incomingConfirmed = 0
  for (const item of incoming.items) {
    if (isConfirmedBaroManifestItem(item, storedBaro)) {
      incomingConfirmed += 1
    }
  }
  // 全部商品译名均已确认时无条件允许覆盖写入
  if (incomingConfirmed === incoming.items.length) {
    return true
  }

  let existingConfirmed = 0
  for (const item of existing.items) {
    if (isConfirmedBaroManifestItem(item, storedBaro)) {
      existingConfirmed += 1
    }
  }

  const incomingRatio = incomingConfirmed / incoming.items.length
  const existingRatio = existingConfirmed / existing.items.length
  return incomingRatio >= existingRatio
}

/**
 * 静默存档最近一次非空虚空商人货单（wf-status-hub-baro-last-manifest-v1），
 * 加装防倒退保护：仅当商品译名均已确认或译名覆盖率不低于旧存档时，才覆盖写入。
 */
export function saveBaroLastManifest(snapshot: BaroLastManifestSnapshot): void {
  if (!snapshot || !Array.isArray(snapshot.items) || snapshot.items.length === 0) {
    return
  }
  const existing = getStoredBaroLastManifest()
  const storedBaro = getStoredBaroItemNames()
  if (!shouldOverwriteBaroLastManifest(existing, snapshot, storedBaro)) {
    return
  }
  try {
    window.localStorage.setItem(
      BARO_LAST_MANIFEST_STORAGE_KEY,
      JSON.stringify(snapshot),
    )
  } catch {
    // 忽略隐私模式或配额超限
  }
}

function getSingleBrowseItemData(uniqueName: string): Promise<RawBrowseItemData> {
  const normalizedPath = stripStoreItemsPrefix(uniqueName)
  let cached = itemDataPromiseCache.get(normalizedPath)
  if (!cached) {
    cached = fetchJsonWithTimeout<RawBrowseItemData>(
      `${API_ENDPOINTS.BROWSE_WF_PREFIX}${normalizedPath}`,
      { timeoutMs: 8_000 },
    ).catch((err) => {
      itemDataPromiseCache.delete(normalizedPath)
      throw err
    })
    itemDataPromiseCache.set(normalizedPath, cached)
  }
  return cached
}

function resolveNameFromBrowseMeta(
  itemData: RawBrowseItemData,
  zhDict: ZhDictMap | null,
): { name: string; confirmed: boolean } | null {
  if (itemData.category && itemData.era) {
    return {
      name: formatRelicNameFromMeta(itemData.era, itemData.category, zhDict),
      confirmed: true,
    }
  }
  if (itemData.name) {
    const translated = lookupZhDictValue(zhDict, itemData.name)
    if (translated && !translated.includes('/Lotus/')) {
      return { name: translated, confirmed: true }
    }
    if (!itemData.name.includes('/Lotus/')) {
      return { name: sanitizeGameMarkup(itemData.name), confirmed: false }
    }
  }
  return null
}

function tryResolveLocalItemName(
  uniqueName: string,
  zhDict: ZhDictMap | null,
  storedBaro: Readonly<Record<string, string>>,
  storedRewards: Readonly<Record<string, string>>,
): string | null {
  const specialHit = matchHighPriorityBaroSpecialName(uniqueName)
  if (specialHit) return specialHit

  const norm = stripStoreItemsPrefix(uniqueName)

  const baroHit = storedBaro[uniqueName] ?? storedBaro[norm]
  if (baroHit && !baroHit.includes('/Lotus/')) return baroHit

  const memHit =
    resolvedItemNameCache.get(uniqueName) ?? resolvedItemNameCache.get(norm)
  if (memHit && !memHit.includes('/Lotus/')) return memHit

  const rewardHit = storedRewards[uniqueName] ?? storedRewards[norm]
  if (rewardHit && !rewardHit.includes('/Lotus/')) return rewardHit

  const directDict =
    lookupZhDictValue(zhDict, uniqueName) ?? lookupZhDictValue(zhDict, norm)
  if (directDict && !directDict.includes('/Lotus/')) return directDict

  const catalogEntry = BOUNTY_REWARD_CATALOG[norm]
  if (catalogEntry) {
    const base =
      (catalogEntry.langKey && lookupZhDictValue(zhDict, catalogEntry.langKey)) ||
      catalogEntry.fallback
    const cleanBase = sanitizeGameMarkup(base) || catalogEntry.fallback
    if (catalogEntry.isBlueprint && !cleanBase.includes('蓝图')) {
      const bpTemplate = zhDict?.['/Lotus/Language/Items/BlueprintAndItem']
      return bpTemplate
        ? sanitizeGameMarkup(bpTemplate.split('|ITEM|').join(cleanBase))
        : `${cleanBase} 蓝图`
    }
    return cleanBase
  }

  return null
}

async function resolveSingleItemName(
  uniqueName: string,
  zhDict: ZhDictMap | null,
  loadedIndices: readonly ExportIndexMap[] = [],
  depth = 0,
): Promise<{ name: string; confirmed: boolean }> {
  const storedBaro = getStoredBaroItemNames()
  const storedRewards = getStoredRewardItemNames()
  const localHit = tryResolveLocalItemName(
    uniqueName,
    zhDict,
    storedBaro,
    storedRewards,
  )
  if (localHit) {
    resolvedItemNameCache.set(uniqueName, localHit)
    return { name: localHit, confirmed: true }
  }

  const indexHit =
    loadedIndices.length > 0
      ? lookupInExportIndices(uniqueName, loadedIndices)
      : null

  const resolveItemData = async (
    itemData: RawBrowseItemData,
  ): Promise<{ name: string; confirmed: boolean } | null> => {
    if (itemData.resultType && depth < 2) {
      let resultIndices = loadedIndices
      if (!lookupInExportIndices(itemData.resultType, loadedIndices)) {
        const extraTables = selectBaroExportTablesForPath(itemData.resultType)
        const extraRes = await Promise.allSettled(
          extraTables.map((t) => getBaroExportIndexCached(t)),
        )
        const extraLoaded: ExportIndexMap[] = []
        for (const r of extraRes) {
          if (r.status === 'fulfilled' && r.value.size > 0) {
            extraLoaded.push(r.value)
          }
        }
        if (extraLoaded.length > 0) {
          resultIndices = [...loadedIndices, ...extraLoaded]
        }
      }
      const resultResolved = await resolveSingleItemName(
        itemData.resultType,
        zhDict,
        resultIndices,
        depth + 1,
      )
      const bpTemplate = zhDict?.['/Lotus/Language/Items/BlueprintAndItem']
      const fullName = bpTemplate
        ? sanitizeGameMarkup(
            bpTemplate.split('|ITEM|').join(resultResolved.name),
          )
        : `${resultResolved.name} 蓝图`
      if (resultResolved.confirmed) {
        return { name: fullName, confirmed: true }
      }
    }
    return resolveNameFromBrowseMeta(itemData, zhDict)
  }

  if (indexHit) {
    const fromIndex = await resolveItemData(indexHit)
    if (fromIndex) {
      if (fromIndex.confirmed) {
        resolvedItemNameCache.set(uniqueName, fromIndex.name)
      }
      return fromIndex
    }
  }

  try {
    const itemData = await getSingleBrowseItemData(uniqueName)
    const fromSingle = await resolveItemData(itemData)
    if (fromSingle) {
      if (fromSingle.confirmed) {
        resolvedItemNameCache.set(uniqueName, fromSingle.name)
      }
      return fromSingle
    }
  } catch {
    // 单个物品元数据未命中时不抛出异常，走下方可读化兜底
  }

  const norm = stripStoreItemsPrefix(uniqueName)
  const specialFallback =
    matchFallbackBaroSpecialName(uniqueName) ??
    formatRelicFallbackFromPath(norm)
  if (specialFallback) {
    return { name: specialFallback, confirmed: false }
  }

  const fallback = humanizeItemTypeFallback(uniqueName)
  return { name: fallback, confirmed: false }
}

interface DetailedItemNameResult {
  name: string
  confirmed: boolean
}

async function resolveManifestItemNamesDetailed(
  itemTypes: string[],
  zhDict: ZhDictMap | null,
  options?: { persistToBaroCache?: boolean },
): Promise<Record<string, DetailedItemNameResult>> {
  const persistToBaroCache = options?.persistToBaroCache ?? true
  const uniqueTypes = Array.from(new Set(itemTypes.filter(Boolean)))
  const result: Record<string, DetailedItemNameResult> = {}
  if (uniqueTypes.length === 0) return result

  // 确保官方简中词典就绪，避免在 dict.zh.json 尚未完成前误走英文兜底
  const effectiveDict =
    zhDict ?? cachedZhDictValue ?? (await getZhDictCached().catch(() => null))

  const storedBaro = getStoredBaroItemNames()
  const storedRewards = getStoredRewardItemNames()
  const nextStoredBaro = { ...storedBaro }
  let baroCacheChanged = false
  const unresolved: string[] = []

  for (const itemType of uniqueTypes) {
    const localHit = tryResolveLocalItemName(
      itemType,
      effectiveDict,
      storedBaro,
      storedRewards,
    )
    if (localHit) {
      result[itemType] = { name: localHit, confirmed: true }
      if (
        persistToBaroCache &&
        !localHit.includes('/Lotus/') &&
        nextStoredBaro[itemType] !== localHit
      ) {
        nextStoredBaro[itemType] = localHit
        baroCacheChanged = true
      }
    } else {
      unresolved.push(itemType)
    }
  }

  if (unresolved.length === 0) {
    if (persistToBaroCache && baroCacheChanged) {
      writeStoredBaroItemNames(nextStoredBaro)
    }
    return result
  }

  // 按需收集缺失条目实际涉及的 Export*.json 静态索引，Promise.allSettled 确保单表异常不拖垮其他表
  const neededTables = new Set<BaroExportTableName>()
  for (const itemType of unresolved) {
    for (const table of selectBaroExportTablesForPath(itemType)) {
      neededTables.add(table)
    }
  }

  const tableResults = await Promise.allSettled(
    Array.from(neededTables).map((tableName) =>
      getBaroExportIndexCached(tableName),
    ),
  )
  const loadedIndices: ExportIndexMap[] = []
  for (const res of tableResults) {
    if (res.status === 'fulfilled' && res.value.size > 0) {
      loadedIndices.push(res.value)
    }
  }

  const BATCH_SIZE = 6

  for (let i = 0; i < unresolved.length; i += BATCH_SIZE) {
    const batch = unresolved.slice(i, i + BATCH_SIZE)
    const resolvedBatch = await Promise.allSettled(
      batch.map((itemType) =>
        resolveSingleItemName(itemType, effectiveDict, loadedIndices),
      ),
    )
    batch.forEach((itemType, idx) => {
      const settled = resolvedBatch[idx]
      if (settled.status !== 'fulfilled') {
        result[itemType] = {
          name: humanizeItemTypeFallback(itemType),
          confirmed: false,
        }
        return
      }
      const { name, confirmed } = settled.value
      result[itemType] = { name, confirmed }
      if (
        persistToBaroCache &&
        confirmed &&
        name &&
        !name.includes('/Lotus/') &&
        nextStoredBaro[itemType] !== name
      ) {
        nextStoredBaro[itemType] = name
        baroCacheChanged = true
      }
    })
  }

  if (persistToBaroCache && baroCacheChanged) {
    writeStoredBaroItemNames(nextStoredBaro)
  }

  return result
}

/**
 * 多级批量解析虚空商人 Manifest 商品官方简中名称：
 * 1. 本地精简缓存（wf-status-hub-baro-names-v2）+ 已有静态表/词典；
 * 2. 等待 dict.zh.json 就绪后，按路径前缀按需轻量化拉取缺失的 browse.wf Export*.json 静态索引；
 * 3. 单物品元数据兜底与可读化清洗，绝不向用户裸露 /Lotus/... 路径，且严禁将英文兜底写入持久化缓存。
 */
export async function resolveManifestItemNames(
  itemTypes: string[],
  zhDict: ZhDictMap | null,
  options?: { persistToBaroCache?: boolean },
): Promise<Record<string, string>> {
  const detailed = await resolveManifestItemNamesDetailed(
    itemTypes,
    zhDict,
    options,
  )
  const result: Record<string, string> = {}
  for (const [k, entry] of Object.entries(detailed)) {
    result[k] = entry.name
  }
  return result
}

/**
 * 批量按需解析未命中静态目录的赏金奖励项（如轮换 Prime 遗物或版本新增物品）：
 * 仅将 confirmed === true 且通过反投毒校验的官方简中名称写入 localStorage，
 * 严禁将上游断连/超时的泛化兜底名（如「古纪遗物」或英文路径）持久化污染缓存。
 */
export async function resolveBountyRewardItemNames(
  itemTypes: string[],
  zhDict: ZhDictMap | null,
): Promise<Record<string, string>> {
  const stored = getStoredRewardItemNames()
  const uniqueTypes = Array.from(new Set(itemTypes.filter(Boolean)))
  const pending = uniqueTypes.filter((t) => !stored[t] && !resolvedItemNameCache.has(t))
  if (pending.length === 0) {
    return { ...stored }
  }

  const detailed = await resolveManifestItemNamesDetailed(pending, zhDict, {
    persistToBaroCache: false,
  })
  const merged = { ...stored }
  let changed = false
  for (const [k, entry] of Object.entries(detailed)) {
    if (
      entry.confirmed &&
      entry.name &&
      !isPoisonedRewardItemName(k, entry.name) &&
      merged[k] !== entry.name
    ) {
      merged[k] = entry.name
      changed = true
    }
  }
  if (changed) {
    cachedDynamicRewardNames = merged
    try {
      window.localStorage.setItem(
        REWARD_ITEM_NAMES_CACHE_STORAGE_KEY,
        JSON.stringify({ data: merged, savedAt: Date.now() }),
      )
    } catch {
      // 忽略本地缓存写入受限
    }
  }
  return merged
}
