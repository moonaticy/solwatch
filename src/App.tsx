import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { DashboardGrid } from './components/layout/DashboardGrid'
import { DashboardTocSidebar } from './components/layout/DashboardTocSidebar'
import { HeaderBar } from './components/layout/HeaderBar'
import type { ShredderDockHandle } from './components/ui/ShredderDock'
import { useAlertMonitor } from './hooks/useAlertMonitor'
import { isTauriDesktop } from './services/api/httpClient'
import { useHotUpdateStore } from './store/useHotUpdateStore'

const loadSettingsDrawer = () =>
  import('./components/layout/SettingsDrawer').then((m) => ({
    default: m.SettingsDrawer,
  }))

const loadShredderDock = () =>
  import('./components/ui/ShredderDock').then((m) => ({
    default: m.ShredderDock,
  }))

const LazySettingsDrawer = lazy(loadSettingsDrawer)
const LazyShredderDock = lazy(loadShredderDock)
import { useDashboardData } from './hooks/useDashboardData'
import { useIsMobileViewport } from './hooks/useIsMobileViewport'
import { useNow } from './hooks/useNow'
import { useThemeEffect } from './hooks/useThemeEffect'
import { PAGE_CARD_IDS } from './store/defaultLayouts'
import { useLayoutStore } from './store/useLayoutStore'
import { useTodoStore } from './store/useTodoStore'
import { getBeijingDailyCycleStartMs } from './utils/time'

const MAIN_MAX_WIDTH_PX = 1280
const MAIN_DESKTOP_PADDING_X = 24
/** 左侧目录栏（left:16 + w:196 + gap:16 = 228px）减去 <main> 自带 24px 左内距 */
const TOC_SAFE_INSET_PX = 204
/** 右侧碎纸机悬浮栏（right:16 + w:216 + gap:16 = 248px）减去 <main> 自带 24px 右内距 */
const DOCK_SAFE_INSET_PX = 224
const DESKTOP_TOC_MIN_WIDTH_PX = 1024

/**
 * 连续无跳变防遮挡安全内距算法：
 * - 当超宽屏两侧自然留白充足时返回 0/0，居中网格完全不受挤压；
 * - 当中等桌面屏留白不足时，精确按需补齐单侧/双侧内距，保证左目录栏与右收纳卡零遮挡任何卡片或缩放手柄。
 */
function computeSideSafeInsets(
  viewportWidth: number,
  tocActive: boolean,
  dockActive: boolean,
): { paddingLeft: number; paddingRight: number } {
  const reqLeft = tocActive ? TOC_SAFE_INSET_PX : 0
  const reqRight = dockActive ? DOCK_SAFE_INSET_PX : 0
  if (reqLeft === 0 && reqRight === 0) {
    return { paddingLeft: 0, paddingRight: 0 }
  }

  const spare = viewportWidth - MAIN_MAX_WIDTH_PX
  if (spare <= reqLeft + reqRight) {
    return { paddingLeft: reqLeft, paddingRight: reqRight }
  }

  const halfSpare = spare / 2
  const targetLeft = Math.min(spare - reqRight, Math.max(reqLeft, halfSpare))

  if (targetLeft > halfSpare) {
    return {
      paddingLeft: Math.ceil(2 * targetLeft - spare),
      paddingRight: 0,
    }
  }
  if (targetLeft < halfSpare) {
    return {
      paddingLeft: 0,
      paddingRight: Math.ceil(spare - 2 * targetLeft),
    }
  }
  return { paddingLeft: 0, paddingRight: 0 }
}

export default function App() {
  useThemeEffect()

  const nowMs = useNow(1000)
  const dashboard = useDashboardData(nowMs)
  const isMobile = useIsMobileViewport()
  const activePage = useLayoutStore((s) => s.activePage)
  const isEditMode = useLayoutStore((s) => s.isEditMode)
  const isSettingsOpen = useLayoutStore((s) => s.isSettingsOpen)
  const showLeftToc = useLayoutStore((s) => s.showLeftToc)
  const [hasOpenedSettings, setHasOpenedSettings] = useState<boolean>(false)
  const [hasEnteredEditMode, setHasEnteredEditMode] = useState<boolean>(false)
  const hasVisibleCards = useLayoutStore((s) =>
    PAGE_CARD_IDS[activePage].some((id) => s.cardVisibility[id]),
  )
  const syncResetCycles = useTodoStore((s) => s.syncResetCycles)
  const shredderDockRef = useRef<ShredderDockHandle | null>(null)
  const [headerHeight, setHeaderHeight] = useState<number>(68)
  const [viewportMetrics, setViewportMetrics] = useState<{
    innerWidth: number
    clientWidth: number
  }>(() =>
    typeof window !== 'undefined'
      ? {
          innerWidth: window.innerWidth,
          clientWidth:
            document.documentElement.clientWidth || window.innerWidth,
        }
      : { innerWidth: 1440, clientWidth: 1440 },
  )

  const dailyCycleStartMs = getBeijingDailyCycleStartMs(nowMs)

  // 实时跟踪视口宽度与有效排版宽度（扣除 Windows 滚动条），驱动左目录显隐与左右零遮挡留白
  useEffect(() => {
    const updateWidth = () => {
      const innerWidth = window.innerWidth
      const clientWidth = document.documentElement.clientWidth || innerWidth
      setViewportMetrics((prev) =>
        prev.innerWidth === innerWidth && prev.clientWidth === clientWidth
          ? prev
          : { innerWidth, clientWidth },
      )
    }
    updateWidth()
    window.addEventListener('resize', updateWidth, { passive: true })
    const ro = new ResizeObserver(updateWidth)
    ro.observe(document.documentElement)
    return () => {
      window.removeEventListener('resize', updateWidth)
      ro.disconnect()
    }
  }, [])

  // 动态同步 HeaderBar 实际高度，确保左目录栏与右悬浮收纳卡始终与顶栏保持 16px 呼吸间距
  useEffect(() => {
    const headerEl = document.querySelector('header')
    if (!headerEl) return
    const updateHeight = () => {
      const h = Math.round(headerEl.getBoundingClientRect().height)
      if (h > 0) setHeaderHeight(h)
    }
    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(headerEl)
    return () => observer.disconnect()
  }, [])

  // 实时跨越北京时间每日 08:00 时，立即同步清空过期钢铁侵袭勾选记录
  useEffect(() => {
    syncResetCycles(dailyCycleStartMs)
  }, [dailyCycleStartMs, syncResetCycles])

  // M4：后台多条件过滤提醒引擎与防刷屏去重监听
  useAlertMonitor(dashboard, nowMs)

  // 桌面端热更看门狗确认 + 启动 3 秒后静默检查并预下载新前端包
  useEffect(() => {
    if (!isTauriDesktop()) return
    const { confirmReadyOnBoot, checkAndStageUpdate } =
      useHotUpdateStore.getState()
    void confirmReadyOnBoot()
    const timerId = window.setTimeout(() => {
      void checkAndStageUpdate({ silent: true })
    }, 3000)
    return () => {
      window.clearTimeout(timerId)
    }
  }, [])

  const showShredderDock = !isMobile && isEditMode

  useEffect(() => {
    if (isSettingsOpen && !hasOpenedSettings) {
      setHasOpenedSettings(true)
    }
  }, [isSettingsOpen, hasOpenedSettings])

  useEffect(() => {
    if (showShredderDock && !hasEnteredEditMode) {
      setHasEnteredEditMode(true)
    }
  }, [showShredderDock, hasEnteredEditMode])

  const shouldRenderSettingsDrawer = hasOpenedSettings || isSettingsOpen
  const shouldRenderShredderDock =
    !isMobile && (hasEnteredEditMode || showShredderDock)
  const showDesktopLeftToc =
    !isMobile &&
    showLeftToc &&
    hasVisibleCards &&
    viewportMetrics.innerWidth >= DESKTOP_TOC_MIN_WIDTH_PX

  const sideInsets = useMemo(
    () =>
      computeSideSafeInsets(
        viewportMetrics.clientWidth,
        showDesktopLeftToc,
        showShredderDock,
      ),
    [viewportMetrics.clientWidth, showDesktopLeftToc, showShredderDock],
  )

  // 保证 <main> 在任意视口下与左右侧栏至少保留 16px Bento 间距
  const hasSideInsets =
    sideInsets.paddingLeft > 0 || sideInsets.paddingRight > 0

  return (
    <div
      className="min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-150"
      style={
        {
          '--wf-header-h': `${headerHeight}px`,
          '--wf-main-px': `${MAIN_DESKTOP_PADDING_X}px`,
        } as React.CSSProperties
      }
    >
      <HeaderBar
        nowMs={nowMs}
        lastSyncedAtMs={dashboard.lastSyncedAtMs}
        isWorldStateSnapshot={dashboard.isWorldStateSnapshot}
        isRefreshing={dashboard.isRefreshingWorldState}
        cooldownRemainingSec={dashboard.cooldownRemainingSec}
        syncWarning={dashboard.worldStateSyncWarning}
        isMobile={isMobile}
        onManualRefresh={dashboard.triggerManualRefresh}
        onPreloadShredderDock={loadShredderDock}
        onPreloadSettingsDrawer={loadSettingsDrawer}
      />

      {showDesktopLeftToc && (
        <DashboardTocSidebar headerHeight={headerHeight} />
      )}

      <div
        style={
          hasSideInsets
            ? {
                paddingLeft: `${sideInsets.paddingLeft}px`,
                paddingRight: `${sideInsets.paddingRight}px`,
              }
            : undefined
        }
      >
        <main className="mx-auto max-w-7xl px-4 pb-6 pt-4 sm:px-6">
          <DashboardGrid
            dashboard={dashboard}
            nowMs={nowMs}
            isMobile={isMobile}
            shredderDockRef={shredderDockRef}
          />
        </main>
      </div>

      {shouldRenderShredderDock && (
        <Suspense fallback={null}>
          <LazyShredderDock ref={shredderDockRef} open={showShredderDock} />
        </Suspense>
      )}

      {shouldRenderSettingsDrawer && (
        <Suspense fallback={null}>
          <LazySettingsDrawer nowMs={nowMs} />
        </Suspense>
      )}
    </div>
  )
}
