import { useCallback, useEffect, useMemo, useState } from 'react'
import { safeLocalStorage } from '../store/safeStorage'
import type { WeeklyCompletionStatus } from '../types/alerts'
import {
  getWeeklyCycleStartMs,
  getWeeklyResetSnapshot,
  isWeeklyCycleExpired,
} from '../utils/weeklyReset'

const STORAGE_KEY_PREFIX = 'wf-status-hub-weekly-check-v1:'
export const WEEKLY_CHECK_UPDATED_EVENT = 'wf-weekly-check-updated'

interface PersistedWeeklyCheckPayload {
  cycleStartMs: number
  checkedIds: string[]
}

export interface UseWeeklyCheckOptions {
  /** 持久化命名空间（如 'archon-hunt'、'deep-archimedea' 等），用于隔离不同周常模块的勾选记录 */
  namespace: string
  /** 当前毫秒时间戳（通常来自 useNow） */
  nowMs: number
}

export interface UseWeeklyCheckResult {
  /** 当前北京时间周一 08:00 周期起始时间戳 */
  cycleStartMs: number
  /** 下一次北京时间周一 08:00 重置时间戳 */
  nextResetMs: number
  /** 当前周期唯一日期键（YYYY-MM-DD） */
  cycleKey: string
  /** 本周已勾选的条目 ID 列表 */
  checkedIds: readonly string[]
  /** 本周已勾选条目数量 */
  checkedCount: number
  /** 判断某条目本周是否已完成勾选 */
  isChecked: (itemId: string) => boolean
  /** 切换某条目的勾选状态（跨周自动清空旧记录后再写入） */
  toggle: (itemId: string) => void
  /** 显式设置某条目的勾选状态 */
  setChecked: (itemId: string, checked: boolean) => void
  /** 清空当前命名空间本周的全部勾选 */
  resetAll: () => void
}

function getStorageKey(namespace: string): string {
  return `${STORAGE_KEY_PREFIX}${namespace}`
}

function sanitizeCheckedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const unique = new Set<string>()
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.trim().length > 0) {
      unique.add(entry.trim())
    }
  }
  return Array.from(unique)
}

function readPersistedState(
  storageKey: string,
  expectedCycleStartMs: number,
): PersistedWeeklyCheckPayload {
  if (typeof window === 'undefined') {
    return { cycleStartMs: expectedCycleStartMs, checkedIds: [] }
  }

  try {
    const rawText = safeLocalStorage.getItem(storageKey)
    if (!rawText) {
      return { cycleStartMs: expectedCycleStartMs, checkedIds: [] }
    }
    const parsed = JSON.parse(rawText) as Partial<PersistedWeeklyCheckPayload>
    if (isWeeklyCycleExpired(parsed?.cycleStartMs, expectedCycleStartMs)) {
      return { cycleStartMs: expectedCycleStartMs, checkedIds: [] }
    }
    return {
      cycleStartMs: expectedCycleStartMs,
      checkedIds: sanitizeCheckedIds(parsed?.checkedIds),
    }
  } catch {
    return { cycleStartMs: expectedCycleStartMs, checkedIds: [] }
  }
}

function writePersistedState(
  storageKey: string,
  payload: PersistedWeeklyCheckPayload,
): void {
  if (typeof window === 'undefined') return
  safeLocalStorage.setItem(storageKey, JSON.stringify(payload))
  window.dispatchEvent(new CustomEvent(WEEKLY_CHECK_UPDATED_EVENT))
}

/**
 * 同步读取当前北京时间周周期（周一 08:00 跨周）下 4 项周常模块的勾选状态，
 * 供提醒引擎的「周常催办」规则实时校验，严禁将已过期上周记录误判为已完成。
 */
export function readWeeklyCompletionStatus(
  nowMs: number,
): WeeklyCompletionStatus {
  const cycleStartMs = getWeeklyCycleStartMs(nowMs)
  const deep = readPersistedState(getStorageKey('deep-archimedea'), cycleStartMs)
  const temporal = readPersistedState(
    getStorageKey('temporal-archimedea'),
    cycleStartMs,
  )
  const circuit = readPersistedState(getStorageKey('circuit'), cycleStartMs)
  const archonHunt = readPersistedState(getStorageKey('archonHunt'), cycleStartMs)

  return {
    deepArchimedea: deep.checkedIds.includes('completed'),
    temporalArchimedea: temporal.checkedIds.includes('completed'),
    circuitNormal: circuit.checkedIds.includes('normal'),
    circuitSteel: circuit.checkedIds.includes('steel'),
    archonHunt: archonHunt.checkedIds.includes('completed'),
  }
}

/**
 * 通用周常打卡 Hook：
 * 基于北京时间（Asia/Shanghai）每周一 08:00 自动重置周期，为任意周常挑战模块提供独立的本地持久化勾选能力。
 */
export function useWeeklyCheck({
  namespace,
  nowMs,
}: UseWeeklyCheckOptions): UseWeeklyCheckResult {
  const snapshot = getWeeklyResetSnapshot(nowMs)
  const { cycleStartMs, nextResetMs, cycleKey } = snapshot
  const storageKey = getStorageKey(namespace)

  const [state, setState] = useState<PersistedWeeklyCheckPayload>(() =>
    readPersistedState(storageKey, cycleStartMs),
  )

  // 当命名空间变化或实时跨越北京时间周一 08:00 时，立即重置并同步持久化状态
  useEffect(() => {
    setState((prev) => {
      if (prev.cycleStartMs === cycleStartMs) {
        return prev
      }
      const next: PersistedWeeklyCheckPayload = {
        cycleStartMs,
        checkedIds: [],
      }
      writePersistedState(storageKey, next)
      return next
    })
  }, [storageKey, cycleStartMs])

  // 命名空间切换时重新加载对应持久化数据
  useEffect(() => {
    setState(readPersistedState(storageKey, cycleStartMs))
  }, [storageKey, cycleStartMs])

  // 跨标签页同步
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleStorage = (event: StorageEvent) => {
      if (event.key === storageKey) {
        setState(readPersistedState(storageKey, cycleStartMs))
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener('storage', handleStorage)
    }
  }, [storageKey, cycleStartMs])

  const effectiveCheckedIds = useMemo(
    () => (state.cycleStartMs === cycleStartMs ? state.checkedIds : []),
    [state.cycleStartMs, state.checkedIds, cycleStartMs],
  )

  const checkedSet = useMemo(
    () => new Set(effectiveCheckedIds),
    [effectiveCheckedIds],
  )

  const isChecked = useCallback(
    (itemId: string) => checkedSet.has(itemId),
    [checkedSet],
  )

  const toggle = useCallback(
    (itemId: string) => {
      setState((prev) => {
        const baseIds =
          prev.cycleStartMs === cycleStartMs ? prev.checkedIds : []
        const exists = baseIds.includes(itemId)
        const nextIds = exists
          ? baseIds.filter((id) => id !== itemId)
          : [...baseIds, itemId]
        const next: PersistedWeeklyCheckPayload = {
          cycleStartMs,
          checkedIds: nextIds,
        }
        writePersistedState(storageKey, next)
        return next
      })
    },
    [storageKey, cycleStartMs],
  )

  const setChecked = useCallback(
    (itemId: string, checked: boolean) => {
      setState((prev) => {
        const baseIds =
          prev.cycleStartMs === cycleStartMs ? prev.checkedIds : []
        const exists = baseIds.includes(itemId)
        if (exists === checked && prev.cycleStartMs === cycleStartMs) {
          return prev
        }
        const nextIds = checked
          ? exists
            ? baseIds
            : [...baseIds, itemId]
          : baseIds.filter((id) => id !== itemId)
        const next: PersistedWeeklyCheckPayload = {
          cycleStartMs,
          checkedIds: nextIds,
        }
        writePersistedState(storageKey, next)
        return next
      })
    },
    [storageKey, cycleStartMs],
  )

  const resetAll = useCallback(() => {
    const next: PersistedWeeklyCheckPayload = {
      cycleStartMs,
      checkedIds: [],
    }
    writePersistedState(storageKey, next)
    setState(next)
  }, [storageKey, cycleStartMs])

  return {
    cycleStartMs,
    nextResetMs,
    cycleKey,
    checkedIds: effectiveCheckedIds,
    checkedCount: effectiveCheckedIds.length,
    isChecked,
    toggle,
    setChecked,
    resetAll,
  }
}
