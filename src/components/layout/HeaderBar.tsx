import { useEffect, useRef, useState } from 'react'
import {
  BellOff,
  Check,
  Clock,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import {
  AnimatedBellIcon,
  AnimatedLayoutGridIcon,
  AnimatedLockIcon,
  AnimatedSlidersIcon,
} from '../icons/AnimatedToolIcons'
import { HoldButton } from '../ui/HoldButton'
import { SlidingNumber } from '../ui/SlidingNumber'
import { StatusMark, type StatusMarkState } from '../ui/StatusMark'
import { isAlertSilencedByDnd } from '../../services/alertEngine'
import { useDataSourceHealth } from '../../hooks/useDataSourceHealth'
import { transitionThemeMode } from '../../hooks/useThemeEffect'
import {
  CARD_IDS,
  DASHBOARD_PAGES,
  type DashboardPageId,
} from '../../store/defaultLayouts'
import { countActiveAlertEntries, useAlertStore } from '../../store/useAlertStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import { formatBeijingClock, formatBeijingShortDateTime } from '../../utils/time'
import { ThemeEclipseIcon } from '../icons/ThemeEclipseIcon'
import { FlipSwitch } from '../ui/FlipSwitch'
import {
  RubberSegment,
  type RubberSegmentItem,
} from '../ui/RubberSegment'
import { HotUpdateBanner } from './HotUpdateBanner'
import { BetaVersionBadge } from '../ui/RoadmapModal'

const PAGE_SEGMENT_ITEMS: readonly RubberSegmentItem<DashboardPageId>[] =
  DASHBOARD_PAGES.map((p) => ({
    value: p.id,
    label: p.label,
  }))

export interface HeaderBarProps {
  nowMs: number
  lastSyncedAtMs: number | null
  isWorldStateSnapshot: boolean
  isRefreshing: boolean
  cooldownRemainingSec: number
  syncWarning: string | null
  isMobile: boolean
  onManualRefresh: () => void
  onPreloadShredderDock?: () => void
  onPreloadSettingsDrawer?: () => void
}

function getSystemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
}

export function HeaderBar({
  nowMs,
  lastSyncedAtMs,
  isWorldStateSnapshot,
  isRefreshing,
  cooldownRemainingSec,
  syncWarning,
  isMobile,
  onManualRefresh,
  onPreloadShredderDock,
  onPreloadSettingsDrawer,
}: HeaderBarProps) {
  const themeMode = useLayoutStore((s) => s.themeMode)
  const themeToggleBtnRef = useRef<HTMLButtonElement | null>(null)
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(
    getSystemPrefersDark,
  )
  const prevRefreshingRef = useRef<boolean>(false)
  const [justSynced, setJustSynced] = useState<boolean>(false)
  const [hoveredBtn, setHoveredBtn] = useState<
    'refresh' | 'edit' | 'alerts' | 'settings' | null
  >(null)

  // 手动刷新结束时展示 650ms 「✓ 已同步」微确认拍
  useEffect(() => {
    let timerId: number | null = null
    if (prevRefreshingRef.current && !isRefreshing && !isWorldStateSnapshot) {
      setJustSynced(true)
      timerId = window.setTimeout(() => {
        setJustSynced(false)
      }, 650)
    }
    prevRefreshingRef.current = isRefreshing
    return () => {
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [isRefreshing, isWorldStateSnapshot])

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches)
    }
    setSystemPrefersDark(mq.matches)
    mq.addEventListener('change', handleChange)
    return () => mq.removeEventListener('change', handleChange)
  }, [])

  const activePage = useLayoutStore((s) => s.activePage)
  const setActivePage = useLayoutStore((s) => s.setActivePage)
  const isEditMode = useLayoutStore((s) => s.isEditMode)
  const toggleEditMode = useLayoutStore((s) => s.toggleEditMode)
  const setEditMode = useLayoutStore((s) => s.setEditMode)
  const rowAlignMode = useLayoutStore((s) => s.rowAlignMode)
  const setRowAlignMode = useLayoutStore((s) => s.setRowAlignMode)
  const isSettingsOpen = useLayoutStore((s) => s.isSettingsOpen)
  const setSettingsOpen = useLayoutStore((s) => s.setSettingsOpen)
  const cardVisibility = useLayoutStore((s) => s.cardVisibility)
  const resetPageLayoutToDefault = useLayoutStore(
    (s) => s.resetPageLayoutToDefault,
  )

  const activePageLabel =
    DASHBOARD_PAGES.find((p) => p.id === activePage)?.label ?? '实时信息'

  const handlePageChange = (nextPage: DashboardPageId) => {
    if (nextPage === activePage) return
    setActivePage(nextPage)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
  }

  const quietConfig = useAlertStore((s) => s.quietConfig)
  const toggleDndEnabled = useAlertStore((s) => s.toggleDndEnabled)
  const setSettingsTab = useAlertStore((s) => s.setSettingsTab)
  const activeRuleCount = useAlertStore((s) => countActiveAlertEntries(s))
  const isSilencedNow = isAlertSilencedByDnd(nowMs, quietConfig)
  const dataHealth = useDataSourceHealth()

  const snapshotWarning =
    isWorldStateSnapshot && lastSyncedAtMs
      ? `正在使用上次同步快照（${formatBeijingShortDateTime(lastSyncedAtMs)}），实时数据暂未连通，提醒评估已暂停`
      : null

  const staticSourceWarning =
    dataHealth.dict.status === 'error'
      ? '远端简中主词典暂不可用，部分节点与词条正使用本地兜底'
      : dataHealth.dict.status === 'fallback'
        ? '远端简中主词典暂未连通，当前正使用本地缓存与内置词库'
        : dataHealth.regions.status === 'error'
          ? '星图节点表暂不可用，部分节点暂以原始代号显示'
          : null

  const effectiveWarning = snapshotWarning ?? syncWarning ?? staticSourceWarning

  const visibleCount = CARD_IDS.filter((id) => cardVisibility[id]).length
  const totalCount = CARD_IDS.length
  const refreshDisabled = isRefreshing || cooldownRemainingSec > 0
  const refreshTooltip = lastSyncedAtMs
    ? isWorldStateSnapshot
      ? `上次同步：${formatBeijingClock(lastSyncedAtMs)}（离线快照）· 每 60 秒自动更新（点击重试实时连接）`
      : cooldownRemainingSec > 0
        ? `上次同步：${formatBeijingClock(lastSyncedAtMs)} · 每 60 秒自动更新（冷却剩余 ${cooldownRemainingSec} 秒）`
        : `上次同步：${formatBeijingClock(lastSyncedAtMs)} · 每 60 秒自动更新（点击立即刷新）`
    : '正在连接官方与社区实时数据源 · 每 60 秒自动更新'
  const effectiveEditMode = !isMobile && isEditMode
  const refreshMarkState: StatusMarkState = isRefreshing
    ? 'loading'
    : justSynced
      ? 'success'
      : isWorldStateSnapshot || Boolean(syncWarning)
        ? 'error'
        : 'idle'

  const isCurrentlyDark =
    themeMode === 'dark' || (themeMode === 'system' && systemPrefersDark)

  const handleToggleLightDark = () => {
    // 无论当前为显式模式还是跟随系统，始终切换为当前实际渲染明暗态的相反显式模式，以日食按钮为圆心径向扩散
    const renderedDark =
      typeof document !== 'undefined'
        ? document.documentElement.classList.contains('dark')
        : isCurrentlyDark
    transitionThemeMode(renderedDark ? 'light' : 'dark', themeToggleBtnRef.current)
  }

  return (
    <header
      className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-200 ${
        effectiveEditMode
          ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_6%,var(--bg-header))]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-header)]'
      }`}
    >
      <div className="relative mx-auto max-w-7xl px-4 py-3 sm:px-6 sm:py-3.5">
        {/* 浏览态主顶栏（决定恒定高度，进入编辑态时原地淡隐，0px 高度变化） */}
        <div
          aria-hidden={effectiveEditMode}
          inert={effectiveEditMode ? true : undefined}
          className={`flex flex-wrap items-center justify-between gap-2 transition-[opacity,transform] duration-200 ease-out sm:gap-2.5 lg:flex-nowrap motion-reduce:transition-none ${
            effectiveEditMode
              ? 'pointer-events-none -translate-y-1 opacity-0'
              : 'translate-y-0 opacity-100'
          }`}
        >
          {/* 左侧品牌标题（Solwatch - 观星台 星轨日蚀几何徽标） */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-item)] bg-[var(--bg-panel)] text-[var(--accent)] ring-1 ring-[var(--border-subtle)] sm:h-10 sm:w-10">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="h-5 w-5 sm:h-[22px] sm:w-[22px]"
              >
                <ellipse
                  cx="12"
                  cy="12"
                  rx="9.25"
                  ry="4.25"
                  transform="rotate(-28 12 12)"
                  stroke="currentColor"
                  strokeOpacity="0.48"
                  strokeWidth="1.75"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="4.25"
                  stroke="currentColor"
                  strokeWidth="1.75"
                />
                <circle cx="12" cy="12" r="1.35" fill="currentColor" />
                <circle cx="18.6" cy="8.45" r="1.45" fill="currentColor" />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[17px] font-bold leading-tight tracking-[-0.015em] text-[var(--text-primary)] sm:text-[18px]">
                  Solwatch - 观星台
                </h1>
                <BetaVersionBadge disabled={effectiveEditMode} />
              </div>
              <p
                title="个性化warframe工具箱（信息查看提醒初版）"
                className="wf-meta mt-0.5 truncate text-[var(--text-secondary)]"
              >
                个性化warframe工具箱（信息查看提醒初版）
              </p>
            </div>
          </div>

          {/* 顶栏双页分段切换器（实时信息 / 长期信息） */}
          <nav
            aria-label="页面分类切换"
            className="order-3 w-full sm:order-none sm:w-auto sm:shrink-0"
          >
            <RubberSegment<DashboardPageId>
              items={PAGE_SEGMENT_ITEMS}
              value={activePage}
              onChange={handlePageChange}
              asTabs
              fullWidth={isMobile}
              equalSlots
              radius={999}
              inset={3}
              size="sm"
              aria-label="信息页面切换"
              className="[--rs-h:32px]"
            />
          </nav>

          {/* 右侧时间与操作区（北京时间与刷新退回轻盈无框/幽灵态，打破胶囊同权排队感） */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-nowrap sm:gap-1.5 lg:gap-2">
            {/* 实时北京时间显示（轻盈无框极简态，悬停提示北京时间） */}
            <div
              className="wf-body inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap px-1 text-[var(--text-secondary)] tabular-nums sm:px-1.5"
              title="所有重置时间与具体时刻均按北京时间（UTC+8）换算"
            >
              <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span className="font-semibold text-[var(--text-primary)]">
                {formatBeijingClock(nowMs)}
              </span>
            </div>

          {/* 立即刷新（M12.5 StatusMark 三态单 SVG 形变，纯图标极简按钮） */}
          <button
            type="button"
            onClick={onManualRefresh}
            onMouseEnter={() => setHoveredBtn('refresh')}
            onMouseLeave={() => setHoveredBtn((cur) => (cur === 'refresh' ? null : cur))}
            disabled={refreshDisabled}
            aria-label={
              justSynced
                ? '已同步最新状态'
                : isRefreshing
                  ? '正在同步世界状态'
                  : cooldownRemainingSec > 0
                    ? `刷新冷却中（${cooldownRemainingSec}s）`
                    : '立即刷新'
            }
            title={refreshTooltip}
            className={`wf-body inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-full transition-colors disabled:cursor-not-allowed tabular-nums ${
              cooldownRemainingSec > 0 && !justSynced && !isRefreshing
                ? 'px-2'
                : 'w-8'
            } ${
              justSynced
                ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                : refreshMarkState === 'error'
                  ? 'font-normal text-[var(--status-danger-text)] hover:bg-[var(--status-danger-bg)] disabled:opacity-55'
                  : 'font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] disabled:opacity-55'
            }`}
          >
            <StatusMark
              status={refreshMarkState}
              hovered={hoveredBtn === 'refresh' && !refreshDisabled}
              size={14}
              strokeWidth={1.75}
              className={
                refreshMarkState === 'loading'
                  ? 'text-[var(--accent)]'
                  : refreshMarkState === 'success'
                    ? 'text-[var(--accent-text)]'
                    : refreshMarkState === 'error'
                      ? 'text-[var(--status-danger-dot)]'
                      : 'text-[var(--text-muted)]'
              }
            />
            {cooldownRemainingSec > 0 && !justSynced && !isRefreshing && (
              <span className="wf-micro text-[var(--text-secondary)]">
                {cooldownRemainingSec}s
              </span>
            )}
          </button>

          <span
            aria-hidden="true"
            className="mx-0.5 hidden h-4 w-px bg-[var(--border-subtle)] sm:inline-block"
          />

          {/* 编辑布局 / 锁定布局 切换按钮（悬停/聚焦预加载碎纸机分块，确保首次点击即播完整滑入动效） */}
          {!isMobile && (
            <button
              type="button"
              onClick={toggleEditMode}
              onMouseEnter={() => {
                setHoveredBtn('edit')
                onPreloadShredderDock?.()
              }}
              onMouseLeave={() => setHoveredBtn((cur) => (cur === 'edit' ? null : cur))}
              onFocus={onPreloadShredderDock}
              aria-pressed={effectiveEditMode}
              title={
                effectiveEditMode
                  ? '点击完成并锁定当前布局'
                  : '开启自由拖拽与卡片尺寸缩放'
              }
              className={`wf-body inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 font-semibold transition ${
                effectiveEditMode
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent-ring)] hover:bg-[var(--accent-soft-hover)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel)]'
              }`}
            >
              {effectiveEditMode ? (
                <>
                  <AnimatedLockIcon
                    size={14}
                    strokeWidth={1.75}
                    active={hoveredBtn === 'edit'}
                  />
                  <span>锁定布局</span>
                </>
              ) : (
                <>
                  <AnimatedLayoutGridIcon
                    size={14}
                    strokeWidth={1.75}
                    active={hoveredBtn === 'edit'}
                    className="text-[var(--text-secondary)]"
                  />
                  <span>布局</span>
                </>
              )}
            </button>
          )}

          {/* 提醒设置直达 + 右键全局勿扰快捷开关（正常启用规则时用 6px 状态小圆点极简提示） */}
          <button
            type="button"
            aria-controls={isSettingsOpen ? 'wf-settings-drawer' : undefined}
            onMouseEnter={() => {
              setHoveredBtn('alerts')
              onPreloadSettingsDrawer?.()
            }}
            onMouseLeave={() => setHoveredBtn((cur) => (cur === 'alerts' ? null : cur))}
            onFocus={onPreloadSettingsDrawer}
            onClick={() => {
              setSettingsTab('alerts')
              setSettingsOpen(true)
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              toggleDndEnabled()
            }}
            title={
              quietConfig.dndEnabled
                ? '全局勿扰已开启（点击打开提醒设置，右键快捷恢复提醒）'
                : isSilencedNow
                  ? '当前处于北京时间免打扰时段内（点击打开提醒设置，右键快捷开启全局勿扰）'
                  : activeRuleCount > 0
                    ? `提醒运行中：已启用 ${activeRuleCount} 条规则（点击打开提醒设置，右键快捷切换勿扰）`
                    : '点击打开提醒设置（右键快捷切换全局勿扰）'
            }
            className={`wf-body inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 font-semibold transition ${
              isSilencedNow
                ? 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-text)] hover:bg-[var(--status-warning-bg-hover)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel)]'
            }`}
          >
            {isSilencedNow ? (
              <>
                <BellOff className="h-3.5 w-3.5" />
                <span>{quietConfig.dndEnabled ? '勿扰中' : '静默时段'}</span>
              </>
            ) : (
              <>
                <span className="relative inline-flex items-center">
                  <AnimatedBellIcon
                    size={14}
                    strokeWidth={1.75}
                    active={hoveredBtn === 'alerts'}
                    className="text-[var(--text-secondary)]"
                  />
                  {activeRuleCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)] ring-1 ring-[var(--bg-card)]"
                    />
                  )}
                </span>
                <span className="inline-flex items-baseline tabular-nums">
                  {activeRuleCount > 0 ? (
                    <>
                      <span>提醒 (</span>
                      <SlidingNumber value={activeRuleCount} />
                      <span>)</span>
                    </>
                  ) : (
                    '提醒'
                  )}
                </span>
              </>
            )}
          </button>

          {/* 右侧设置抽屉按钮 */}
          <button
            type="button"
            onMouseEnter={() => {
              setHoveredBtn('settings')
              onPreloadSettingsDrawer?.()
            }}
            onMouseLeave={() => setHoveredBtn((cur) => (cur === 'settings' ? null : cur))}
            onFocus={onPreloadSettingsDrawer}
            onClick={() => setSettingsOpen(true)}
            aria-expanded={isSettingsOpen}
            aria-controls={isSettingsOpen ? 'wf-settings-drawer' : undefined}
            title="打开面板显示布局与提醒规则设置"
            className="wf-body inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel)]"
          >
            <AnimatedSlidersIcon
              size={14}
              strokeWidth={1.75}
              active={hoveredBtn === 'settings'}
              className="text-[var(--text-secondary)]"
            />
            <span>设置</span>
            {visibleCount < totalCount && (
              <span className="wf-micro inline-flex h-4 items-center rounded-full bg-[var(--bg-panel)] px-1.5 text-[var(--text-secondary)]">
                {visibleCount}/{totalCount}
              </span>
            )}
          </button>

          {/* 浅色 / 深色 二态一键切换按钮（日食弯月真透明镂空变形动效；抽屉内保留三态「跟随系统」） */}
          <button
            ref={themeToggleBtnRef}
            data-theme-toggle-btn="true"
            type="button"
            onClick={handleToggleLightDark}
            title={
              isCurrentlyDark
                ? '外观：深色模式（点击切换至浅色模式）'
                : '外观：浅色模式（点击切换至深色模式）'
            }
            aria-label={
              isCurrentlyDark
                ? '当前外观：深色模式，点击切换至浅色模式'
                : '当前外观：浅色模式，点击切换至深色模式'
            }
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
          >
            <ThemeEclipseIcon isDark={isCurrentlyDark} size={18} />
          </button>
        </div>
        </div>

        {/* 编辑态原地平滑替换层（严格 absolute inset-0，单行自动收短截断，绝不撑高 <header>） */}
        {!isMobile && (
          <div
            aria-hidden={!effectiveEditMode}
            inert={!effectiveEditMode ? true : undefined}
            className={`absolute inset-0 flex items-center justify-between gap-3 px-4 transition-[opacity,transform] duration-200 ease-out sm:px-6 motion-reduce:transition-none ${
              effectiveEditMode
                ? 'pointer-events-auto translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-1 opacity-0'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-item)] bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] sm:h-10 sm:w-10">
                <AnimatedLayoutGridIcon
                  size={18}
                  strokeWidth={1.75}
                  active={effectiveEditMode}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="shrink-0 whitespace-nowrap text-[16px] font-bold leading-tight tracking-[-0.015em] text-[var(--accent-text)] sm:text-[17px]">
                    布局编辑模式
                  </span>
                  <span className="wf-badge bg-[var(--bg-panel)] text-[var(--text-primary)]">
                    {activePageLabel}
                  </span>
                  <span className="wf-badge hidden bg-[var(--accent-soft)] text-[var(--accent-text)] md:inline-flex">
                    {rowAlignMode ? '同行对齐' : '自由拼图'}
                  </span>
                </div>
                <p
                  title={
                    rowAlignMode
                      ? '拖动卡片换位，拖过右侧竖向碎纸线可收纳，拖动左右边调宽，拖动底边可同步调整整行高度。'
                      : '拖动卡片换位，拖过右侧竖向碎纸线可收纳，拖动四边及右下角可 4px 精细 5 向缩放（自动实时保存）。'
                  }
                  className="wf-meta mt-0.5 truncate text-[var(--text-secondary)]"
                >
                  {rowAlignMode
                    ? '拖动换位 · 拖至右侧收纳 · 左右调宽 · 底边调整行高'
                    : '拖动换位 · 拖至右侧收纳 · 四边及右下角 4px 精细缩放'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <div className="inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3">
                <span className="wf-body font-semibold text-[var(--text-primary)]">
                  同行对齐
                </span>
                <FlipSwitch
                  size="sm"
                  checked={rowAlignMode}
                  onChange={setRowAlignMode}
                  ariaLabel="切换同行对齐自动贴合行高模式"
                />
              </div>
              <HoldButton
                onConfirm={() => resetPageLayoutToDefault(activePage)}
                holdDurationMs={650}
                tone="danger"
                title={`长按以恢复「${activePageLabel}」默认布局（防误触）`}
                ariaLabel={`长按恢复${activePageLabel}默认布局`}
                className="wf-body inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--status-danger-border)] hover:text-[var(--status-danger-text)]"
              >
                {({ isHolding }) => (
                  <>
                    <RotateCcw className="h-3 w-3 shrink-0" />
                    <span>{isHolding ? '继续按住...' : '长按恢复本页默认'}</span>
                  </>
                )}
              </HoldButton>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="wf-body inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-solid)] px-3.5 font-semibold text-[var(--accent-on-solid)] transition hover:bg-[var(--accent-solid-hover)]"
              >
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>完成并锁定</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 编辑态底部 2px 细主色指示线（绝对定位，不占用任何文档流高度） */}
      {!isMobile && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)] transition-opacity duration-200 motion-reduce:transition-none ${
            effectiveEditMode ? 'opacity-80' : 'opacity-0'
          }`}
        />
      )}

      {/* 顶栏下方更新提示横条（桌面端展示外壳/热更提示，纯 Web 端展示新版本刷新提示） */}
      <HotUpdateBanner />

      {/* 顶部轻提示条（离线快照态、后台同步波动或静态主词典降级提示，绑定独立低饱和状态语义色） */}
      {effectiveWarning && (
        <div className="wf-status-warning-banner wf-body border-t px-4 py-1.5 sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span className="inline-flex min-w-0 items-center gap-2 font-semibold">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-warning-dot)]"
              />
              <span className="truncate">{effectiveWarning}</span>
            </span>
            <button
              type="button"
              disabled={refreshDisabled}
              onClick={onManualRefresh}
              className="wf-micro inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--status-warning-border)] bg-[var(--bg-card)] px-2.5 py-0.5 font-semibold text-[var(--status-warning-text)] transition hover:bg-[var(--status-warning-bg-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
              <span>重试</span>
            </button>
          </div>
        </div>
      )}
    </header>
  )
}
