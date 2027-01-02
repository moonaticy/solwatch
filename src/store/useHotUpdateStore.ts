import { create } from 'zustand'
import { invokeTauriCommand, isTauriDesktop } from '../services/api/httpClient'
import { useLayoutStore } from './useLayoutStore'

export interface UpdateManifest {
  version: string
  minShellVersion: string
  latestShellVersion?: string | null
  shellDownloadUrl?: string | null
  shellReleaseUrl?: string | null
  bundleUrl: string
  sha256: string
  publishedAt: string
}

export interface UpdateStatusSnapshot {
  shellVersion: string
  shellUpdateAvailable: boolean
  latestShellVersion: string | null
  shellDownloadUrl: string | null
  shellReleaseUrl?: string | null
  activeVersion: string | null
  pendingVersion: string | null
  pendingPublishedAt: string | null
  lastConfirmedVersion: string | null
  rolledBackFrom: string | null
  storageMode: string
  updatesDir: string
}

interface CheckHotUpdateResult {
  status:
    | 'update_available'
    | 'up_to_date'
    | 'already_staged'
    | 'shell_update_required'
    | 'blacklisted'
    | string
  hasUpdate: boolean
  shellUpdateRequired: boolean
  shellUpdateAvailable: boolean
  latestShellVersion: string | null
  shellDownloadUrl: string | null
  shellReleaseUrl?: string | null
  currentShellVersion: string
  activeVersion: string | null
  pendingVersion: string | null
  manifest: UpdateManifest | null
  sourceUrl: string | null
  resolvedBundleUrls: string[]
  message: string | null
}

interface StageUpdateResult {
  stagedVersion: string
  publishedAt: string
  statusSnapshot: UpdateStatusSnapshot
}

export type HotUpdatePhase =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'ready'
  | 'up_to_date'
  | 'shell_outdated'
  | 'error'

interface HotUpdateState {
  shellVersion: string | null
  shellUpdateAvailable: boolean
  latestShellVersion: string | null
  shellDownloadUrl: string | null
  shellReleaseUrl: string | null
  activeVersion: string | null
  pendingVersion: string | null
  pendingPublishedAt: string | null
  rolledBackFrom: string | null
  storageMode: string | null
  phase: HotUpdatePhase
  statusMessage: string | null
  bannerDismissed: boolean
  shellBannerDismissed: boolean
  isApplying: boolean

  syncStatusSnapshot: (snapshot: UpdateStatusSnapshot) => void
  confirmReadyOnBoot: () => Promise<void>
  checkAndStageUpdate: (options?: { silent?: boolean }) => Promise<void>
  applyPendingAndReload: () => Promise<void>
  openShellDownloadUrl: () => Promise<void>
  openShellReleaseUrl: () => Promise<void>
  dismissBanner: () => void
  dismissShellBanner: () => void
}

const DEFAULT_RELEASES_REPO = 'moonaticy/solwatch'

function resolveShellReleaseNotesUrl(
  explicitUrl: string | null | undefined,
  downloadUrl: string | null | undefined,
  latestShellVersion: string | null | undefined,
): string | null {
  const trimmedExplicit = explicitUrl?.trim()
  if (trimmedExplicit && trimmedExplicit.startsWith('https://')) {
    return trimmedExplicit
  }

  const trimmedDownload = downloadUrl?.trim() ?? ''
  if (trimmedDownload.startsWith('https://')) {
    const dlMatch = trimmedDownload.match(
      /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/?#]+)\//i,
    )
    if (dlMatch?.[1] && dlMatch[2]) {
      return `https://github.com/${dlMatch[1]}/releases/tag/${dlMatch[2]}`
    }
    const tagMatch = trimmedDownload.match(
      /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/(tag\/[^/?#]+|latest)/i,
    )
    if (tagMatch?.[0]) {
      return tagMatch[0]
    }
  }

  const ver = latestShellVersion?.trim().replace(/^[vV]/, '')
  if (ver) {
    return `https://github.com/${DEFAULT_RELEASES_REPO}/releases/tag/v${ver}`
  }

  return `https://github.com/${DEFAULT_RELEASES_REPO}/releases/latest`
}

function formatErrorMessage(err: unknown): string {
  if (typeof err === 'string') return err
  if (err instanceof Error) return err.message
  return '检查更新失败，请稍后重试'
}

export const useHotUpdateStore = create<HotUpdateState>((set, get) => ({
  shellVersion: null,
  shellUpdateAvailable: false,
  latestShellVersion: null,
  shellDownloadUrl: null,
  shellReleaseUrl: null,
  activeVersion: null,
  pendingVersion: null,
  pendingPublishedAt: null,
  rolledBackFrom: null,
  storageMode: null,
  phase: 'idle',
  statusMessage: null,
  bannerDismissed: false,
  shellBannerDismissed: false,
  isApplying: false,

  syncStatusSnapshot: (snapshot) => {
    set((prev) => ({
      shellVersion: snapshot.shellVersion,
      shellUpdateAvailable: snapshot.shellUpdateAvailable,
      latestShellVersion: snapshot.latestShellVersion,
      shellDownloadUrl: snapshot.shellDownloadUrl,
      shellReleaseUrl:
        snapshot.shellReleaseUrl ??
        prev.shellReleaseUrl ??
        resolveShellReleaseNotesUrl(
          null,
          snapshot.shellDownloadUrl,
          snapshot.latestShellVersion,
        ),
      shellBannerDismissed:
        snapshot.shellUpdateAvailable &&
        snapshot.latestShellVersion !== prev.latestShellVersion
          ? false
          : prev.shellBannerDismissed,
      activeVersion: snapshot.activeVersion,
      pendingVersion: snapshot.pendingVersion,
      pendingPublishedAt: snapshot.pendingPublishedAt,
      rolledBackFrom: snapshot.rolledBackFrom,
      storageMode: snapshot.storageMode,
      phase: snapshot.pendingVersion
        ? 'ready'
        : prev.phase === 'ready'
          ? 'idle'
          : prev.phase,
    }))
  },

  confirmReadyOnBoot: async () => {
    if (!isTauriDesktop()) return
    try {
      const snapshot = await invokeTauriCommand<UpdateStatusSnapshot>(
        'confirm_frontend_ready',
      )
      get().syncStatusSnapshot(snapshot)
    } catch {
      try {
        const snapshot =
          await invokeTauriCommand<UpdateStatusSnapshot>('get_update_status')
        get().syncStatusSnapshot(snapshot)
      } catch {
        // 静默忽略，绝不阻断首屏
      }
    }
  },

  checkAndStageUpdate: async (options) => {
    if (!isTauriDesktop()) return
    const silent = options?.silent ?? false
    const currentPhase = get().phase
    if (currentPhase === 'checking' || currentPhase === 'downloading') return

    set({
      phase: 'checking',
      ...(silent ? {} : { statusMessage: null }),
    })

    const directMode = useLayoutStore.getState().directOfficialSource

    try {
      const checkRes = await invokeTauriCommand<CheckHotUpdateResult>(
        'check_hot_update',
        { directMode },
      )

      set((prev) => ({
        shellVersion: checkRes.currentShellVersion,
        shellUpdateAvailable: checkRes.shellUpdateAvailable,
        latestShellVersion: checkRes.latestShellVersion,
        shellDownloadUrl: checkRes.shellDownloadUrl,
        shellReleaseUrl: resolveShellReleaseNotesUrl(
          checkRes.shellReleaseUrl ?? checkRes.manifest?.shellReleaseUrl,
          checkRes.shellDownloadUrl,
          checkRes.latestShellVersion,
        ),
        shellBannerDismissed:
          checkRes.shellUpdateAvailable &&
          (!silent ||
            checkRes.shellUpdateRequired ||
            checkRes.latestShellVersion !== prev.latestShellVersion)
            ? false
            : prev.shellBannerDismissed,
        activeVersion: checkRes.activeVersion,
        pendingVersion: checkRes.pendingVersion,
      }))

      if (checkRes.shellUpdateRequired) {
        set({
          phase: 'shell_outdated',
          shellBannerDismissed: false,
          statusMessage:
            checkRes.message ?? '当前桌面端外壳版本过低，请更新外壳后再热更',
        })
        return
      }

      if (checkRes.status === 'already_staged' && checkRes.pendingVersion) {
        set({
          phase: 'ready',
          pendingVersion: checkRes.pendingVersion,
          bannerDismissed: false,
          statusMessage: silent
            ? null
            : (checkRes.message ?? '新版本已就绪，点击刷新生效'),
        })
        return
      }

      if (!checkRes.hasUpdate || !checkRes.manifest) {
        set({
          phase: silent ? 'idle' : 'up_to_date',
          statusMessage: silent
            ? null
            : (checkRes.message ?? '当前已是最新前端版本'),
        })
        return
      }

      set({
        phase: 'downloading',
        ...(silent ? {} : { statusMessage: '正在后台下载并校验新版资源…' }),
      })

      const stageRes = await invokeTauriCommand<StageUpdateResult>(
        'download_and_stage_update',
        {
          manifest: checkRes.manifest,
          resolvedBundleUrls: checkRes.resolvedBundleUrls,
          directMode,
        },
      )

      get().syncStatusSnapshot(stageRes.statusSnapshot)
      set({
        phase: 'ready',
        pendingVersion: stageRes.stagedVersion,
        pendingPublishedAt: stageRes.publishedAt,
        bannerDismissed: false,
        statusMessage: '新版本已就绪，点击刷新生效',
      })
    } catch (err) {
      if (silent) {
        set((prev) => ({
          phase: prev.pendingVersion ? 'ready' : 'idle',
        }))
      } else {
        set({
          phase: 'error',
          statusMessage: formatErrorMessage(err),
        })
      }
    }
  },

  applyPendingAndReload: async () => {
    if (!isTauriDesktop() || get().isApplying) return
    set({ isApplying: true })
    try {
      const snapshot = await invokeTauriCommand<UpdateStatusSnapshot>(
        'apply_pending_update',
      )
      get().syncStatusSnapshot(snapshot)
      window.location.reload()
    } catch (err) {
      set({
        isApplying: false,
        phase: 'error',
        statusMessage: formatErrorMessage(err),
      })
    }
  },

  openShellDownloadUrl: async () => {
    if (!isTauriDesktop()) return
    const url = get().shellDownloadUrl?.trim()
    if (!url || !url.startsWith('https://')) {
      set({
        phase: 'error',
        statusMessage: '下载地址无效，请稍后重试',
      })
      return
    }
    try {
      await invokeTauriCommand<void>('open_external_url', { url })
    } catch (err) {
      set({
        phase: 'error',
        statusMessage: formatErrorMessage(err),
      })
    }
  },

  openShellReleaseUrl: async () => {
    if (!isTauriDesktop()) return
    const { shellReleaseUrl, shellDownloadUrl, latestShellVersion } = get()
    const url = resolveShellReleaseNotesUrl(
      shellReleaseUrl,
      shellDownloadUrl,
      latestShellVersion,
    )
    if (!url || !url.startsWith('https://')) {
      set({
        phase: 'error',
        statusMessage: '更新说明链接无效，请稍后重试',
      })
      return
    }
    try {
      await invokeTauriCommand<void>('open_external_url', { url })
    } catch (err) {
      set({
        phase: 'error',
        statusMessage: formatErrorMessage(err),
      })
    }
  },

  dismissBanner: () => set({ bannerDismissed: true }),
  dismissShellBanner: () => set({ shellBannerDismissed: true }),
}))
