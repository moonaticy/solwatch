/**
 * 跨端网络请求适配层（Web / Tauri v2 桌面端）
 * - Tauri 桌面端：按需懒加载 `@tauri-apps/plugin-http`，通过 Rust 原生客户端直连上游
 *   （自动跟随系统代理/加速器，彻底绕过浏览器 CORS 限制，受 `src-tauri/capabilities/default.json` 最小白名单约束）；
 * - 普通网页端：零额外依赖加载，保持原有浏览器 `window.fetch` 行为不变。
 */

type TauriHttpFetch = typeof import('@tauri-apps/plugin-http').fetch
type TauriInvoke = typeof import('@tauri-apps/api/core').invoke

let tauriFetchPromise: Promise<TauriHttpFetch> | null = null
let tauriInvokePromise: Promise<TauriInvoke> | null = null

/**
 * 同步检测当前页面是否运行在 Tauri v2 桌面端 WebView 中。
 * 兼容默认配置与 `withGlobalTauri` 配置，在纯浏览器环境下恒返回 `false`。
 */
export function isTauriDesktop(): boolean {
  if (typeof window === 'undefined') return false
  const win = window as unknown as {
    isTauri?: boolean
    __TAURI_INTERNALS__?: unknown
  }
  return Boolean(win.isTauri || win.__TAURI_INTERNALS__)
}

function loadTauriFetch(): Promise<TauriHttpFetch> {
  if (!tauriFetchPromise) {
    tauriFetchPromise = import('@tauri-apps/plugin-http').then(
      (mod) => mod.fetch,
    )
  }
  return tauriFetchPromise
}

function loadTauriInvoke(): Promise<TauriInvoke> {
  if (!tauriInvokePromise) {
    tauriInvokePromise = import('@tauri-apps/api/core').then(
      (mod) => mod.invoke,
    )
  }
  return tauriInvokePromise
}

export async function invokeTauriCommand<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const invoke = await loadTauriInvoke()
  return invoke<T>(command, args)
}

function isAbsoluteHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

export interface PlatformFetchOptions extends RequestInit {
  /** 仅 Tauri 原生 HTTP 客户端生效：底层连接超时（毫秒） */
  connectTimeoutMs?: number
}

/**
 * 统一请求入口：
 * - Tauri 桌面端对绝对 `http(s)://` URL 自动走原生 HTTP 插件；
 * - Web 端或同源相对路径资源走浏览器原生 `fetch`。
 */
export async function platformFetch(
  url: string,
  options?: PlatformFetchOptions,
): Promise<Response> {
  if (isTauriDesktop() && isAbsoluteHttpUrl(url)) {
    const tauriFetch = await loadTauriFetch()
    const { connectTimeoutMs, ...requestInit } = options ?? {}
    return tauriFetch(url, {
      ...requestInit,
      ...(typeof connectTimeoutMs === 'number'
        ? { connectTimeout: connectTimeoutMs }
        : {}),
    })
  }

  const { connectTimeoutMs: _ignored, ...requestInit } = options ?? {}
  return fetch(url, requestInit)
}
