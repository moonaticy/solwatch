/**
 * 信条（艾尔戈·格拉斯）与终幕（埃莉诺）实时商店拉取、结构校验与本地缓存服务
 *
 * 设计要点：
 * 1. 单一 JSON 源：/api/vendor-rotation/{tenet,coda}.json（超时 20s），严格结构校验；
 * 2. 本地持久化缓存键采用 wf-status-hub-vendor-{vendor}-cache-v1，天然接入 safeLocalStorage 配额自救；
 * 3. 严禁高频轮询：未过 expires_at_ms 不重复发起网络请求；过期且上游未更新时保留旧数据并标记 isStale。
 */

import {
  normalizeValenceElement,
  resolveActiveCodaBatch,
  resolveCanonicalVendorWeaponKey,
  type CodaBatchId,
  type ValenceElementId,
  type VendorId,
} from '../../data/vendorWeapons'
import { isValidTimestampMs } from '../../utils/time'
import { API_ENDPOINTS, fetchJsonWithTimeout } from './endpoints'
import { getStoredZhDict, type ZhDictMap } from './staticCache'

export const VENDOR_CACHE_KEYS: Record<VendorId, string> = {
  tenet: 'wf-status-hub-vendor-tenet-cache-v1',
  coda: 'wf-status-hub-vendor-coda-cache-v1',
}

const REQUEST_TIMEOUT_MS = 20_000

export type VendorDataSource = 'primary'

export interface VendorRotationItem {
  /** 规范英文 Key（命中静态表时为标准英文名，否则为原始名） */
  key: string
  /** 原始接口中的名称 */
  rawName: string
  element: ValenceElementId
  /** 精确到 1 位小数的展示加成百分比（如 52.8） */
  percent1dp: number
  /** 原始加成浮点值（若有） */
  rawPercent: number
}

export interface VendorRotationSnapshot {
  vendor: VendorId
  source: VendorDataSource
  expiresAtMs: number
  generatedAtMs: number | null
  fetchedAtMs: number
  /** 仅终幕商店有效：当前实盘/推算在售批次 */
  codaBatch?: CodaBatchId
  items: VendorRotationItem[]
}

export interface VendorFetchResult {
  snapshot: VendorRotationSnapshot | null
  /** true 表示当前数据已超过 expiresAtMs（或回退到历史缓存），界面应给出克制的「手动更新」提示 */
  isStale: boolean
  /** 仅在无任何可用数据（含缓存）时返回错误原因 */
  error: string | null
}

function roundTo1dp(val: number): number {
  return Math.round(val * 10) / 10
}

function parseOptionalIsoMs(raw: unknown): number | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const ms = Date.parse(raw)
  return isValidTimestampMs(ms) ? Math.trunc(ms) : null
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val)
}

/**
 * 校验并解析 JSON 源（tenet.json / coda.json）
 */
function parsePrimaryPayload(
  raw: unknown,
  expectedVendor: VendorId,
  nowMs: number,
): VendorRotationSnapshot | null {
  if (!isPlainRecord(raw)) return null
  if (raw.schema !== 1) return null
  if (raw.kind !== 'rotation') return null
  if (raw.vendor !== expectedVendor) return null

  const expiresAtMs =
    typeof raw.expires_at_ms === 'number' && isValidTimestampMs(raw.expires_at_ms)
      ? Math.trunc(raw.expires_at_ms)
      : null
  if (!expiresAtMs) return null

  if (!Array.isArray(raw.items)) return null
  if (raw.items.length < 1 || raw.items.length > 30) return null

  const seenKeys = new Set<string>()
  const items: VendorRotationItem[] = []

  for (const entry of raw.items) {
    if (!isPlainRecord(entry)) return null
    const rawName =
      typeof entry.display_name === 'string' ? entry.display_name.trim() : ''
    if (!rawName) return null

    const element = normalizeValenceElement(entry.element)
    if (!element) return null

    const rawPercentVal =
      typeof entry.percent_1dp === 'number' && Number.isFinite(entry.percent_1dp)
        ? entry.percent_1dp
        : typeof entry.percent === 'number' && Number.isFinite(entry.percent)
          ? entry.percent
          : null

    if (rawPercentVal === null || rawPercentVal < 0 || rawPercentVal > 100) {
      return null
    }

    const key = resolveCanonicalVendorWeaponKey(expectedVendor, rawName)
    if (!key || seenKeys.has(key)) continue
    seenKeys.add(key)

    const preciseRaw =
      typeof entry.percent === 'number' &&
      Number.isFinite(entry.percent) &&
      entry.percent >= 0 &&
      entry.percent <= 100
        ? entry.percent
        : rawPercentVal

    items.push({
      key,
      rawName,
      element,
      percent1dp: roundTo1dp(rawPercentVal),
      rawPercent: preciseRaw,
    })
  }

  if (items.length < 1 || items.length > 30) return null

  const generatedAtMs = parseOptionalIsoMs(raw.generated_at)
  const snapshot: VendorRotationSnapshot = {
    vendor: expectedVendor,
    source: 'primary',
    expiresAtMs,
    generatedAtMs,
    fetchedAtMs: nowMs,
    items,
  }

  if (expectedVendor === 'coda') {
    snapshot.codaBatch = resolveActiveCodaBatch(
      items.map((item) => item.key),
      nowMs,
    )
  }

  return snapshot
}

/** 同步读取本地缓存（启动秒开，无需等待网络） */
export function readCachedVendorRotation(
  vendor: VendorId,
): VendorRotationSnapshot | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(VENDOR_CACHE_KEYS[vendor])
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<VendorRotationSnapshot> | null
    if (!parsed || typeof parsed !== 'object') return null
    if (parsed.vendor !== vendor) return null
    if (!isValidTimestampMs(parsed.expiresAtMs)) return null
    if (!Array.isArray(parsed.items) || parsed.items.length === 0) return null

    const validItems: VendorRotationItem[] = []
    for (const item of parsed.items) {
      if (!item || typeof item !== 'object') continue
      const el = normalizeValenceElement(item.element)
      if (!el || typeof item.key !== 'string' || !item.key.trim()) continue
      const p1 =
        typeof item.percent1dp === 'number' &&
        Number.isFinite(item.percent1dp) &&
        item.percent1dp >= 0 &&
        item.percent1dp <= 100
          ? roundTo1dp(item.percent1dp)
          : null
      if (p1 === null) continue
      validItems.push({
        key: item.key.trim(),
        rawName:
          typeof item.rawName === 'string' && item.rawName.trim()
            ? item.rawName.trim()
            : item.key.trim(),
        element: el,
        percent1dp: p1,
        rawPercent:
          typeof item.rawPercent === 'number' && Number.isFinite(item.rawPercent)
            ? item.rawPercent
            : p1,
      })
    }

    if (validItems.length === 0) return null

    return {
      vendor,
      source: 'primary',
      expiresAtMs: Math.trunc(parsed.expiresAtMs),
      generatedAtMs: isValidTimestampMs(parsed.generatedAtMs)
        ? Math.trunc(parsed.generatedAtMs)
        : null,
      fetchedAtMs: isValidTimestampMs(parsed.fetchedAtMs)
        ? Math.trunc(parsed.fetchedAtMs)
        : Date.now(),
      ...(vendor === 'coda'
        ? {
            codaBatch:
              parsed.codaBatch === 'A' || parsed.codaBatch === 'B'
                ? parsed.codaBatch
                : resolveActiveCodaBatch(
                    validItems.map((i) => i.key),
                    Date.now(),
                  ),
          }
        : {}),
      items: validItems,
    }
  } catch {
    return null
  }
}

const vendorRotationListeners = new Set<() => void>()

export function subscribeVendorRotationUpdated(listener: () => void): () => void {
  vendorRotationListeners.add(listener)
  return () => {
    vendorRotationListeners.delete(listener)
  }
}

function writeCachedVendorRotation(snapshot: VendorRotationSnapshot): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      VENDOR_CACHE_KEYS[snapshot.vendor],
      JSON.stringify(snapshot),
    )
  } catch {
    // 静默忽略隐私模式或浏览器配额受限
  }
  vendorRotationListeners.forEach((listener) => listener())
}

const inFlightRequests: Partial<Record<VendorId, Promise<VendorFetchResult>>> = {}

/**
 * 按需拉取指定商店（信条或终幕）最新轮换：
 * - 若本地缓存仍未过期且非强制刷新，直接 0 请求命中缓存；
 * - 否则请求首选 JSON 源；若请求失败或仍未更新，保留最新一份旧数据并标记 isStale = true。
 */
export function fetchVendorRotation(
  vendor: VendorId,
  options?: { forceNetwork?: boolean; nowMs?: number },
): Promise<VendorFetchResult> {
  const nowMs = options?.nowMs ?? Date.now()
  const cached = readCachedVendorRotation(vendor)

  if (!options?.forceNetwork && cached && cached.expiresAtMs > nowMs) {
    return Promise.resolve({
      snapshot: cached,
      isStale: false,
      error: null,
    })
  }

  const existing = inFlightRequests[vendor]
  if (existing) return existing

  const task = (async (): Promise<VendorFetchResult> => {
    let primarySnapshot: VendorRotationSnapshot | null = null
    let primaryError: string | null = null

    try {
      const endpoint =
        vendor === 'tenet' ? API_ENDPOINTS.VENDOR_TENET : API_ENDPOINTS.VENDOR_CODA
      const raw = await fetchJsonWithTimeout<unknown>(endpoint, {
        timeoutMs: REQUEST_TIMEOUT_MS,
        noStore: true,
      })
      const parsed = parsePrimaryPayload(raw, vendor, nowMs)
      if (parsed) {
        primarySnapshot = parsed
      } else {
        primaryError = '商店轮换数据校验未通过'
      }
    } catch (err) {
      primaryError = err instanceof Error ? err.message : '商店轮换源请求失败'
    }

    // 首选源拿到未过期有效数据，立即落盘并返回
    if (primarySnapshot && primarySnapshot.expiresAtMs > nowMs) {
      writeCachedVendorRotation(primarySnapshot)
      return {
        snapshot: primarySnapshot,
        isStale: false,
        error: null,
      }
    }

    // 未拿到新一轮数据：挑最新的一份有效旧数据保底展示并标记 isStale
    const candidates = [primarySnapshot, cached].filter(
      (s): s is VendorRotationSnapshot => Boolean(s),
    )

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        if (b.expiresAtMs !== a.expiresAtMs) return b.expiresAtMs - a.expiresAtMs
        return (b.generatedAtMs ?? 0) - (a.generatedAtMs ?? 0)
      })
      const best = candidates[0]
      writeCachedVendorRotation(best)
      return {
        snapshot: best,
        isStale: best.expiresAtMs <= nowMs,
        error: null,
      }
    }

    return {
      snapshot: null,
      isStale: false,
      error: primaryError ?? '暂时无法获取商店轮换数据',
    }
  })().finally(() => {
    delete inFlightRequests[vendor]
  })

  inFlightRequests[vendor] = task
  return task
}

/**
 * 未知武器（未来游戏新增信条/终幕武器）的 ExportWeapons.json + dict.zh.json 轻量化按需补全：
 * 仅在当前商店出现静态映射表未收录的武器名时才按需触发，常态 0 额外请求。
 */
let exportWeaponsNameLookupPromise: Promise<Map<string, string>> | null = null

function normalizeTokenForExportLookup(raw: string): string {
  const seg = raw.includes('/') ? (raw.split('/').pop() ?? raw) : raw
  return seg.trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
}

async function getExportWeaponsNameLookup(): Promise<Map<string, string>> {
  if (!exportWeaponsNameLookupPromise) {
    exportWeaponsNameLookupPromise = fetchJsonWithTimeout<
      Record<string, { name?: string }>
    >(`${API_ENDPOINTS.EXPORT_PLUS_PREFIX}/ExportWeapons.json`, {
      timeoutMs: REQUEST_TIMEOUT_MS,
    })
      .then((rawWeapons) => {
        const map = new Map<string, string>()
        if (rawWeapons && typeof rawWeapons === 'object') {
          for (const [path, meta] of Object.entries(rawWeapons)) {
            if (!meta || typeof meta.name !== 'string' || !meta.name) continue
            const seg = path.split('/').pop() ?? ''
            if (seg) {
              map.set(normalizeTokenForExportLookup(seg), meta.name)
            }
          }
        }
        return map
      })
      .catch(() => {
        exportWeaponsNameLookupPromise = null
        return new Map<string, string>()
      })
  }
  return exportWeaponsNameLookupPromise
}

export async function resolveUnknownVendorWeaponNames(
  unknownRawNames: readonly string[],
  zhDictOverride?: ZhDictMap | null,
): Promise<Record<string, string>> {
  if (unknownRawNames.length === 0) return {}
  const dict = zhDictOverride ?? getStoredZhDict()
  if (!dict) return {}

  const lookup = await getExportWeaponsNameLookup()
  if (lookup.size === 0) return {}

  const resolved: Record<string, string> = {}
  for (const rawName of unknownRawNames) {
    const token = normalizeTokenForExportLookup(rawName)
    const nameKey = lookup.get(token)
    if (!nameKey) continue
    const zhName = dict[nameKey]?.trim()
    if (zhName) {
      resolved[rawName] = zhName
    }
  }
  return resolved
}
