/**
 * M7.5d：无尽回廊永久「已毕业」图鉴持久化追踪 Hook（模块级 useSyncExternalStore 零延迟共享源）
 *
 * - 持久化键名：wf-status-hub-circuit-mastered-v1（以规范英文 Key 存储，永不随周一重置清空）
 * - 点击时立即同步更新内存快照并通知所有订阅者（0ms 同步），单次写入 localStorage，
 *   主卡与轮换日历弹窗完全共享状态且零双渲染延迟。
 */

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import {
  resolveCanonicalCircuitKey,
  type CircuitTrack,
} from '../data/circuitRotations'
import { safeLocalStorage } from '../store/safeStorage'

export const CIRCUIT_MASTERED_STORAGE_KEY =
  'wf-status-hub-circuit-mastered-v1'

interface StoredCircuitMastered {
  warframes: readonly string[]
  incarnons: readonly string[]
}

function sanitizeKeyList(track: CircuitTrack, raw: unknown): string[] {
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

function readStoredMastered(): StoredCircuitMastered {
  if (typeof window === 'undefined') {
    return { warframes: [], incarnons: [] }
  }
  try {
    const raw = safeLocalStorage.getItem(CIRCUIT_MASTERED_STORAGE_KEY)
    if (!raw) return { warframes: [], incarnons: [] }
    const parsed = JSON.parse(raw) as Partial<StoredCircuitMastered> | null
    if (!parsed || typeof parsed !== 'object') {
      return { warframes: [], incarnons: [] }
    }
    return {
      warframes: sanitizeKeyList('normal', parsed.warframes),
      incarnons: sanitizeKeyList('steel', parsed.incarnons),
    }
  } catch {
    return { warframes: [], incarnons: [] }
  }
}

function persistMastered(payload: StoredCircuitMastered): void {
  if (typeof window === 'undefined') return
  safeLocalStorage.setItem(
    CIRCUIT_MASTERED_STORAGE_KEY,
    JSON.stringify(payload),
  )
}

// ==================== 模块级零延迟共享状态源 ====================

let masteredSnapshot: StoredCircuitMastered = readStoredMastered()
const masteredListeners = new Set<() => void>()
let storageListenerAttached = false

function notifyMasteredListeners(): void {
  masteredListeners.forEach((listener) => listener())
}

function ensureCrossTabStorageListener(): void {
  if (storageListenerAttached || typeof window === 'undefined') return
  storageListenerAttached = true
  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key === CIRCUIT_MASTERED_STORAGE_KEY) {
      masteredSnapshot = readStoredMastered()
      notifyMasteredListeners()
    }
  })
}

function subscribeMastered(listener: () => void): () => void {
  ensureCrossTabStorageListener()
  masteredListeners.add(listener)
  return () => {
    masteredListeners.delete(listener)
  }
}

function getMasteredSnapshot(): StoredCircuitMastered {
  return masteredSnapshot
}

function setMasteredSnapshot(next: StoredCircuitMastered): void {
  masteredSnapshot = next
  // 立即通知所有订阅组件在第一帧渲染，再落盘 localStorage
  notifyMasteredListeners()
  persistMastered(next)
}

export interface CircuitMasteredPayload {
  warframes: readonly string[]
  incarnons: readonly string[]
}

export type CircuitMasteredImportMode = 'merge' | 'replace'

/** 读取当前内存中的永久已毕业图鉴快照（用于配置备份导出与统计） */
export function getCircuitMasteredData(): {
  warframes: string[]
  incarnons: string[]
} {
  return {
    warframes: [...masteredSnapshot.warframes],
    incarnons: [...masteredSnapshot.incarnons],
  }
}

/**
 * 热导入无尽回廊永久「已毕业」图鉴：
 * - 'merge'（默认）：对 warframes 与 incarnons 取去重并集，只增不丢；
 * - 'replace'：直接覆盖为导入集合；
 * 内部同步更新内存快照、写盘 wf-status-hub-circuit-mastered-v1 并通知全部 useSyncExternalStore 订阅者。
 */
export function importCircuitMastered(
  data: Partial<CircuitMasteredPayload> | null | undefined,
  mode: CircuitMasteredImportMode = 'merge',
): { warframes: string[]; incarnons: string[] } {
  const incomingWarframes = sanitizeKeyList('normal', data?.warframes)
  const incomingIncarnons = sanitizeKeyList('steel', data?.incarnons)

  const nextWarframes =
    mode === 'replace'
      ? incomingWarframes
      : sanitizeKeyList('normal', [
          ...masteredSnapshot.warframes,
          ...incomingWarframes,
        ])

  const nextIncarnons =
    mode === 'replace'
      ? incomingIncarnons
      : sanitizeKeyList('steel', [
          ...masteredSnapshot.incarnons,
          ...incomingIncarnons,
        ])

  const next: StoredCircuitMastered = {
    warframes: nextWarframes,
    incarnons: nextIncarnons,
  }
  setMasteredSnapshot(next)
  return {
    warframes: nextWarframes,
    incarnons: nextIncarnons,
  }
}

export interface CircuitTrackerState {
  /** 永久已毕业战甲规范 Key 集合 */
  masteredWarframes: ReadonlySet<string>
  /** 永久已毕业灵化武器规范 Key 集合 */
  masteredIncarnons: ReadonlySet<string>
  /** 判断某条目是否已永久毕业 */
  isMastered: (track: CircuitTrack, key: string) => boolean
  /** 切换某条目的永久已毕业状态 */
  toggleMastered: (track: CircuitTrack, key: string) => void
  /** 判断某轨道本周列表是否已全部永久毕业 */
  isWeekFullyMastered: (
    track: CircuitTrack,
    keys: readonly string[],
  ) => boolean
  /** 获取某轨道已毕业总数 */
  getMasteredCount: (track: CircuitTrack) => number
}

export function useCircuitTracker(): CircuitTrackerState {
  const mastered = useSyncExternalStore(
    subscribeMastered,
    getMasteredSnapshot,
    getMasteredSnapshot,
  )

  const masteredWarframes = useMemo(
    () => new Set(mastered.warframes),
    [mastered.warframes],
  )
  const masteredIncarnons = useMemo(
    () => new Set(mastered.incarnons),
    [mastered.incarnons],
  )

  const isMastered = useCallback(
    (track: CircuitTrack, key: string): boolean => {
      const canonical = resolveCanonicalCircuitKey(track, key)
      if (!canonical) return false
      return track === 'normal'
        ? masteredWarframes.has(canonical)
        : masteredIncarnons.has(canonical)
    },
    [masteredWarframes, masteredIncarnons],
  )

  const toggleMastered = useCallback((track: CircuitTrack, key: string) => {
    const canonical = resolveCanonicalCircuitKey(track, key)
    if (!canonical) return
    const prev = masteredSnapshot
    const field = track === 'normal' ? 'warframes' : 'incarnons'
    const currentList = prev[field]
    const exists = currentList.includes(canonical)
    const nextList = exists
      ? currentList.filter((item) => item !== canonical)
      : [...currentList, canonical]
    setMasteredSnapshot({
      ...prev,
      [field]: nextList,
    })
  }, [])

  const isWeekFullyMastered = useCallback(
    (track: CircuitTrack, keys: readonly string[]): boolean => {
      if (keys.length === 0) return false
      return keys.every((k) => isMastered(track, k))
    },
    [isMastered],
  )

  const getMasteredCount = useCallback(
    (track: CircuitTrack): number =>
      track === 'normal' ? masteredWarframes.size : masteredIncarnons.size,
    [masteredWarframes.size, masteredIncarnons.size],
  )

  return {
    masteredWarframes,
    masteredIncarnons,
    isMastered,
    toggleMastered,
    isWeekFullyMastered,
    getMasteredCount,
  }
}
