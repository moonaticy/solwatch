import { Download, ExternalLink, RefreshCw, X } from 'lucide-react'
import { useWebVersionCheck } from '../../hooks/useWebVersionCheck'
import { isTauriDesktop } from '../../services/api/httpClient'
import { useHotUpdateStore } from '../../store/useHotUpdateStore'

/**
 * 顶栏下方更新提示横条（桌面端与纯 Web 端完全隔离）：
 * - Tauri 桌面端按优先级展示：
 *   1. 外壳更新横条（`shellUpdateAvailable === true` 且未收起，或外壳低于 `minShellVersion` 时优先提示）
 *   2. 前端热更就绪横条（`pendingVersion` 已下载校验完成且未收起）
 * - 纯 Web 端（仅生产环境）：检测到远端 `version.json` 指纹变化后复用同一横条样式提示刷新。
 * - 嵌入 <header> 底部，随吸顶顶栏联动并自动计入 header 高度，不遮挡主内容与侧栏。
 */
export function HotUpdateBanner() {
  const webVersion = useWebVersionCheck()

  const shellUpdateAvailable = useHotUpdateStore((s) => s.shellUpdateAvailable)
  const latestShellVersion = useHotUpdateStore((s) => s.latestShellVersion)
  const shellDownloadUrl = useHotUpdateStore((s) => s.shellDownloadUrl)
  const shellBannerDismissed = useHotUpdateStore((s) => s.shellBannerDismissed)
  const openShellDownloadUrl = useHotUpdateStore((s) => s.openShellDownloadUrl)
  const openShellReleaseUrl = useHotUpdateStore((s) => s.openShellReleaseUrl)
  const dismissShellBanner = useHotUpdateStore((s) => s.dismissShellBanner)

  const pendingVersion = useHotUpdateStore((s) => s.pendingVersion)
  const bannerDismissed = useHotUpdateStore((s) => s.bannerDismissed)
  const isApplying = useHotUpdateStore((s) => s.isApplying)
  const applyPendingAndReload = useHotUpdateStore(
    (s) => s.applyPendingAndReload,
  )
  const dismissBanner = useHotUpdateStore((s) => s.dismissBanner)

  if (!isTauriDesktop()) {
    if (!webVersion.hasUpdate) {
      return null
    }

    return (
      <div
        role="status"
        aria-live="polite"
        className="border-t border-[var(--accent-border)] bg-[var(--bg-card)]"
      >
        <div className="bg-[var(--accent-soft)] px-4 py-1.5 sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
              />
              <span className="wf-body truncate font-semibold text-[var(--text-primary)]">
                发现轻量更新，请点击刷新后完成。
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="wf-meta inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-3 font-semibold text-[var(--accent-on-solid)] transition-colors duration-150 hover:bg-[var(--accent-solid-hover)]"
              >
                <RefreshCw
                  strokeWidth={1.75}
                  className="h-3 w-3 shrink-0"
                  aria-hidden="true"
                />
                <span>立即刷新</span>
              </button>

              <button
                type="button"
                onClick={webVersion.dismiss}
                aria-label="关闭新版本提示"
                title="本次会话内不再提示"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
              >
                <X strokeWidth={1.75} className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // 优先级 1：新版客户端外壳提示横条
  if (
    shellUpdateAvailable &&
    latestShellVersion &&
    shellDownloadUrl &&
    !shellBannerDismissed
  ) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="border-t border-[var(--accent-border)] bg-[var(--bg-card)]"
      >
        <div className="bg-[var(--accent-soft)] px-4 py-1.5 sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
              />
              <span className="wf-body truncate font-semibold text-[var(--text-primary)]">
                发现重大更新，点击下载新版本。
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void openShellReleaseUrl()}
                title={`在浏览器中查看 v${latestShellVersion} 更新内容`}
                className="wf-meta inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--bg-card)] px-2.5 font-semibold text-[var(--accent-text)] transition-colors duration-150 hover:bg-[var(--bg-panel)]"
              >
                <ExternalLink
                  strokeWidth={1.75}
                  className="h-3 w-3 shrink-0"
                  aria-hidden="true"
                />
                <span>查看更新内容</span>
              </button>

              <button
                type="button"
                onClick={() => void openShellDownloadUrl()}
                title={`下载 Solwatch v${latestShellVersion}`}
                className="wf-meta inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-3 font-semibold text-[var(--accent-on-solid)] transition-colors duration-150 hover:bg-[var(--accent-solid-hover)]"
              >
                <Download
                  strokeWidth={1.75}
                  className="h-3 w-3 shrink-0"
                  aria-hidden="true"
                />
                <span>下载新版本</span>
              </button>

              <button
                type="button"
                onClick={dismissShellBanner}
                aria-label="暂时收起客户端更新提示"
                title="暂时收起（可在设置中随时下载）"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
              >
                <X strokeWidth={1.75} className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // 优先级 2：前端热更就绪提示横条
  if (!pendingVersion || bannerDismissed) {
    return null
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-t border-[var(--accent-border)] bg-[var(--bg-card)]"
    >
      <div className="bg-[var(--accent-soft)] px-4 py-1.5 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
            />
            <span className="wf-body truncate font-semibold text-[var(--text-primary)]">
              轻量更新已完成，请点击刷新后完成。
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={isApplying}
              onClick={() => void applyPendingAndReload()}
              className="wf-meta inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-3 font-semibold text-[var(--accent-on-solid)] transition-colors duration-150 hover:bg-[var(--accent-solid-hover)] disabled:cursor-wait disabled:opacity-70"
            >
              <RefreshCw
                strokeWidth={1.75}
                className={`h-3 w-3 shrink-0 ${
                  isApplying ? 'motion-safe:animate-spin' : ''
                }`}
                aria-hidden="true"
              />
              <span>{isApplying ? '刷新中…' : '立即刷新'}</span>
            </button>

            <button
              type="button"
              onClick={dismissBanner}
              aria-label="暂时收起更新提示"
              title="暂时收起（下次重启软件自动生效）"
              className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
            >
              <X strokeWidth={1.75} className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
