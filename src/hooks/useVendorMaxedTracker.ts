/**
 * 信条与终幕武器永久「已满 60%」图鉴追踪 Hook（模块级 useSyncExternalStore 0ms 共享源）
 *
 * - 独立持久化键名：wf-status-hub-vendor-maxed-v1（经 safeLocalStorage 写入，永不随 4 天轮换重置）
 * - 支持跨标签页 storage 自动同步，主卡与图鉴弹窗 0ms 实时联动；
 * - 对齐 useCircuitTracker 模式，支持 MoonronaBackupV1 备份的导出与 merge / replace 热导入。
 */

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import {
  resolveCanonicalVendorWeaponKey,
  type VendorId,
} from '../data/vendorWeapons'
import { safeLocalStorage } from '../store/safeStorage'

export const VENDOR_MAXED_STORAGE_KEY = 'wf-status-hub-vendor-maxed-v1'

interface StoredVendorMaxed {
  tenet: readonly string[]
  coda: readonly string[]
}

export interface VendorMaxedPayload {
  tenet: readonly string[]
  coda: readonly string[]
}

export type VendorMaxedImportMode = 'merge' | 'replace'

function sanitizeWeaponKeyList(vendor: VendorId, raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const canonical = resolveCanonicalVendorWeaponKey(vendor, item)
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical)
      result.push(canonical)
    }
  }
  return result
}

function readStoredVendorMaxed(): StoredVendorMaxed {
  if (typeof window === 'undefined') {
    return { tenet: [], coda: [] }
  }
  try {
    const raw = safeLocalStorage.getItem(VENDOR_MAXED_STORAGE_KEY)
    if (typeof raw !== 'string' || !raw) return { tenet: [], coda: [] }
    const parsed = JSON.parse(raw) as Partial<StoredVendorMaxed> | null
    if (!parsed || typeof parsed !== 'object') {
      return { tenet: [], coda: [] }
    }
    return {
      tenet: sanitizeWeaponKeyList('tenet', parsed.tenet),
      coda: sanitizeWeaponKeyList('coda', parsed.coda),
    }
  } catch {
    return { tenet: [], coda: [] }
  }
}

function persistVendorMaxed(payload: StoredVendorMaxed): void {
  if (typeof window === 'undefined') return
  try {
    safeLocalStorage.setItem(VENDOR_MAXED_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // 静默忽略隐私模式或配额异常
  }
}

// ==================== 模块级 0ms 共享状态源 ====================

let maxedSnapshot: StoredVendorMaxed = readStoredVendorMaxed()
const maxedListeners = new Set<() => void>()
let storageListenerAttached = false

function notifyMaxedListeners(): void {
  maxedListeners.forEach((listener) => listener())
}

function ensureCrossTabStorageListener(): void {
  if (storageListenerAttached || typeof window === 'undefined') return
  storageListenerAttached = true
  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key === VENDOR_MAXED_STORAGE_KEY) {
      maxedSnapshot = readStoredVendorMaxed()
      notifyMaxedListeners()
    }
  })
}

function subscribeMaxed(listener: () => void): () => void {
  ensureCrossTabStorageListener()
  maxedListeners.add(listener)
  return () => {
    maxedListeners.delete(listener)
  }
}

function getMaxedSnapshot(): StoredVendorMaxed {
  return maxedSnapshot
}

function setMaxedSnapshot(next: StoredVendorMaxed): void {
  maxedSnapshot = next
  notifyMaxedListeners()
  persistVendorMaxed(next)
}

/** 读取当前内存中的永久「已满 60%」快照（用于配置备份导出与统计） */
export function getVendorMaxedData(): {
  tenet: string[]
  coda: string[]
} {
  return {
    tenet: [...maxedSnapshot.tenet],
    coda: [...maxedSnapshot.coda],
  }
}

/**
 * 热导入信条与终幕武器永久「已满 60%」图鉴（默认 merge 并集，0ms 同步主卡与图鉴弹窗）
 */
export function importVendorMaxed(
  data: Partial<VendorMaxedPayload> | null | undefined,
  mode: VendorMaxedImportMode = 'merge',
): { tenet: string[]; coda: string[] } {
  const incomingTenet = sanitizeWeaponKeyList('tenet', data?.tenet)
  const incomingCoda = sanitizeWeaponKeyList('coda', data?.coda)

  const nextTenet =
    mode === 'replace'
      ? incomingTenet
      : sanitizeWeaponKeyList('tenet', [...maxedSnapshot.tenet, ...incomingTenet])

  const nextCoda =
    mode === 'replace'
      ? incomingCoda
      : sanitizeWeaponKeyList('coda', [...maxedSnapshot.coda, ...incomingCoda])

  setMaxedSnapshot({
    tenet: nextTenet,
    coda: nextCoda,
  })
  return {
    tenet: nextTenet,
    coda: nextCoda,
  }
}

export interface VendorMaxedTrackerState {
  maxedTenet: ReadonlySet<string>
  maxedCoda: ReadonlySet<string>
  isMaxed: (vendor: VendorId, weaponKey: string) => boolean
  toggleMaxed: (vendor: VendorId, weaponKey: string) => void
  getMaxedCount: (vendor: VendorId) => number
  totalMaxedCount: number
}

export function useVendorMaxedTracker(): VendorMaxedTrackerState {
  const state = useSyncExternalStore(
    subscribeMaxed,
    getMaxedSnapshot,
    getMaxedSnapshot,
  )

  const maxedTenet = useMemo(() => new Set(state.tenet), [state.tenet])
  const maxedCoda = useMemo(() => new Set(state.coda), [state.coda])

  const isMaxed = useCallback(
    (vendor: VendorId, weaponKey: string): boolean => {
      const canonical = resolveCanonicalVendorWeaponKey(vendor, weaponKey)
      if (!canonical) return false
      return vendor === 'tenet'
        ? maxedTenet.has(canonical)
        : maxedCoda.has(canonical)
    },
    [maxedTenet, maxedCoda],
  )

  const toggleMaxed = useCallback((vendor: VendorId, weaponKey: string) => {
    const canonical = resolveCanonicalVendorWeaponKey(vendor, weaponKey)
    if (!canonical) return
    const prev = maxedSnapshot
    const currentList = prev[vendor]
    const exists = currentList.includes(canonical)
    const nextList = exists
      ? currentList.filter((item) => item !== canonical)
      : [...currentList, canonical]
    setMaxedSnapshot({
      ...prev,
      [vendor]: nextList,
    })
  }, [])

  const getMaxedCount = useCallback(
    (vendor: VendorId): number =>
      vendor === 'tenet' ? maxedTenet.size : maxedCoda.size,
    [maxedTenet.size, maxedCoda.size],
  )

  return {
    maxedTenet,
    maxedCoda,
    isMaxed,
    toggleMaxed,
    getMaxedCount,
    totalMaxedCount: maxedTenet.size + maxedCoda.size,
  }
}
