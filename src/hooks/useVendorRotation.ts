/**
 * 信条（艾尔戈·格拉斯）与终幕（埃莉诺）商店低频数据订阅 Hook
 *
 * 严格降频契约：
 * - 独立于 worldState 60s 轮询，绝不接入任何高频定时刷新；
 * - 挂载时优先同步读取 localStorage 缓存秒开；
 * - 未过期（expiresAtMs > nowMs）绝不重复发起网络请求；
 * - 跨越 expiresAtMs 时延迟 10s 自动刷新一次；若刷新后上游仍未更新（isStale），
 *   进入 15 分钟温和退避，并允许用户手动点击卡片重试（10s 防抖）。
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getVendorWeaponMeta,
  type VendorId,
} from '../data/vendorWeapons'
import {
  getStoredZhDict,
  subscribeZhDictLoaded,
  type ZhDictMap,
} from '../services/api/staticCache'
import {
  fetchVendorRotation,
  readCachedVendorRotation,
  resolveUnknownVendorWeaponNames,
  type VendorRotationSnapshot,
} from '../services/api/vendorRotationApi'

const EXPIRY_AUTO_REFRESH_DELAY_MS = 10_000
const STALE_RETRY_COOLDOWN_MS = 15 * 60_000
const MANUAL_RETRY_COOLDOWN_MS = 10_000

export interface VendorChannelState {
  snapshot: VendorRotationSnapshot | null
  isLoading: boolean
  isRefreshing: boolean
  /** 当前展示数据是否已超过 expiresAtMs（上游尚未发布新一轮） */
  isStale: boolean
  /** 仅当无任何可用数据（含本地缓存）时为非空错误文案 */
  error: string | null
}

export interface VendorRotationHookState {
  tenet: VendorChannelState
  coda: VendorChannelState
  zhDict: ZhDictMap | null
  dynamicWeaponNames: Record<string, string>
  refreshVendor: (vendor: VendorId, force?: boolean) => void
  refreshBoth: (force?: boolean) => void
}

function createInitialChannel(vendor: VendorId): VendorChannelState {
  const cached = readCachedVendorRotation(vendor)
  const nowMs = Date.now()
  return {
    snapshot: cached,
    isLoading: !cached,
    isRefreshing: false,
    isStale: Boolean(cached && cached.expiresAtMs <= nowMs),
    error: null,
  }
}

export function useVendorRotation(nowMs: number): VendorRotationHookState {
  const [tenet, setTenet] = useState<VendorChannelState>(() =>
    createInitialChannel('tenet'),
  )
  const [coda, setCoda] = useState<VendorChannelState>(() =>
    createInitialChannel('coda'),
  )
  const [zhDict, setZhDict] = useState<ZhDictMap | null>(() =>
    getStoredZhDict(),
  )
  const [dynamicWeaponNames, setDynamicWeaponNames] = useState<
    Record<string, string>
  >({})

  const inFlightRef = useRef<Record<VendorId, boolean>>({
    tenet: false,
    coda: false,
  })
  const lastAttemptMsRef = useRef<Record<VendorId, number>>({
    tenet: 0,
    coda: 0,
  })
  const handledExpiryRef = useRef<Record<VendorId, number>>({
    tenet: 0,
    coda: 0,
  })
  const requestedUnknownNamesRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    return subscribeZhDictLoaded((dict) => {
      setZhDict(dict)
    })
  }, [])

  const loadVendor = useCallback(
    async (vendor: VendorId, forceNetwork = false) => {
      if (inFlightRef.current[vendor]) return
      const currentMs = Date.now()
      if (
        forceNetwork &&
        currentMs - lastAttemptMsRef.current[vendor] < MANUAL_RETRY_COOLDOWN_MS
      ) {
        return
      }

      inFlightRef.current[vendor] = true
      lastAttemptMsRef.current[vendor] = currentMs

      const setter = vendor === 'tenet' ? setTenet : setCoda
      setter((prev) => ({
        ...prev,
        isLoading: !prev.snapshot,
        isRefreshing: true,
        error: prev.snapshot ? null : prev.error,
      }))

      try {
        const result = await fetchVendorRotation(vendor, {
          forceNetwork,
          nowMs: currentMs,
        })
        setter({
          snapshot: result.snapshot,
          isLoading: false,
          isRefreshing: false,
          isStale: result.isStale,
          error: result.error,
        })
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : '商店轮换数据加载失败'
        setter((prev) => ({
          snapshot: prev.snapshot,
          isLoading: false,
          isRefreshing: false,
          isStale: Boolean(prev.snapshot && prev.snapshot.expiresAtMs <= Date.now()),
          error: prev.snapshot ? null : msg,
        }))
      } finally {
        inFlightRef.current[vendor] = false
      }
    },
    [],
  )

  // 首次挂载检查：仅当无缓存或缓存已过期时才触发网络请求
  useEffect(() => {
    const currentMs = Date.now()
    const cachedTenet = readCachedVendorRotation('tenet')
    if (!cachedTenet || cachedTenet.expiresAtMs <= currentMs) {
      void loadVendor('tenet', false)
    }
    const cachedCoda = readCachedVendorRotation('coda')
    if (!cachedCoda || cachedCoda.expiresAtMs <= currentMs) {
      void loadVendor('coda', false)
    }
  }, [loadVendor])

  // 到期自动单次刷新（带 10s 延迟防抖 + 过期后 15 分钟温和退避，严禁高频轮询）
  const scheduleExpiryCheck = useCallback(
    (vendor: VendorId, state: VendorChannelState) => {
      const snap = state.snapshot
      if (!snap) return null
      if (nowMs < snap.expiresAtMs) return null

      // 实时把未标记过期的已展示快照切换为 isStale
      if (!state.isStale) {
        const setter = vendor === 'tenet' ? setTenet : setCoda
        setter((prev) => (prev.isStale ? prev : { ...prev, isStale: true }))
      }

      const lastAttempt = lastAttemptMsRef.current[vendor]
      const alreadyHandledThisExpiry = handledExpiryRef.current[vendor] >= snap.expiresAtMs
      if (alreadyHandledThisExpiry && nowMs - lastAttempt < STALE_RETRY_COOLDOWN_MS) {
        return null
      }

      handledExpiryRef.current[vendor] = snap.expiresAtMs
      const delayMs = alreadyHandledThisExpiry ? 0 : EXPIRY_AUTO_REFRESH_DELAY_MS
      return window.setTimeout(() => {
        void loadVendor(vendor, false)
      }, delayMs)
    },
    [nowMs, loadVendor],
  )

  useEffect(() => {
    const timer = scheduleExpiryCheck('tenet', tenet)
    return () => {
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [scheduleExpiryCheck, tenet])

  useEffect(() => {
    const timer = scheduleExpiryCheck('coda', coda)
    return () => {
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [scheduleExpiryCheck, coda])

  // 若未来上游出现静态表未收录的新武器，自动走 ExportWeapons.json + dict.zh.json 补全官方简中
  useEffect(() => {
    if (!zhDict) return
    const allItems = [
      ...(tenet.snapshot?.items ?? []),
      ...(coda.snapshot?.items ?? []),
    ]
    const unknowns: string[] = []
    for (const item of allItems) {
      if (getVendorWeaponMeta(item.key) || getVendorWeaponMeta(item.rawName)) {
        continue
      }
      if (
        dynamicWeaponNames[item.rawName] ||
        requestedUnknownNamesRef.current.has(item.rawName)
      ) {
        continue
      }
      requestedUnknownNamesRef.current.add(item.rawName)
      unknowns.push(item.rawName)
    }
    if (unknowns.length === 0) return

    void resolveUnknownVendorWeaponNames(unknowns, zhDict)
      .then((resolved) => {
        for (const rawName of unknowns) {
          if (!resolved[rawName]) {
            requestedUnknownNamesRef.current.delete(rawName)
          }
        }
        if (Object.keys(resolved).length > 0) {
          setDynamicWeaponNames((prev) => ({ ...prev, ...resolved }))
        }
      })
      .catch(() => {
        for (const rawName of unknowns) {
          requestedUnknownNamesRef.current.delete(rawName)
        }
      })
  }, [tenet.snapshot, coda.snapshot, zhDict, dynamicWeaponNames])

  const refreshVendor = useCallback(
    (vendor: VendorId, force = true) => {
      void loadVendor(vendor, force)
    },
    [loadVendor],
  )

  const refreshBoth = useCallback(
    (force = true) => {
      void loadVendor('tenet', force)
      void loadVendor('coda', force)
    },
    [loadVendor],
  )

  return {
    tenet,
    coda,
    zhDict,
    dynamicWeaponNames,
    refreshVendor,
    refreshBoth,
  }
}
