import { useCallback, useEffect, useMemo, useState } from 'react'
import type { VoidTraderItem } from '../services/parsers/types'
import { safeLocalStorage } from '../store/safeStorage'

export const BARO_WISHLIST_STORAGE_KEY = 'wf-status-hub-baro-wishlist-v1'
export const BARO_ITEM_MAX_QUANTITY = 99

interface StoredBaroWishlistV2 {
  activationMs: number
  quantities: Record<string, number>
}

interface LegacyStoredBaroWishlistV1 {
  activationMs?: number
  selectedIds?: unknown
  quantities?: unknown
}

function sanitizeQuantity(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0
  const int = Math.trunc(raw)
  if (int <= 0) return 0
  return Math.min(BARO_ITEM_MAX_QUANTITY, int)
}

function readStoredQuantities(
  expectedActivationMs: number | null,
): Record<string, number> {
  if (expectedActivationMs === null || !Number.isFinite(expectedActivationMs)) {
    return {}
  }
  try {
    const raw = safeLocalStorage.getItem(BARO_WISHLIST_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as LegacyStoredBaroWishlistV1 | null
    if (!parsed || typeof parsed !== 'object') return {}
    if (parsed.activationMs !== expectedActivationMs) return {}

    const result: Record<string, number> = {}

    // 新版结构：{ activationMs, quantities: Record<string, number> }
    if (
      parsed.quantities &&
      typeof parsed.quantities === 'object' &&
      !Array.isArray(parsed.quantities)
    ) {
      for (const [id, rawQty] of Object.entries(
        parsed.quantities as Record<string, unknown>,
      )) {
        if (!id) continue
        const qty = sanitizeQuantity(rawQty)
        if (qty > 0) {
          result[id] = qty
        }
      }
      return result
    }

    // 向下无损迁移旧版结构：{ activationMs, selectedIds: string[] } -> 每项默认数量 1
    if (Array.isArray(parsed.selectedIds)) {
      for (const id of parsed.selectedIds) {
        if (typeof id === 'string' && id.length > 0) {
          result[id] = 1
        }
      }
    }

    return result
  } catch {
    return {}
  }
}

/**
 * 读取同周期虚空商人采购清单统计（供离去前防忘提醒附加采购提示使用，纯读无副作用）
 */
export function readBaroWishlistSummary(
  expectedActivationMs: number | null,
): { selectedItemCount: number; totalQuantity: number } {
  if (typeof window === 'undefined') {
    return { selectedItemCount: 0, totalQuantity: 0 }
  }
  const quantities = readStoredQuantities(expectedActivationMs)
  let selectedItemCount = 0
  let totalQuantity = 0
  for (const qty of Object.values(quantities)) {
    if (qty > 0) {
      selectedItemCount += 1
      totalQuantity += qty
    }
  }
  return { selectedItemCount, totalQuantity }
}

function writeStoredQuantities(
  activationMs: number | null,
  quantities: Readonly<Record<string, number>>,
): void {
  if (activationMs === null || !Number.isFinite(activationMs)) return
  try {
    const cleaned: Record<string, number> = {}
    for (const [id, rawQty] of Object.entries(quantities)) {
      if (!id) continue
      const qty = sanitizeQuantity(rawQty)
      if (qty > 0) {
        cleaned[id] = qty
      }
    }
    const payload: StoredBaroWishlistV2 = {
      activationMs,
      quantities: cleaned,
    }
    safeLocalStorage.setItem(
      BARO_WISHLIST_STORAGE_KEY,
      JSON.stringify(payload),
    )
  } catch {
    // 忽略隐私模式或序列化异常
  }
}

export interface BaroWishlistState {
  quantities: Readonly<Record<string, number>>
  getQuantity: (id: string) => number
  isSelected: (id: string) => boolean
  toggleItem: (id: string) => void
  incrementItem: (id: string) => void
  decrementItem: (id: string) => void
  removeItem: (id: string) => void
  clearAll: () => void
  /** 已选商品种数 */
  selectedItemCount: number
  /** 已选商品总件数（按单品数量累加） */
  totalQuantity: number
  totalDucats: number
  totalCredits: number
}

/**
 * 虚空商人采购清单与双货币多选算账 Hook
 * - 持久化至 wf-status-hub-baro-wishlist-v1（无损兼容旧版 selectedIds 数组自动迁移为 quantities）；
 * - 按到访周期 activationMs 自动隔离：同周期恢复勾选与数量，新周期自动清空。
 */
export function useBaroWishlist(
  activationMs: number | null,
  items: readonly VoidTraderItem[],
): BaroWishlistState {
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    readStoredQuantities(activationMs),
  )

  // 当 activationMs 变化（跨周期换货或首次拿到实盘周期时间戳）时自动对齐/重置
  useEffect(() => {
    if (activationMs === null || !Number.isFinite(activationMs)) {
      setQuantities({})
      return
    }
    const restored = readStoredQuantities(activationMs)
    setQuantities(restored)
    // 同步写回规范结构（同时完成旧版 selectedIds 的静默无损迁移）
    writeStoredQuantities(activationMs, restored)
  }, [activationMs])

  const getQuantity = useCallback(
    (id: string) => (id ? (quantities[id] ?? 0) : 0),
    [quantities],
  )

  const isSelected = useCallback(
    (id: string) => (id ? (quantities[id] ?? 0) > 0 : false),
    [quantities],
  )

  const toggleItem = useCallback(
    (id: string) => {
      if (!id) return
      setQuantities((prev) => {
        const current = prev[id] ?? 0
        // 多选态（qty > 1）防误删：点击卡片空白处忽略取消操作，保持当前数量不变
        if (current > 1) return prev
        const next = { ...prev }
        if (current === 1) {
          delete next[id]
        } else {
          next[id] = 1
        }
        writeStoredQuantities(activationMs, next)
        return next
      })
    },
    [activationMs],
  )

  const removeItem = useCallback(
    (id: string) => {
      if (!id) return
      setQuantities((prev) => {
        if ((prev[id] ?? 0) <= 0) return prev
        const next = { ...prev }
        delete next[id]
        writeStoredQuantities(activationMs, next)
        return next
      })
    },
    [activationMs],
  )

  const incrementItem = useCallback(
    (id: string) => {
      if (!id) return
      setQuantities((prev) => {
        const current = prev[id] ?? 0
        if (current >= BARO_ITEM_MAX_QUANTITY) return prev
        const next = {
          ...prev,
          [id]: Math.min(BARO_ITEM_MAX_QUANTITY, current + 1),
        }
        writeStoredQuantities(activationMs, next)
        return next
      })
    },
    [activationMs],
  )

  const decrementItem = useCallback(
    (id: string) => {
      if (!id) return
      setQuantities((prev) => {
        const current = prev[id] ?? 0
        if (current <= 0) return prev
        const next = { ...prev }
        if (current <= 1) {
          delete next[id]
        } else {
          next[id] = current - 1
        }
        writeStoredQuantities(activationMs, next)
        return next
      })
    },
    [activationMs],
  )

  const clearAll = useCallback(() => {
    setQuantities({})
    writeStoredQuantities(activationMs, {})
  }, [activationMs])

  const summary = useMemo(() => {
    let selectedItemCount = 0
    let totalQuantity = 0
    let totalDucats = 0
    let totalCredits = 0
    for (const item of items) {
      const qty = quantities[item.id] ?? 0
      if (qty > 0) {
        selectedItemCount += 1
        totalQuantity += qty
        totalDucats += (Number.isFinite(item.ducats) ? item.ducats : 0) * qty
        totalCredits +=
          (Number.isFinite(item.credits) ? item.credits : 0) * qty
      }
    }
    return { selectedItemCount, totalQuantity, totalDucats, totalCredits }
  }, [items, quantities])

  return {
    quantities,
    getQuantity,
    isSelected,
    toggleItem,
    incrementItem,
    decrementItem,
    removeItem,
    clearAll,
    selectedItemCount: summary.selectedItemCount,
    totalQuantity: summary.totalQuantity,
    totalDucats: summary.totalDucats,
    totalCredits: summary.totalCredits,
  }
}
