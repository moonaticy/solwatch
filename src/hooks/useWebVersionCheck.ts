import { useCallback, useEffect, useState } from 'react'
import { isTauriDesktop } from '../services/api/httpClient'

const VISIBILITY_THROTTLE_MS = 60_000
const POLL_INTERVAL_MS = 10 * 60_000
const FETCH_TIMEOUT_MS = 8_000

interface VersionManifest {
  buildId?: unknown
  builtAt?: unknown
}

function getVersionManifestUrl(): string {
  const baseUrl = import.meta.env.BASE_URL || '/'
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return `${normalizedBase}version.json?t=${Date.now()}`
}

export interface WebVersionCheckState {
  hasUpdate: boolean
  remoteBuildId: string | null
  dismiss: () => void
}

/**
 * 纯 Web 端轻量版本指纹检测：
 * - 仅在生产构建（`import.meta.env.PROD`）且非 Tauri 桌面端环境下启用；
 * - 首次加载不立即请求，仅在页面切回可见（60 秒节流）与可见态低频轮询（10 分钟）时校验 `version.json`；
 * - 任何网络、超时、状态码或 JSON 解析异常均静默忽略；命中新指纹后立即停止后续轮询。
 */
export function useWebVersionCheck(): WebVersionCheckState {
  const [remoteBuildId, setRemoteBuildId] = useState<string | null>(null)
  const [dismissedBuildId, setDismissedBuildId] = useState<string | null>(null)

  useEffect(() => {
    if (!import.meta.env.PROD || isTauriDesktop()) return
    if (remoteBuildId) return
    if (typeof window === 'undefined' || typeof document === 'undefined') return

    let disposed = false
    let inFlight = false
    let lastCheckedAtMs = 0
    let activeController: AbortController | null = null

    const checkVersion = async (respectThrottle: boolean) => {
      if (disposed || inFlight) return
      if (document.visibilityState !== 'visible') return

      const now = Date.now()
      if (respectThrottle && now - lastCheckedAtMs < VISIBILITY_THROTTLE_MS) {
        return
      }

      inFlight = true
      lastCheckedAtMs = now

      const controller = new AbortController()
      activeController = controller
      const timeoutId = window.setTimeout(() => {
        controller.abort()
      }, FETCH_TIMEOUT_MS)

      try {
        const response = await fetch(getVersionManifestUrl(), {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) return

        const data = (await response.json()) as VersionManifest | null
        const nextBuildId =
          data && typeof data.buildId === 'string' ? data.buildId.trim() : ''
        if (nextBuildId && nextBuildId !== __SOLWATCH_BUILD_ID__ && !disposed) {
          setRemoteBuildId(nextBuildId)
        }
      } catch {
        // 静默忽略网络错误、超时与非预期响应格式
      } finally {
        window.clearTimeout(timeoutId)
        if (activeController === controller) {
          activeController = null
        }
        inFlight = false
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkVersion(true)
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    const intervalId = window.setInterval(() => {
      void checkVersion(false)
    }, POLL_INTERVAL_MS)

    return () => {
      disposed = true
      activeController?.abort()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.clearInterval(intervalId)
    }
  }, [remoteBuildId])

  const dismiss = useCallback(() => {
    if (remoteBuildId) {
      setDismissedBuildId(remoteBuildId)
    }
  }, [remoteBuildId])

  return {
    hasUpdate: Boolean(remoteBuildId && dismissedBuildId !== remoteBuildId),
    remoteBuildId,
    dismiss,
  }
}
