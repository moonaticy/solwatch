import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { ArrowUp } from 'lucide-react'
import {
  GRID_BREAKPOINTS,
  GRID_COLS,
  PAGE_CARD_IDS,
  groupCardsIntoRows,
  type ArchimedeaSubId,
  type AreaBountySubId,
  type CardId,
  type PlainBountySubId,
} from '../../store/defaultLayouts'
import { useLayoutStore } from '../../store/useLayoutStore'

export interface DashboardTocSidebarProps {
  headerHeight: number
}

interface TocToken {
  id: CardId
  label: string
}

interface TocRowGroup {
  id: string
  cardIds: CardId[]
  primaryCardId: CardId
  tokens: TocToken[]
  fullLabel: string
  subtitle: string | null
  useShortLabels: boolean
  groupY: number
}

const TOC_CARD_LABELS: Record<CardId, string> = {
  openWorlds: '世界状态',
  fissures: '虚空裂缝',
  areaBounties: '区域赏金',
  fornaxBounties: '熔城赏金',
  plainBounties: '平原赏金',
  archimedea: '科研',
  circuit: '无尽回廊',
  arbitration: '仲裁',
  alerts: '警报',
  invasions: '入侵',
  voidTrader: '虚空商人',
  vendorWeapons: '武器兑换',
  archonHunt: '执刑官猎杀',
  sortie: '突击',
  incursions: '钢铁侵袭',
  syndicates: '集团任务',
  nightwave: '午夜电波',
  steelPath: '钢铁精华兑换（Teshin）',
  calendar1999: '1999 日历',
  clanInitiative: '氏族每周倡议',
}

/** 同行 ≥ 4 张卡或总字数超阈值时自动启用的紧凑短名 */
const TOC_CARD_SHORT_LABELS: Record<CardId, string> = {
  openWorlds: '世界',
  fissures: '裂缝',
  areaBounties: '区域',
  fornaxBounties: '熔城',
  plainBounties: '平原',
  archimedea: '科研',
  circuit: '回廊',
  arbitration: '仲裁',
  alerts: '警报',
  invasions: '入侵',
  incursions: '侵袭',
  voidTrader: '商人',
  vendorWeapons: '武器',
  archonHunt: '执刑官',
  sortie: '突击',
  syndicates: '集团',
  nightwave: '电波',
  steelPath: '精华兑换',
  calendar1999: '日历',
  clanInitiative: '倡议',
}

const AREA_SUB_TOC_LABELS: Record<AreaBountySubId, string> = {
  zariman: '扎里曼',
  sanctum: '解剖圣所',
  hex: '1999',
}

const PLAIN_SUB_TOC_LABELS: Record<PlainBountySubId, string> = {
  cetus: '夜灵平野',
  solaris: '奥布山谷',
  deimos: '魔胎之境',
}

const ARCHIMEDEA_SUB_TOC_LABELS: Record<ArchimedeaSubId, string> = {
  deep: '深层(圣所)',
  temporal: '时光(1999)',
}

const MULTI_CARD_SHORT_CHAR_THRESHOLD = 15

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function getGroupElementTop(cardIds: readonly CardId[]): number | null {
  let minTop = Number.POSITIVE_INFINITY
  for (const cardId of cardIds) {
    const el = document.querySelector<HTMLElement>(`[data-card-id="${cardId}"]`)
    if (!el) continue
    const top = el.getBoundingClientRect().top
    if (top < minTop) {
      minTop = top
    }
  }
  return Number.isFinite(minTop) ? minTop : null
}

/**
 * 常驻左侧目录栏（动态按行聚合 + 三档详/简自适应 + rAF Scroll-Spy + 平滑跳转）：
 * - 动态读取当前桌面断点（>=1100px 读 lg，1024px–1099px 读 md）坐标并过滤隐藏卡片，按 ROW_GROUP_Y_TOLERANCE 合并同行卡片；
 * - 三档自适应：独占整行展示主副双行详态（动态读取子栏排序与显隐）、同行 2–3 张卡防拆词紧凑单/双行、同行 ≥ 4 张卡或总字数超阈值自动切换短名；
 * - 严格遵循 Bento v3.0 规范：196px 宽、20px 圆角、纯色不透明 --bg-card。
 */
export const DashboardTocSidebar = memo(function DashboardTocSidebar({
  headerHeight,
}: DashboardTocSidebarProps) {
  const [useLgBreakpoint, setUseLgBreakpoint] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerWidth >= GRID_BREAKPOINTS.lg
      : true,
  )

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return
    }
    const mq = window.matchMedia(`(min-width: ${GRID_BREAKPOINTS.lg}px)`)
    const sync = () => setUseLgBreakpoint(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const activePage = useLayoutStore((s) => s.activePage)
  const desktopLayouts = useLayoutStore((s) =>
    useLgBreakpoint ? s.layouts.lg : s.layouts.md,
  )
  const cardVisibility = useLayoutStore((s) => s.cardVisibility)
  const rowAlignMode = useLayoutStore((s) => s.rowAlignMode)
  const isEditMode = useLayoutStore((s) => s.isEditMode)
  const areaBountiesOrder = useLayoutStore((s) => s.areaBountiesConfig.order)
  const areaBountiesHidden = useLayoutStore((s) => s.areaBountiesConfig.hidden)
  const plainBountiesOrder = useLayoutStore((s) => s.plainBountiesConfig.order)
  const plainBountiesHidden = useLayoutStore((s) => s.plainBountiesConfig.hidden)
  const archimedeaOrder = useLayoutStore((s) => s.archimedeaGroupConfig.order)
  const archimedeaHidden = useLayoutStore((s) => s.archimedeaGroupConfig.hidden)

  const soloSubtitleMap = useMemo<Partial<Record<CardId, string>>>(() => {
    const areaHiddenSet = new Set(areaBountiesHidden)
    const areaSub = areaBountiesOrder
      .filter((id) => !areaHiddenSet.has(id))
      .map((id) => AREA_SUB_TOC_LABELS[id])
      .join(' · ')

    const plainHiddenSet = new Set(plainBountiesHidden)
    const plainSub = plainBountiesOrder
      .filter((id) => !plainHiddenSet.has(id))
      .map((id) => PLAIN_SUB_TOC_LABELS[id])
      .join(' · ')

    const archHiddenSet = new Set(archimedeaHidden)
    const archSub = archimedeaOrder
      .filter((id) => !archHiddenSet.has(id))
      .map((id) => ARCHIMEDEA_SUB_TOC_LABELS[id])
      .join(' · ')

    return {
      areaBounties: areaSub || undefined,
      fornaxBounties: 'Tau 星系',
      plainBounties: plainSub || undefined,
      archimedea: archSub || undefined,
      voidTrader: "Baro Ki'Teer",
      arbitration: '排期列表',
      nightwave: '精英 / 每周 / 每日',
      steelPath: '每周轮换与固定限购',
    }
  }, [
    areaBountiesOrder,
    areaBountiesHidden,
    plainBountiesOrder,
    plainBountiesHidden,
    archimedeaOrder,
    archimedeaHidden,
  ])

  const tocGroups = useMemo<TocRowGroup[]>(() => {
    const visibleIds = PAGE_CARD_IDS[activePage].filter(
      (id) => cardVisibility[id],
    )
    const rows = groupCardsIntoRows(visibleIds, desktopLayouts, GRID_COLS.lg)

    return rows.map((row) => {
      const isSolo = row.cardIds.length === 1
      const totalFullChars = row.cardIds.reduce(
        (sum, id) => sum + TOC_CARD_LABELS[id].length,
        0,
      )
      const useShortLabels =
        !isSolo &&
        (row.cardIds.length >= 4 ||
          totalFullChars > MULTI_CARD_SHORT_CHAR_THRESHOLD)
      const labelMap = useShortLabels ? TOC_CARD_SHORT_LABELS : TOC_CARD_LABELS

      return {
        id: row.id,
        cardIds: row.cardIds,
        primaryCardId: row.cardIds[0],
        tokens: row.cardIds.map((id) => ({ id, label: labelMap[id] })),
        fullLabel: row.cardIds.map((id) => TOC_CARD_LABELS[id]).join(' / '),
        subtitle: isSolo ? (soloSubtitleMap[row.cardIds[0]] ?? null) : null,
        useShortLabels,
        groupY: row.groupY,
      }
    })
  }, [activePage, desktopLayouts, cardVisibility, soloSubtitleMap])

  const [activeGroupId, setActiveGroupId] = useState<string>(
    () => tocGroups[0]?.id ?? '',
  )
  const [showBackToTop, setShowBackToTop] = useState<boolean>(false)
  const clickLockUntilRef = useRef<number>(0)
  const navRef = useRef<HTMLElement | null>(null)
  const itemBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const [indicatorRect, setIndicatorRect] = useState<{
    top: number
    height: number
    ready: boolean
    animated: boolean
  }>({ top: 0, height: 0, ready: false, animated: false })

  // M12：测量激活目录项坐标并驱动共享滑动高亮指示条（首帧直接定位，后续变更丝滑滑行）
  useLayoutEffect(() => {
    const updateIndicator = (allowAnimate: boolean) => {
      const btn = itemBtnRefs.current.get(activeGroupId)
      if (!btn) {
        setIndicatorRect((prev) => (prev.ready ? { ...prev, ready: false } : prev))
        return
      }
      const nextTop = Math.round(btn.offsetTop)
      const nextHeight = Math.round(btn.offsetHeight)
      setIndicatorRect((prev) => {
        if (prev.ready && prev.top === nextTop && prev.height === nextHeight) {
          return prev
        }
        return {
          top: nextTop,
          height: nextHeight,
          ready: true,
          animated: allowAnimate && prev.ready,
        }
      })
    }

    updateIndicator(true)

    const navEl = navRef.current
    if (!navEl || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      updateIndicator(false)
    })
    ro.observe(navEl)
    return () => ro.disconnect()
  }, [activeGroupId, tocGroups])

  // 当目录项变化时保证 activeGroupId 始终指向有效行
  useEffect(() => {
    if (tocGroups.length === 0) return
    setActiveGroupId((prev) =>
      tocGroups.some((g) => g.id === prev) ? prev : tocGroups[0].id,
    )
  }, [tocGroups])

  // requestAnimationFrame 节流 Scroll-Spy：高亮视口上部对应的目录行 + 检测回到顶部按钮显隐
  useEffect(() => {
    if (tocGroups.length === 0) return

    let rafId = 0

    const syncFromScroll = () => {
      rafId = 0
      const scrollY = window.scrollY
      setShowBackToTop(scrollY > 240)

      if (performance.now() < clickLockUntilRef.current) {
        return
      }

      const docEl = document.documentElement
      const nearBottom =
        scrollY > 80 && scrollY + window.innerHeight >= docEl.scrollHeight - 24
      if (nearBottom) {
        const lastId = tocGroups[tocGroups.length - 1]?.id
        if (lastId) setActiveGroupId(lastId)
        return
      }

      const viewportOffset = Math.min(
        260,
        Math.max(120, Math.round(window.innerHeight * 0.34)),
      )
      const activationLine = headerHeight + viewportOffset
      let currentId = tocGroups[0].id

      for (const group of tocGroups) {
        const top = getGroupElementTop(group.cardIds)
        if (top !== null && top <= activationLine) {
          currentId = group.id
        }
      }

      setActiveGroupId(currentId)
    }

    const scheduleSync = () => {
      if (rafId !== 0) return
      rafId = window.requestAnimationFrame(syncFromScroll)
    }

    const onScrollEnd = () => {
      clickLockUntilRef.current = 0
      scheduleSync()
    }

    // 首次挂载及布局变更后等待一帧确保网格 DOM 坐标就绪
    scheduleSync()
    window.addEventListener('scroll', scheduleSync, { passive: true })
    window.addEventListener('resize', scheduleSync, { passive: true })
    window.addEventListener('scrollend', onScrollEnd, { passive: true })

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', scheduleSync)
      window.removeEventListener('resize', scheduleSync)
      window.removeEventListener('scrollend', onScrollEnd)
    }
  }, [tocGroups, headerHeight, rowAlignMode, isEditMode])

  const handleJumpToGroup = useCallback(
    (group: TocRowGroup) => {
      const top = getGroupElementTop(group.cardIds)
      if (top === null) return

      setActiveGroupId(group.id)
      clickLockUntilRef.current = performance.now() + 650

      const targetY = Math.max(0, Math.round(window.scrollY + top - headerHeight - 16))
      window.scrollTo({
        top: targetY,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      })
    },
    [headerHeight],
  )

  const handleBackToTop = useCallback(() => {
    if (tocGroups[0]) {
      setActiveGroupId(tocGroups[0].id)
      clickLockUntilRef.current = performance.now() + 650
    }
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }, [tocGroups])

  if (tocGroups.length === 0) {
    return null
  }

  return (
    <aside
      aria-label="页面目录导航"
      className="fixed left-4 z-15 flex w-[196px] flex-col rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 shadow-[var(--shadow-card)] transition-[top] duration-200"
      style={{
        top: 'calc(var(--wf-header-h, 68px) + 16px)',
        maxHeight: 'calc(100vh - var(--wf-header-h, 68px) - 32px)',
      }}
    >
      <div className="wf-meta shrink-0 select-none px-2 pb-1.5 pt-0.5 font-semibold text-[var(--text-secondary)]">
        目录
      </div>

      <nav
        ref={navRef}
        aria-label="面板模块目录"
        className="wf-scroll-area relative flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto"
      >
        {/* M12：共享滑动激活指示条（单一圆角柔底 + 2.5px 左侧主题竖条随滚动/点击丝滑滑行） */}
        <span
          aria-hidden="true"
          data-animated={indicatorRect.animated ? 'true' : 'false'}
          className="wf-toc-indicator"
          style={{
            transform: `translateY(${indicatorRect.top}px)`,
            height: `${indicatorRect.height}px`,
            opacity: indicatorRect.ready ? 1 : 0,
          }}
        />
        {tocGroups.map((group) => {
          const isActive = activeGroupId === group.id
          return (
            <button
              key={group.id}
              ref={(el) => {
                if (el) {
                  itemBtnRefs.current.set(group.id, el)
                } else {
                  itemBtnRefs.current.delete(group.id)
                }
              }}
              type="button"
              aria-current={isActive ? 'location' : undefined}
              title={group.useShortLabels ? group.fullLabel : undefined}
              onClick={() => handleJumpToGroup(group)}
              className={`wf-body relative z-10 w-full cursor-pointer rounded-[var(--radius-item)] px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                isActive
                  ? 'font-semibold text-[var(--accent-text)]'
                  : 'font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]'
              }`}
            >
              {group.cardIds.length === 1 ? (
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{group.tokens[0]?.label}</span>
                  {group.subtitle && (
                    <span
                      title={group.subtitle}
                      className={`mt-0.5 truncate text-[11px] leading-tight font-normal ${
                        isActive
                          ? 'text-[var(--text-primary)]/85'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {group.subtitle}
                    </span>
                  )}
                </span>
              ) : (
                <span className="flex flex-wrap items-baseline leading-[1.45]">
                  {group.tokens.map((token, idx) => (
                    <span
                      key={token.id}
                      className="inline-block whitespace-nowrap"
                    >
                      {token.label}
                      {idx < group.tokens.length - 1 && (
                        <span
                          aria-hidden="true"
                          className="mx-1 font-normal text-[var(--text-muted)]"
                        >
                          /
                        </span>
                      )}
                    </span>
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* 底部极轻「回到顶部」迷你按钮（滚动超过 240px 后平滑展开） */}
      <div
        className="wf-collapse shrink-0"
        data-open={showBackToTop ? 'true' : 'false'}
      >
        <div className="wf-collapse-inner">
          <div className="mt-2 border-t border-[var(--border-hairline)] pt-2">
            <button
              type="button"
              tabIndex={showBackToTop ? 0 : -1}
              onClick={handleBackToTop}
              className="wf-meta flex w-full cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-item)] py-1.5 font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              <span>回到顶部</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  )
})
