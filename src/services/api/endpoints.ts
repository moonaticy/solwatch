/**
 * 外部数据源端点与带超时保护的请求封装
 * - Tauri 桌面端（isTauriDesktop）：所有外部请求统一走 `@tauri-apps/plugin-http` 原生直连，
 *   WorldState 直接拉取官方源 `https://api.warframe.com/cdn/worldState.php`（自动跟随系统代理、无 CORS 限制）；
 * - 本地 Web 开发态（import.meta.env.DEV）：通过 vite.config.ts 的 /api/* 代理转发；
 * - Netlify 同域部署：自动使用同域安全收紧版反代 /api/worldstate（30s 边缘缓存）；
 * - GitHub Pages 等纯静态托管：支持 CORS 的社区数据源直连真实 HTTPS 上游，
 *   WorldState 支持通过 VITE_WORLD_STATE_URL 注入反代地址，未配置时自动降级至 oracle.browse.wf 兜底源。
 */

import { isTauriDesktop, platformFetch } from './httpClient'

const IS_TAURI_DESKTOP = isTauriDesktop()
const USE_DEV_PROXY = import.meta.env.DEV && !IS_TAURI_DESKTOP
const IS_NETLIFY_DEPLOY_BUILD =
  !IS_TAURI_DESKTOP &&
  typeof __SOLWATCH_NETLIFY_DEPLOY__ !== 'undefined' &&
  __SOLWATCH_NETLIFY_DEPLOY__
const USE_SAME_ORIGIN_WORLD_STATE =
  !IS_TAURI_DESKTOP &&
  !USE_DEV_PROXY &&
  (IS_NETLIFY_DEPLOY_BUILD || import.meta.env.BASE_URL === '/')
const CUSTOM_WORLD_STATE_URL =
  typeof import.meta.env.VITE_WORLD_STATE_URL === 'string'
    ? import.meta.env.VITE_WORLD_STATE_URL.trim()
    : ''

export const OFFICIAL_WORLD_STATE_DIRECT_URL =
  'https://api.warframe.com/cdn/worldState.php'

const WARFRAME_CDN_BASE = USE_DEV_PROXY
  ? '/api/warframe-cdn'
  : 'https://api.warframe.com'
const BROWSE_WF_BASE = USE_DEV_PROXY ? '/api/browse-wf' : 'https://browse.wf'
const ORACLE_BASE = USE_DEV_PROXY ? '/api/oracle' : 'https://oracle.browse.wf'
const VENDOR_ROTATION_BASE = USE_DEV_PROXY
  ? '/api/vendor-rotation'
  : 'https://1499501762.github.io/warframe-vendor-rotation-public/api/vendor'

export const HAS_CUSTOM_WORLD_STATE_URL = CUSTOM_WORLD_STATE_URL.length > 0

const RESOLVED_WORLD_STATE_URL = CUSTOM_WORLD_STATE_URL
  ? CUSTOM_WORLD_STATE_URL
  : USE_DEV_PROXY
    ? `${WARFRAME_CDN_BASE}/cdn/worldState.php`
    : USE_SAME_ORIGIN_WORLD_STATE
      ? '/api/worldstate'
      : OFFICIAL_WORLD_STATE_DIRECT_URL

export const API_ENDPOINTS = {
  /** Warframe 官方实时 WorldState 主源（每 60s 轮询） */
  WORLD_STATE: RESOLVED_WORLD_STATE_URL,
  /** 支持 CORS 的精简 WorldState 兜底源（不含 SyndicateMissions / EndlessXpChoices） */
  WORLD_STATE_CORS_FALLBACK: `${ORACLE_BASE}/worldState.min.json`,
  /** browse.wf 官方扩展包完整简中词典（与 ExportRegions.json 键名 1:1 对齐，静态单次缓存） */
  EXPORT_ZH_DICT: `${BROWSE_WF_BASE}/warframe-public-export-plus/dict.zh.json`,
  /** oracle.browse.wf 简中补充词典（仅非阻塞后台补充双科研词条，并做本地 7 天缓存） */
  ZH_DICT: `${ORACLE_BASE}/dicts/zh.json`,
  /** oracle.browse.wf 当前整点仲裁节点（仅作排期表缺失时的兜底） */
  ORACLE_ARBITRATION: `${ORACLE_BASE}/arbitration`,
  /** browse.wf 星图节点元数据导出表（静态单次缓存） */
  EXPORT_REGIONS: `${BROWSE_WF_BASE}/warframe-public-export-plus/ExportRegions.json`,
  /** browse.wf 平原赏金任务标题与阶段导出表（静态单次缓存） */
  EXPORT_BOUNTIES: `${BROWSE_WF_BASE}/warframe-public-export-plus/ExportBounties.json`,
  /** browse.wf 区域赏金挑战条件导出表（静态单次缓存） */
  EXPORT_CHALLENGES: `${BROWSE_WF_BASE}/warframe-public-export-plus/ExportChallenges.json`,
  /** browse.wf 赏金与任务掉落奖励导出表（静态单次缓存，本地仅精简存储赏金表） */
  EXPORT_REWARDS: `${BROWSE_WF_BASE}/warframe-public-export-plus/ExportRewards.json`,
  /** browse.wf 午夜电波任务导出表（按需拉取并静态缓存） */
  EXPORT_NIGHTWAVE: `${BROWSE_WF_BASE}/warframe-public-export-plus/ExportNightwave.json`,
  /** browse.wf 升级/覆写导出表（按需拉取并严格裁剪仅缓存 1999 日历覆写条目） */
  EXPORT_UPGRADES: `${BROWSE_WF_BASE}/warframe-public-export-plus/ExportUpgrades.json`,
  /** browse.wf 仲裁排期表（静态单次缓存） */
  ARBYS_SCHEDULE: `${BROWSE_WF_BASE}/arbys.txt`,
  /** browse.wf 钢铁之路侵袭排期表（静态单次缓存） */
  INCURSIONS_SCHEDULE: `${BROWSE_WF_BASE}/sp-incursions.txt`,
  /** browse.wf 官方扩展包基础前缀（按需轻量化拉取 Export*.json 静态索引） */
  EXPORT_PLUS_PREFIX: `${BROWSE_WF_BASE}/warframe-public-export-plus`,
  /** browse.wf 物品元数据前缀（用于虚空商人抵达时的商品译名解析，单物品永久缓存） */
  BROWSE_WF_PREFIX: BROWSE_WF_BASE,
  /** 艾尔戈·格拉斯（信条武器）实时商店轮换首选 JSON 源 */
  VENDOR_TENET: `${VENDOR_ROTATION_BASE}/tenet.json`,
  /** 埃莉诺（终幕武器）实时商店轮换首选 JSON 源 */
  VENDOR_CODA: `${VENDOR_ROTATION_BASE}/coda.json`,
} as const

const DEFAULT_TIMEOUT_MS = 15_000

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

export async function fetchTextWithTimeout(
  url: string,
  options?: { timeoutMs?: number; noStore?: boolean },
): Promise<string> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await platformFetch(url, {
      signal: controller.signal,
      cache: options?.noStore ? 'no-store' : 'default',
      connectTimeoutMs: timeoutMs,
      headers: {
        Accept: 'application/json, text/plain, */*',
      },
    })

    if (!response.ok) {
      throw new Error(`接口响应异常（HTTP ${response.status}）`)
    }

    return await response.text()
  } catch (err) {
    if (
      controller.signal.aborted ||
      (err instanceof DOMException && err.name === 'AbortError')
    ) {
      throw new Error(`请求超时（超过 ${Math.round(timeoutMs / 1000)} 秒未响应）`)
    }
    throw err instanceof Error ? err : new Error(typeof err === 'string' ? err : '网络请求失败')
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * 带超时与静默自动重试的文本请求封装（适用于偶发慢响应的社区静态排期表）
 */
export async function fetchTextWithRetry(
  url: string,
  options?: {
    timeoutMs?: number
    noStore?: boolean
    retries?: number
    retryDelayMs?: number
  },
): Promise<string> {
  const timeoutMs = options?.timeoutMs ?? 25_000
  const retries = options?.retries ?? 2
  const retryDelayMs = options?.retryDelayMs ?? 1_500

  let lastError: unknown = null
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetchTextWithTimeout(url, {
        timeoutMs,
        noStore: options?.noStore,
      })
    } catch (err) {
      lastError = err
      if (attempt < retries) {
        await sleep(retryDelayMs)
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('网络请求失败')
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  options?: { timeoutMs?: number; noStore?: boolean },
): Promise<T> {
  const text = await fetchTextWithTimeout(url, options)
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error('接口返回的数据格式不是有效 JSON')
  }
}

/**
 * 带独立超时、指数/阶梯退避自动静默重试与坏缓存绕过的 JSON 请求封装：
 * - 每次尝试均创建独立 AbortController，绝不绑定到单个 React 组件的卸载信号；
 * - 第 2 次及后续重试强制携带 cache: 'no-store'，绕过浏览器可能缓存的异常/截断响应。
 */
export async function fetchJsonWithRetry<T>(
  url: string,
  options?: {
    timeoutMs?: number
    noStore?: boolean
    retries?: number
    retryDelaysMs?: readonly number[]
  },
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 20_000
  const retries = options?.retries ?? 2
  const retryDelaysMs = options?.retryDelaysMs ?? [1_000, 2_000]

  let lastError: unknown = null
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetchJsonWithTimeout<T>(url, {
        timeoutMs,
        noStore: Boolean(options?.noStore) || attempt > 0,
      })
    } catch (err) {
      lastError = err
      if (attempt < retries) {
        const delayMs =
          retryDelaysMs[Math.min(attempt, retryDelaysMs.length - 1)] ?? 1_500
        await sleep(delayMs)
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('网络请求失败')
}
