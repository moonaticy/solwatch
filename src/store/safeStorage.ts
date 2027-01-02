import type { StateStorage } from 'zustand/middleware'

/**
 * 可再生静态表与排期缓存键（按体积与可再生优先级从高到低排序）。
 * 严禁包含用户核心配置（layout / alerts / weekly-todos / circuit-mastered / weekly-check / baro-wishlist）。
 */
const EVICTABLE_CACHE_KEYS_BY_PRIORITY: readonly string[] = [
  'wf-status-hub-export-regions-v1',
  'wf-status-hub-baro-names-v1',
  'wf-status-hub-export-rewards-v1',
  'wf-status-hub-export-regions-v2',
  'wf-status-hub-export-bounties-v1',
  'wf-status-hub-export-challenges-v1',
  'wf-status-hub-oracle-conquest-dict-cache-v1',
  'wf-status-hub-reward-item-names-v1',
  'wf-status-hub-baro-names-v2',
  'wf-status-hub-vendor-tenet-cache-v1',
  'wf-status-hub-vendor-coda-cache-v1',
  'wf-status-hub-worldstate-snapshot-v1',
  'wf-status-hub-arbys-cache-v1',
  'wf-status-hub-incursions-cache-v1',
  'wf-status-hub-baro-last-manifest-v1',
]

const THEME_CACHE_LAST_RESORT_KEY = 'wf-status-hub-theme-cache-v1'
const EVICTABLE_DYNAMIC_PATTERN = /^wf-status-hub-(?:export-.+|.+-cache-v\d+)$/

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const rec = err as { name?: unknown; code?: unknown }
  if (
    rec.name === 'QuotaExceededError' ||
    rec.name === 'NS_ERROR_DOM_QUOTA_REACHED'
  ) {
    return true
  }
  return rec.code === 22 || rec.code === 1014
}

function collectDynamicEvictableKeys(
  storage: Storage,
  protectedKey: string,
  alreadyTried: ReadonlySet<string>,
): string[] {
  const keys: string[] = []
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i)
      if (!key || key === protectedKey || alreadyTried.has(key)) continue
      if (key === THEME_CACHE_LAST_RESORT_KEY) continue
      if (EVICTABLE_DYNAMIC_PATTERN.test(key)) {
        keys.push(key)
      }
    }
  } catch {
    // 忽略受限环境枚举异常
  }
  return keys
}

function trySetWithEviction(
  storage: Storage,
  name: string,
  value: string,
): void {
  try {
    storage.setItem(name, value)
    return
  } catch (initialError) {
    if (!isQuotaExceededError(initialError)) {
      console.warn(`[safeStorage] 写入 ${name} 失败:`, initialError)
      return
    }
  }

  const tried = new Set<string>([name])
  const evicted: string[] = []

  const attemptAfterRemoving = (candidateKey: string): boolean => {
    if (tried.has(candidateKey)) return false
    tried.add(candidateKey)
    if (storage.getItem(candidateKey) === null) return false

    try {
      storage.removeItem(candidateKey)
      evicted.push(candidateKey)
      storage.setItem(name, value)
      return true
    } catch (retryErr) {
      if (!isQuotaExceededError(retryErr)) {
        console.warn(`[safeStorage] 重试写入 ${name} 失败:`, retryErr)
        return true
      }
      return false
    }
  }

  for (const key of EVICTABLE_CACHE_KEYS_BY_PRIORITY) {
    if (attemptAfterRemoving(key)) {
      console.info(
        `[safeStorage] 配额满载自救成功：已清理 ${evicted.length} 项可再生缓存后写入 ${name}`,
      )
      return
    }
  }

  const dynamicKeys = collectDynamicEvictableKeys(storage, name, tried)
  for (const key of dynamicKeys) {
    if (attemptAfterRemoving(key)) {
      console.info(
        `[safeStorage] 配额满载自救成功：已清理 ${evicted.length} 项可再生缓存后写入 ${name}`,
      )
      return
    }
  }

  // 最终兜底：释放可瞬时重建的首屏主题缓存
  if (attemptAfterRemoving(THEME_CACHE_LAST_RESORT_KEY)) {
    console.info(
      `[safeStorage] 配额满载自救成功（含重建型主题缓存）：已写入 ${name}`,
    )
    return
  }

  console.warn(
    `[safeStorage] 清理 ${evicted.length} 项缓存后仍无法写入 ${name}（浏览器配额受限或无痕模式）`,
  )
}

export interface SyncStateStorage extends StateStorage {
  getItem: (name: string) => string | null
  setItem: (name: string, value: string) => void
  removeItem: (name: string) => void
}

/**
 * 带 5MB 配额自救能力的同步 StateStorage 包装器：
 * 供 Zustand Store 及用户核心图鉴/打卡/清单 Hook 共用，确保静态表缓存满载时不丢失用户核心配置。
 */
export const safeLocalStorage: SyncStateStorage = {
  getItem: (name) => {
    if (typeof window === 'undefined') return null
    try {
      return window.localStorage.getItem(name)
    } catch {
      return null
    }
  },
  setItem: (name, value) => {
    if (typeof window === 'undefined') return
    trySetWithEviction(window.localStorage, name, value)
  },
  removeItem: (name) => {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.removeItem(name)
    } catch {
      // 忽略隐私模式异常
    }
  },
}
