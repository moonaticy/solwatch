import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react'
import {
  Responsive,
  verticalCompactor,
  type LayoutItem,
  type ResponsiveLayouts,
} from 'react-grid-layout'
import { Eye, SlidersHorizontal } from 'lucide-react'
import type { DashboardDataState } from '../../hooks/useDashboardData'
import {
  ARCHIMEDEA_COLLAPSED_MIN_H,
  CALENDAR_1999_COMPACT_MIN_H,
  CIRCUIT_COLLAPSED_MIN_H,
  COLLAPSED_STRIP_MAX_H,
  DEFAULT_ARCHIMEDEA_CONFIG,
  DEFAULT_CALENDAR_1999_CONFIG,
  DEFAULT_CIRCUIT_CONFIG,
  DEFAULT_LAYOUTS,
  DEFAULT_VOID_TRADER_CONFIG,
  GRID_BREAKPOINT_KEYS,
  GRID_BREAKPOINTS,
  GRID_COLS,
  GRID_MARGIN,
  GRID_ROW_HEIGHT,
  PAGE_CARD_IDS,
  VOID_TRADER_AWAY_MIN_H,
  computeGridPixelHeight,
  getCardPage,
  groupCardsIntoRows,
  inferBreakpointFromWidth,
  isCardId,
  isGridBreakpoint,
  type CardId,
  type CardRowGroup,
  type GridBreakpoint,
} from '../../store/defaultLayouts'
import { useLayoutStore } from '../../store/useLayoutStore'
import { AlertsCard } from '../cards/AlertsCard'
import { ArbitrationCard } from '../cards/ArbitrationCard'
import { ArchimedeaGroupCard } from '../cards/ArchimedeaGroupCard'
import { ArchonHuntCard } from '../cards/ArchonHuntCard'
import { AreaBountiesCard } from '../cards/AreaBountiesCard'
import { Calendar1999Card } from '../cards/Calendar1999Card'
import {
  CardLayoutProvider,
  deriveHeightTier,
  deriveWidthTier,
  type CardLayoutContextValue,
} from '../cards/CardLayoutContext'
import { CircuitCard } from '../cards/CircuitCard'
import { ClanInitiativeCard } from '../cards/ClanInitiativeCard'
import { FissuresCard } from '../cards/FissuresCard'
import { FornaxBountiesCard } from '../cards/FornaxBountiesCard'
import { IncursionsCard } from '../cards/IncursionsCard'
import { InvasionsCard } from '../cards/InvasionsCard'
import { NightwaveCard } from '../cards/NightwaveCard'
import { OpenWorldsCard } from '../cards/OpenWorldsCard'
import { PlainBountiesCard } from '../cards/PlainBountiesCard'
import { SortieCard } from '../cards/SortieCard'
import { SteelPathShopCard } from '../cards/SteelPathShopCard'
import { SyndicatesCard } from '../cards/SyndicatesCard'
import { VendorWeaponsCard } from '../cards/VendorWeaponsCard'
import { VoidTraderCard } from '../cards/VoidTraderCard'
import type { ShredderDockHandle } from '../ui/ShredderDock'

export interface DashboardGridProps {
  dashboard: DashboardDataState
  nowMs: number
  isMobile: boolean
  shredderDockRef?: RefObject<ShredderDockHandle | null>
}

interface LiveResizeState {
  cardId: CardId
  w: number
  h: number
  rowPeerIds?: readonly CardId[]
}

interface ActiveRowResizeSession {
  anchorCardId: CardId
  rowCardIds: readonly CardId[]
  initialH: number
  rowMinH: number
}

interface RowAlignCardOptions {
  isRowAlignBrowse: boolean
  hasPinnedRowHeight: boolean
  pinnedRowHeightPx: number | null
  isAnchoredScrollCard: boolean
  soloScrollMaxHeightPx: number | null
  isSoloInRow: boolean
  rowCardIds: readonly CardId[]
}

function reconcileRowAlignPinnedH(
  prevRows: readonly CardRowGroup[],
  nextRows: readonly CardRowGroup[],
  prevPinned: Partial<Record<CardId, number>>,
  movedCardIds: ReadonlySet<CardId>,
  explicitRowPin?: { anchorId: CardId; targetH: number },
): Partial<Record<CardId, number>> {
  const prevRowSizeByCard = new Map<CardId, number>()
  for (const row of prevRows) {
    for (const id of row.cardIds) {
      prevRowSizeByCard.set(id, row.cardIds.length)
    }
  }

  const nextPinned: Partial<Record<CardId, number>> = {}

  for (const row of nextRows) {
    if (explicitRowPin && row.cardIds.includes(explicitRowPin.anchorId)) {
      for (const id of row.cardIds) {
        nextPinned[id] = explicitRowPin.targetH
      }
      continue
    }

    if (row.cardIds.length === 1) {
      const onlyId = row.cardIds[0]
      const prevSize = prevRowSizeByCard.get(onlyId) ?? 1
      // 从多卡行拆出/挤出独占新行时，清除继承的整行定高；原本就独占行则保留自身定高
      if (prevSize <= 1 && typeof prevPinned[onlyId] === 'number') {
        nextPinned[onlyId] = prevPinned[onlyId]
      }
      continue
    }

    // 多卡行：优先按未移动的「目标行原住民」决定该行高度规则
    const natives = row.cardIds.filter((id) => !movedCardIds.has(id))
    if (natives.length > 0) {
      const nativePinnedValues = natives
        .map((id) => prevPinned[id])
        .filter((v): v is number => typeof v === 'number')
      if (nativePinnedValues.length > 0) {
        const adoptedH = Math.max(...nativePinnedValues)
        for (const id of row.cardIds) {
          nextPinned[id] = adoptedH
        }
      }
      // 若目标行原住民均为自然高，则整行保持自然高（不写入 nextPinned）
    } else {
      const allPinned = row.cardIds
        .map((id) => prevPinned[id])
        .filter((v): v is number => typeof v === 'number')
      if (allPinned.length === row.cardIds.length) {
        const adoptedH = Math.max(...allPinned)
        for (const id of row.cardIds) {
          nextPinned[id] = adoptedH
        }
      }
    }
  }

  return nextPinned
}

function extractClientPoint(event: unknown): { x: number; y: number } | null {
  if (!event || typeof event !== 'object') return null
  const rec = event as { clientX?: unknown; clientY?: unknown }
  if (typeof rec.clientX === 'number' && typeof rec.clientY === 'number') {
    return { x: rec.clientX, y: rec.clientY }
  }
  return null
}

export function DashboardGrid({
  dashboard,
  nowMs,
  isMobile,
  shredderDockRef,
}: DashboardGridProps) {
  const outerRef = useRef<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState<number>(0)
  const [liveResize, setLiveResize] = useState<LiveResizeState | null>(null)
  const [hoveredRowResizeCardId, setHoveredRowResizeCardId] =
    useState<CardId | null>(null)
  const dragPointerRef = useRef<{ x: number; y: number } | null>(null)
  const activeDragCardIdRef = useRef<CardId | null>(null)
  const dragAllowCardEdgeRef = useRef<boolean>(false)
  const activeRowResizeRef = useRef<ActiveRowResizeSession | null>(null)
  const browseMeasuredHRef = useRef<Partial<Record<CardId, number>>>({})

  const activePage = useLayoutStore((s) => s.activePage)
  const layouts = useLayoutStore((s) => s.layouts)
  const cardVisibility = useLayoutStore((s) => s.cardVisibility)
  const isEditMode = useLayoutStore((s) => s.isEditMode)
  const rowAlignMode = useLayoutStore((s) => s.rowAlignMode)
  const rowAlignPinnedH = useLayoutStore((s) => s.rowAlignPinnedH)
  const voidTraderConfig = useLayoutStore((s) => s.voidTraderConfig)
  const circuitConfig = useLayoutStore((s) => s.circuitConfig)
  const archimedeaConfig = useLayoutStore((s) => s.archimedeaConfig)
  const calendar1999Config = useLayoutStore((s) => s.calendar1999Config)
  const focusedCardRequest = useLayoutStore((s) => s.focusedCardRequest)
  const clearFocusedCard = useLayoutStore((s) => s.clearFocusedCard)
  const commitVisibleLayout = useLayoutStore((s) => s.commitVisibleLayout)
  const resetCardSizeToDefault = useLayoutStore((s) => s.resetCardSizeToDefault)
  const updateVoidTraderConfig = useLayoutStore((s) => s.updateVoidTraderConfig)
  const updateCircuitConfig = useLayoutStore((s) => s.updateCircuitConfig)
  const updateArchimedeaConfig = useLayoutStore((s) => s.updateArchimedeaConfig)
  const updateCalendar1999Config = useLayoutStore(
    (s) => s.updateCalendar1999Config,
  )
  const showAllCards = useLayoutStore((s) => s.showAllCards)
  const setSettingsOpen = useLayoutStore((s) => s.setSettingsOpen)
  const layoutResetRevision = useLayoutStore((s) => s.layoutResetRevision)

  const [focusedHighlightCardId, setFocusedHighlightCardId] =
    useState<CardId | null>(null)

  // 跨页瞬态卡片定位（focusCard）：切页渲染完成后平滑滚动至目标卡片并给予 1.2s 克制主题描边脉冲反馈；
  // 若目标卡片已被隐藏，切换至目标页后静默安全结束。
  useEffect(() => {
    if (!focusedCardRequest) return
    const { cardId } = focusedCardRequest
    if (getCardPage(cardId) !== activePage) return

    if (!cardVisibility[cardId]) {
      clearFocusedCard()
      return
    }

    let raf1 = 0
    let raf2 = 0
    let clearTimer: number | null = null

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const el =
          outerRef.current?.querySelector<HTMLElement>(
            `[data-card-id="${cardId}"]`,
          ) ??
          document.querySelector<HTMLElement>(`[data-card-id="${cardId}"]`)
        if (!el) {
          clearFocusedCard()
          return
        }

        const headerEl = document.querySelector<HTMLElement>('header')
        const headerOffset = (headerEl?.getBoundingClientRect().height ?? 64) + 16
        const targetTop = Math.max(
          0,
          window.scrollY + el.getBoundingClientRect().top - headerOffset,
        )
        const reducedMotion =
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches

        window.scrollTo({
          top: targetTop,
          behavior: reducedMotion ? 'auto' : 'smooth',
        })

        setFocusedHighlightCardId(cardId)
        clearTimer = window.setTimeout(() => {
          setFocusedHighlightCardId((cur) => (cur === cardId ? null : cur))
          clearFocusedCard()
        }, 1200)
      })
    })

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1)
      if (raf2) window.cancelAnimationFrame(raf2)
      if (clearTimer !== null) window.clearTimeout(clearTimer)
    }
  }, [focusedCardRequest, activePage, cardVisibility, clearFocusedCard])

  // 实时监听网格主容器宽度，为 12 列响应式 Bento 网格提供精准像素宽度
  useEffect(() => {
    const el = outerRef.current
    if (!el) return

    const measure = () => {
      const nextWidth = el.clientWidth
      if (nextWidth > 0) {
        setContainerWidth(nextWidth)
      }
    }

    measure()
    const observer = new ResizeObserver(() => {
      measure()
    })
    observer.observe(el)

    return () => {
      observer.disconnect()
    }
  }, [])

  const inferredBreakpoint: GridBreakpoint =
    inferBreakpointFromWidth(containerWidth)
  const activeBpRef = useRef<GridBreakpoint>(inferredBreakpoint)
  activeBpRef.current = inferredBreakpoint

  const pageCardIds = PAGE_CARD_IDS[activePage]

  const visibleCardIds = useMemo(
    () => pageCardIds.filter((id) => cardVisibility[id]),
    [pageCardIds, cardVisibility],
  )

  // 窄屏（<768px）单列流式布局时，按桌面卡片从上到下、从左到右顺序展示
  const mobileOrderedCardIds = useMemo(() => {
    return [...visibleCardIds].sort((a, b) => {
      const itemA = layouts.lg[a]
      const itemB = layouts.lg[b]
      if (itemA.y !== itemB.y) return itemA.y - itemB.y
      return itemA.x - itemB.x
    })
  }, [visibleCardIds, layouts.lg])

  const targetEditMode = !isMobile && isEditMode
  const [gridEditMode, setGridEditMode] = useState<boolean>(targetEditMode)
  const currentCols = GRID_COLS[inferredBreakpoint]
  const activeBreakpointLayout = layouts[inferredBreakpoint]

  const rowAlignRows = useMemo(
    () =>
      groupCardsIntoRows(visibleCardIds, activeBreakpointLayout, currentCols),
    [visibleCardIds, activeBreakpointLayout, currentCols],
  )

  const rowGroupByCardId = useMemo(() => {
    const map = new Map<CardId, CardRowGroup>()
    for (const row of rowAlignRows) {
      for (const id of row.cardIds) {
        map.set(id, row)
      }
    }
    return map
  }, [rowAlignRows])

  // 进编辑态前采集浏览态真实行高（零跳变行高接管）并单帧错峰切换 RGL 网格，让顶栏原地切换首帧零阻塞
  useEffect(() => {
    if (isMobile) {
      browseMeasuredHRef.current = {}
      setGridEditMode(false)
      return
    }
    if (targetEditMode === gridEditMode) return

    if (targetEditMode && rowAlignMode && outerRef.current) {
      const measured: Partial<Record<CardId, number>> = {}
      for (const row of rowAlignRows) {
        let maxPx = 0
        let rowMaxMinH = 28
        for (const id of row.cardIds) {
          rowMaxMinH = Math.max(
            rowMaxMinH,
            activeBreakpointLayout[id]?.minH ?? 28,
          )
          const el = outerRef.current.querySelector<HTMLElement>(
            `[data-card-id="${id}"]`,
          )
          if (el) {
            const rectH = el.getBoundingClientRect().height
            if (rectH > maxPx) maxPx = rectH
          }
        }
        if (maxPx > 0) {
          // 向上取整对齐 4px 网格，避免向下取整导致的 1–3px 假溢出
          const snappedH = Math.max(rowMaxMinH, Math.ceil((maxPx + 16) / 4))
          for (const id of row.cardIds) {
            measured[id] = snappedH
          }
        }
      }
      browseMeasuredHRef.current = measured
    } else if (!targetEditMode) {
      browseMeasuredHRef.current = {}
    }

    const rafId = window.requestAnimationFrame(() => {
      startTransition(() => {
        setGridEditMode(targetEditMode)
      })
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [
    targetEditMode,
    gridEditMode,
    isMobile,
    rowAlignMode,
    rowAlignRows,
    activeBreakpointLayout,
  ])

  const effectiveEditMode = !isMobile && gridEditMode
  const isRowAlignBrowseMode = !isMobile && rowAlignMode && !effectiveEditMode

  const isBaroActive = Boolean(dashboard.voidTrader.data?.isActive)
  const isLongListCard = (cardId: CardId): boolean =>
    cardId === 'fissures' ||
    cardId === 'arbitration' ||
    cardId === 'steelPath' ||
    (cardId === 'voidTrader' && isBaroActive)

  const getSoloScrollMaxHeightPx = (cardId: CardId): number => {
    if (cardId === 'voidTrader') {
      const configured = computeGridPixelHeight(voidTraderConfig.activeH)
      return Math.max(360, Math.min(760, configured || 560))
    }
    if (cardId === 'arbitration' || cardId === 'steelPath') {
      const configured = computeGridPixelHeight(activeBreakpointLayout[cardId].h)
      return Math.max(360, Math.min(640, configured || 464))
    }
    const configured = computeGridPixelHeight(activeBreakpointLayout[cardId].h)
    return Math.max(360, Math.min(720, configured || 560))
  }

  // 退出编辑模式时确保清理残留缩放预览态与竖向碎纸线高亮
  useEffect(() => {
    if (!effectiveEditMode) {
      setLiveResize(null)
      setHoveredRowResizeCardId(null)
      activeRowResizeRef.current = null
      activeDragCardIdRef.current = null
      dragPointerRef.current = null
      dragAllowCardEdgeRef.current = false
      shredderDockRef?.current?.setExternalHot(false)
    }
  }, [effectiveEditMode, shredderDockRef])

  // 布局重置、切换页面或切换场景时清掉旧的浏览态行高快照
  useEffect(() => {
    browseMeasuredHRef.current = {}
    setLiveResize(null)
  }, [layoutResetRevision, activePage])

  // 拖拽主网格卡片期间实时追踪指针与拖动卡片右缘，用于竖向碎纸线命中检测
  useEffect(() => {
    if (!effectiveEditMode) return
    const updateFromEvent = (event: MouseEvent | PointerEvent) => {
      dragPointerRef.current = { x: event.clientX, y: event.clientY }
      if (activeDragCardIdRef.current) {
        const draggingEl = document.querySelector<HTMLElement>(
          '.react-grid-item.react-draggable-dragging',
        )
        const cardRightX = draggingEl?.getBoundingClientRect().right ?? null
        const hit =
          shredderDockRef?.current?.isPointInDropZone(
            event.clientX,
            event.clientY,
            cardRightX,
            dragAllowCardEdgeRef.current,
          ) ?? false
        shredderDockRef?.current?.setExternalHot(hit)
      }
    }
    window.addEventListener('pointermove', updateFromEvent, { passive: true })
    window.addEventListener('mousemove', updateFromEvent, { passive: true })
    return () => {
      window.removeEventListener('pointermove', updateFromEvent)
      window.removeEventListener('mousemove', updateFromEvent)
    }
  }, [effectiveEditMode, shredderDockRef])

  const responsiveLayouts = useMemo<ResponsiveLayouts<GridBreakpoint>>(() => {
    const buildForBp = (bp: GridBreakpoint): LayoutItem[] => {
      if (effectiveEditMode && rowAlignMode) {
        const bpLayout = layouts[bp]
        const cols = GRID_COLS[bp]
        const rows = groupCardsIntoRows(visibleCardIds, bpLayout, cols)
        const items: LayoutItem[] = []
        let cursorY = 0

        for (const row of rows) {
          const rowMaxMinH = row.cardIds.reduce(
            (acc, id) => Math.max(acc, bpLayout[id].minH),
            28,
          )
          const pinnedVals = row.cardIds
            .map((id) => rowAlignPinnedH[id])
            .filter((v): v is number => typeof v === 'number')
          const measuredVals = row.cardIds
            .map((id) => browseMeasuredHRef.current[id])
            .filter((v): v is number => typeof v === 'number')

          const isLiveRow =
            liveResize !== null &&
            (liveResize.cardId &&
              (row.cardIds.includes(liveResize.cardId) ||
                Boolean(
                  liveResize.rowPeerIds?.some((pid) =>
                    row.cardIds.includes(pid),
                  ),
                )))

          let rowH =
            pinnedVals.length > 0
              ? Math.max(...pinnedVals)
              : measuredVals.length > 0
                ? Math.max(...measuredVals)
                : row.cardIds.reduce(
                    (acc, id) => Math.max(acc, bpLayout[id].h),
                    rowMaxMinH,
                  )

          if (isLiveRow && liveResize) {
            rowH = Math.max(rowMaxMinH, liveResize.h)
          } else {
            rowH = Math.max(rowMaxMinH, rowH)
          }

          for (const id of row.cardIds) {
            const base = bpLayout[id]
            const w =
              liveResize && liveResize.cardId === id ? liveResize.w : base.w
            items.push({
              ...base,
              y: cursorY,
              w,
              h: rowH,
              minH: rowMaxMinH,
              isDraggable: true,
              isResizable: true,
            })
          }
          cursorY += rowH
        }
        return items
      }

      return visibleCardIds.map((id) => ({
        ...layouts[bp][id],
        isDraggable: effectiveEditMode,
        isResizable: effectiveEditMode,
      }))
    }

    const result = {} as ResponsiveLayouts<GridBreakpoint>
    GRID_BREAKPOINT_KEYS.forEach((bp) => {
      result[bp] = buildForBp(bp)
    })
    return result
  }, [
    visibleCardIds,
    layouts,
    effectiveEditMode,
    rowAlignMode,
    rowAlignPinnedH,
    liveResize,
  ])

  const getExpectedDefaultH = useCallback(
    (cardId: CardId, bp: GridBreakpoint): number => {
      const fallback = DEFAULT_LAYOUTS[bp][cardId].h
      if (cardId === 'voidTrader' && voidTraderConfig.autoResizeHeight) {
        return isBaroActive
          ? DEFAULT_VOID_TRADER_CONFIG.activeH
          : DEFAULT_VOID_TRADER_CONFIG.awayH
      }
      if (cardId === 'circuit' && circuitConfig.autoCollapseWhenDone) {
        const curH = layouts[bp].circuit.h
        if (curH <= COLLAPSED_STRIP_MAX_H) {
          return DEFAULT_CIRCUIT_CONFIG.collapsedH
        }
        return DEFAULT_CIRCUIT_CONFIG.expandedH
      }
      if (cardId === 'archimedea' && archimedeaConfig.autoCollapseWhenDone) {
        const curH = layouts[bp].archimedea.h
        if (curH <= COLLAPSED_STRIP_MAX_H) {
          return DEFAULT_ARCHIMEDEA_CONFIG.collapsedH
        }
        return DEFAULT_ARCHIMEDEA_CONFIG.expandedH
      }
      if (cardId === 'calendar1999') {
        return calendar1999Config.showEmbeddedBounties
          ? DEFAULT_CALENDAR_1999_CONFIG.expandedH
          : DEFAULT_CALENDAR_1999_CONFIG.compactH
      }
      return fallback
    },
    [
      voidTraderConfig.autoResizeHeight,
      circuitConfig.autoCollapseWhenDone,
      archimedeaConfig.autoCollapseWhenDone,
      calendar1999Config.showEmbeddedBounties,
      isBaroActive,
      layouts,
    ],
  )

  const highlightedRowPeerSet = useMemo<ReadonlySet<CardId>>(() => {
    if (!effectiveEditMode || !rowAlignMode) return new Set()
    const anchorId = liveResize?.cardId ?? hoveredRowResizeCardId
    if (!anchorId) return new Set()
    const peers =
      liveResize?.rowPeerIds ?? rowGroupByCardId.get(anchorId)?.cardIds ?? []
    const result = new Set<CardId>()
    for (const id of peers) {
      if (id !== anchorId) result.add(id)
    }
    return result
  }, [
    effectiveEditMode,
    rowAlignMode,
    liveResize,
    hoveredRowResizeCardId,
    rowGroupByCardId,
  ])

  const buildCardLayoutContext = (
    cardId: CardId,
    isGridMode: boolean,
    rowAlignOpts?: RowAlignCardOptions,
  ): CardLayoutContextValue => {
    if (!isGridMode) {
      const fallback = DEFAULT_LAYOUTS.lg[cardId]
      const mobileGridW =
        cardId === 'openWorlds' ||
        cardId === 'fissures' ||
        cardId === 'areaBounties' ||
        cardId === 'fornaxBounties' ||
        cardId === 'plainBounties' ||
        cardId === 'archimedea' ||
        cardId === 'circuit' ||
        cardId === 'archonHunt' ||
        cardId === 'voidTrader' ||
        cardId === 'vendorWeapons' ||
        cardId === 'invasions' ||
        cardId === 'nightwave' ||
        cardId === 'steelPath' ||
        cardId === 'calendar1999' ||
        cardId === 'clanInitiative'
          ? 6
          : 4
      const mobilePixelHeight = computeGridPixelHeight(fallback.h)
      return {
        cardId,
        gridW: mobileGridW,
        gridCols: 12,
        gridH: fallback.h,
        pixelHeight: mobilePixelHeight,
        minW: fallback.minW,
        maxW: fallback.maxW,
        minH: fallback.minH,
        widthTier: deriveWidthTier(mobileGridW, 12),
        heightTier: deriveHeightTier(mobilePixelHeight),
        isGridMode: false,
        isRowAlignBrowse: false,
        hasPinnedRowHeight: false,
        isFixedGridHeight: false,
        allowShortCardBalance: false,
        shortCardBalanceMaxSurplusPx: 140,
        isAnchoredScrollCard: false,
        soloScrollMaxHeightPx: null,
        isSoloInRow: false,
        isSizeModified: false,
      }
    }

    const currentItem = layouts[inferredBreakpoint][cardId]
    const rowGroup = rowGroupByCardId.get(cardId)
    const rowCardIds = rowAlignOpts?.rowCardIds ?? rowGroup?.cardIds ?? [cardId]
    const isSoloInRow = rowAlignOpts?.isSoloInRow ?? rowCardIds.length <= 1
    const isRowAlignBrowse = Boolean(rowAlignOpts?.isRowAlignBrowse)
    const hasPinnedRowHeight = Boolean(rowAlignOpts?.hasPinnedRowHeight)
    const isAnchoredScrollCard = Boolean(rowAlignOpts?.isAnchoredScrollCard)

    const activeW =
      liveResize && liveResize.cardId === cardId ? liveResize.w : currentItem.w
    const isLiveRowPeer =
      liveResize !== null &&
      rowAlignMode &&
      Boolean(liveResize.rowPeerIds?.includes(cardId))
    const measuredH =
      effectiveEditMode && rowAlignMode
        ? (rowAlignPinnedH[cardId] ?? browseMeasuredHRef.current[cardId])
        : undefined
    const activeH =
      liveResize && (liveResize.cardId === cardId || isLiveRowPeer)
        ? liveResize.h
        : (measuredH ?? currentItem.h)

    const pixelHeight =
      hasPinnedRowHeight && typeof rowAlignOpts?.pinnedRowHeightPx === 'number'
        ? rowAlignOpts.pinnedRowHeightPx
        : computeGridPixelHeight(activeH)

    const isFixedGridHeight =
      !isRowAlignBrowse || isAnchoredScrollCard || hasPinnedRowHeight

    // 2A 均衡策略：同行对齐（浏览态 + 编辑态）有兄弟或定高行时允许（140px 上限）；自由拼图按纯几何阈值兜底（110px 上限）
    const allowShortCardBalance = rowAlignMode
      ? !isSoloInRow || hasPinnedRowHeight
      : true
    const shortCardBalanceMaxSurplusPx = rowAlignMode ? 140 : 110

    const defaultItem = DEFAULT_LAYOUTS[inferredBreakpoint][cardId]
    const expectedDefaultH = getExpectedDefaultH(cardId, inferredBreakpoint)
    const isWidthModified = activeW !== defaultItem.w
    const isHeightModified = rowAlignMode
      ? rowCardIds.some((id) => typeof rowAlignPinnedH[id] === 'number')
      : activeH !== expectedDefaultH
    const isSizeModified = isWidthModified || isHeightModified

    const onResetSize = isSizeModified
      ? () => {
          browseMeasuredHRef.current = {}
          resetCardSizeToDefault(cardId, inferredBreakpoint, {
            rowCardIds,
            expectedDefaultH,
          })
        }
      : undefined

    return {
      cardId,
      gridW: activeW,
      gridCols: currentCols,
      gridH: activeH,
      pixelHeight,
      minW: currentItem.minW,
      maxW: currentItem.maxW,
      minH: currentItem.minH,
      widthTier: deriveWidthTier(activeW, currentCols),
      heightTier:
        isRowAlignBrowse && !hasPinnedRowHeight
          ? 'xl'
          : deriveHeightTier(pixelHeight),
      isGridMode: true,
      isRowAlignBrowse,
      hasPinnedRowHeight,
      isFixedGridHeight,
      allowShortCardBalance,
      shortCardBalanceMaxSurplusPx,
      isAnchoredScrollCard,
      soloScrollMaxHeightPx: rowAlignOpts?.soloScrollMaxHeightPx ?? null,
      isSoloInRow,
      isSizeModified,
      onResetSize,
    }
  }

  const openWorldCycleById = useMemo(
    () => new Map(dashboard.openWorlds.data.map((item) => [item.id, item])),
    [dashboard.openWorlds.data],
  )

  const renderCardContent = (cardId: CardId, isGridMode: boolean) => {
    const cardEditable = isGridMode && effectiveEditMode

    switch (cardId) {
      case 'openWorlds':
        return (
          <OpenWorldsCard
            items={dashboard.openWorlds.data}
            nowMs={nowMs}
            isLoading={dashboard.openWorlds.isLoading}
            error={dashboard.openWorlds.error}
            cetusSyncError={dashboard.openWorlds.cetusSyncError}
            onRetry={dashboard.openWorlds.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'fissures':
        return (
          <FissuresCard
            data={dashboard.fissures.data}
            nowMs={nowMs}
            isLoading={dashboard.fissures.isLoading}
            error={dashboard.fissures.error}
            onRetry={dashboard.fissures.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'arbitration':
        return (
          <ArbitrationCard
            data={dashboard.arbitration.data}
            nowMs={nowMs}
            isLoading={dashboard.arbitration.isLoading}
            error={dashboard.arbitration.error}
            onRetry={dashboard.arbitration.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'alerts':
        return (
          <AlertsCard
            data={dashboard.alerts.data}
            nowMs={nowMs}
            isLoading={dashboard.alerts.isLoading}
            error={dashboard.alerts.error}
            onRetry={dashboard.alerts.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'invasions':
        return (
          <InvasionsCard
            data={dashboard.invasions.data}
            isLoading={dashboard.invasions.isLoading}
            error={dashboard.invasions.error}
            onRetry={dashboard.invasions.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'syndicates':
        return (
          <SyndicatesCard
            data={dashboard.syndicates.data}
            nowMs={nowMs}
            isLoading={dashboard.syndicates.isLoading}
            error={dashboard.syndicates.error}
            onRetry={dashboard.syndicates.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'nightwave':
        return (
          <NightwaveCard
            data={dashboard.nightwave.data}
            nowMs={nowMs}
            isLoading={dashboard.nightwave.isLoading}
            error={dashboard.nightwave.error}
            onRetry={dashboard.nightwave.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'steelPath':
        return (
          <SteelPathShopCard
            data={dashboard.steelPath.data}
            nowMs={nowMs}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'calendar1999':
        return (
          <Calendar1999Card
            data={dashboard.calendar1999.data}
            nowMs={nowMs}
            isLoading={dashboard.calendar1999.isLoading}
            error={dashboard.calendar1999.error}
            onRetry={dashboard.calendar1999.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'clanInitiative':
        return (
          <ClanInitiativeCard
            data={dashboard.clanInitiative.data}
            nowMs={nowMs}
            isLoading={dashboard.clanInitiative.isLoading}
            error={dashboard.clanInitiative.error}
            onRetry={dashboard.clanInitiative.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'sortie':
        return (
          <SortieCard
            data={dashboard.sortie.data}
            nowMs={nowMs}
            isLoading={dashboard.sortie.isLoading}
            error={dashboard.sortie.error}
            onRetry={dashboard.sortie.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'incursions':
        return (
          <IncursionsCard
            data={dashboard.incursions.data}
            nowMs={nowMs}
            isLoading={dashboard.incursions.isLoading}
            error={dashboard.incursions.error}
            onRetry={dashboard.incursions.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'voidTrader':
        return (
          <VoidTraderCard
            data={dashboard.voidTrader.data}
            nowMs={nowMs}
            isLoading={dashboard.voidTrader.isLoading}
            error={dashboard.voidTrader.error}
            onRetry={dashboard.voidTrader.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'vendorWeapons':
        return (
          <VendorWeaponsCard
            nowMs={nowMs}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'areaBounties':
        return (
          <AreaBountiesCard
            nowMs={nowMs}
            onRetry={dashboard.retryBountyCycle}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'fornaxBounties':
        return (
          <FornaxBountiesCard
            nowMs={nowMs}
            onRetry={dashboard.fornaxBounties.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'plainBounties':
        return (
          <PlainBountiesCard
            cycleByWorldId={openWorldCycleById}
            nowMs={nowMs}
            onRetry={dashboard.openWorlds.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'archimedea':
        return (
          <ArchimedeaGroupCard
            nowMs={nowMs}
            onRetry={dashboard.sortie.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'circuit':
        return (
          <CircuitCard
            nowMs={nowMs}
            onRetry={dashboard.sortie.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
      case 'archonHunt':
        return (
          <ArchonHuntCard
            nowMs={nowMs}
            onRetry={dashboard.sortie.onRetry}
            isEditMode={cardEditable}
            isGridMode={isGridMode}
          />
        )
    }
  }

  const renderCard = (
    cardId: CardId,
    isGridMode: boolean,
    rowAlignOpts?: RowAlignCardOptions,
  ) => {
    const contextValue = buildCardLayoutContext(cardId, isGridMode, rowAlignOpts)
    const isFocusedHighlight = focusedHighlightCardId === cardId
    return (
      <CardLayoutProvider value={contextValue}>
        <div
          className={
            isFocusedHighlight
              ? 'wf-card-focus-pulse h-full min-h-0 min-w-0 rounded-[var(--radius-card)]'
              : 'contents'
          }
        >
          {renderCardContent(cardId, isGridMode)}
        </div>
      </CardLayoutProvider>
    )
  }

  return (
    <div ref={outerRef} className="w-full min-w-0">
      {visibleCardIds.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] px-6 py-16 text-center shadow-[var(--shadow-card)]">
          <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-item)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Eye className="h-6 w-6" />
          </div>
          <h2 className="wf-title-card mt-4 text-[var(--text-primary)]">
            当前页面已隐藏全部 {pageCardIds.length} 张信息卡片
          </h2>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="wf-body inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
              打开设置抽屉
            </button>
            <button
              type="button"
              onClick={() => showAllCards(activePage)}
              className="wf-body inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-4 py-2 font-semibold text-[var(--accent-on-solid)] transition hover:bg-[var(--accent-solid-hover)]"
            >
              恢复显示本页卡片
            </button>
          </div>
        </div>
      ) : isMobile ? (
        /* 窄屏（<768px）自动降级为单列垂直流式布局，彻底禁用拖拽与缩放 */
        <div className="flex w-full min-w-0 flex-col gap-4">
          {mobileOrderedCardIds.map((cardId) => (
            <div key={cardId} data-card-id={cardId} className="w-full min-w-0">
              {renderCard(cardId, false)}
            </div>
          ))}
        </div>
      ) : isRowAlignBrowseMode ? (
        /* 桌面「同行对齐」浏览态：原生 12 列 CSS Grid 按行排布，未定高行自然撑开 0px 留白，手动定高行精确锁高且内容优雅滚动 */
        containerWidth > 0 && (
          <div className="flex w-full min-w-0 flex-col gap-4">
            {rowAlignRows.map((row) => {
              const pinnedValues = row.cardIds
                .map((id) => rowAlignPinnedH[id])
                .filter((v): v is number => typeof v === 'number')
              let rowPinnedH: number | null =
                pinnedValues.length > 0 ? Math.max(...pinnedValues) : null

              // 独占整行的自动收缩卡（虚空商人离开 / 科研或回廊全清自动收缩）照常自然收缩为极简条
              if (rowPinnedH !== null && row.cardIds.length === 1) {
                const soloId = row.cardIds[0]
                const isSoloAutoCollapsed =
                  (soloId === 'voidTrader' &&
                    voidTraderConfig.autoResizeHeight &&
                    !isBaroActive) ||
                  (soloId === 'circuit' &&
                    circuitConfig.autoCollapseWhenDone &&
                    activeBreakpointLayout.circuit.h <= COLLAPSED_STRIP_MAX_H) ||
                  (soloId === 'archimedea' &&
                    archimedeaConfig.autoCollapseWhenDone &&
                    activeBreakpointLayout.archimedea.h <=
                      COLLAPSED_STRIP_MAX_H)
                if (isSoloAutoCollapsed) {
                  rowPinnedH = null
                }
              }

              const pinnedRowHeightPx =
                rowPinnedH !== null ? computeGridPixelHeight(rowPinnedH) : null

              const hasOrdinarySibling = row.cardIds.some(
                (id) => !isLongListCard(id),
              )
              const isAllLongListMulti =
                !hasOrdinarySibling && row.cardIds.length > 1
              const multiLongListRowHeightPx = isAllLongListMulti
                ? Math.max(
                    ...row.cardIds.map((id) => getSoloScrollMaxHeightPx(id)),
                  )
                : null

              const rowColsClass =
                currentCols === 12
                  ? 'grid-cols-12'
                  : currentCols === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-1'

              if (pinnedRowHeightPx !== null) {
                return (
                  <div
                    key={row.id}
                    className={`grid w-full min-w-0 items-stretch gap-4 ${rowColsClass}`}
                    style={{ height: `${pinnedRowHeightPx}px` }}
                  >
                    {row.cardIds.map((cardId) => {
                      const span = Math.max(
                        1,
                        Math.min(currentCols, activeBreakpointLayout[cardId].w),
                      )
                      const isLong = isLongListCard(cardId)
                      return (
                        <div
                          key={cardId}
                          data-card-id={cardId}
                          className="wf-row-align-cell relative h-full min-h-0 min-w-0"
                          style={{
                            gridColumn: `span ${span} / span ${span}`,
                          }}
                        >
                          <div className="absolute inset-0 min-h-0 min-w-0">
                            {renderCard(cardId, true, {
                              isRowAlignBrowse: true,
                              hasPinnedRowHeight: true,
                              pinnedRowHeightPx,
                              isAnchoredScrollCard: isLong,
                              soloScrollMaxHeightPx: null,
                              isSoloInRow: row.cardIds.length === 1,
                              rowCardIds: row.cardIds,
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              }

              return (
                <div
                  key={row.id}
                  className={`grid w-full min-w-0 items-stretch gap-4 ${rowColsClass}`}
                >
                  {row.cardIds.map((cardId) => {
                    const span = Math.max(
                      1,
                      Math.min(currentCols, activeBreakpointLayout[cardId].w),
                    )
                    const isLong = isLongListCard(cardId)

                    if (isLong && hasOrdinarySibling) {
                      return (
                        <div
                          key={cardId}
                          data-card-id={cardId}
                          className="wf-row-align-cell relative min-h-[280px] min-w-0"
                          style={{ gridColumn: `span ${span} / span ${span}` }}
                        >
                          <div className="absolute inset-0 min-h-0 min-w-0">
                            {renderCard(cardId, true, {
                              isRowAlignBrowse: true,
                              hasPinnedRowHeight: false,
                              pinnedRowHeightPx: null,
                              isAnchoredScrollCard: true,
                              soloScrollMaxHeightPx: null,
                              isSoloInRow: false,
                              rowCardIds: row.cardIds,
                            })}
                          </div>
                        </div>
                      )
                    }

                    if (isLong && multiLongListRowHeightPx !== null) {
                      return (
                        <div
                          key={cardId}
                          data-card-id={cardId}
                          className="wf-row-align-cell relative min-w-0"
                          style={{
                            gridColumn: `span ${span} / span ${span}`,
                            height: `${multiLongListRowHeightPx}px`,
                          }}
                        >
                          <div className="absolute inset-0 min-h-0 min-w-0">
                            {renderCard(cardId, true, {
                              isRowAlignBrowse: true,
                              hasPinnedRowHeight: false,
                              pinnedRowHeightPx: null,
                              isAnchoredScrollCard: true,
                              soloScrollMaxHeightPx: null,
                              isSoloInRow: false,
                              rowCardIds: row.cardIds,
                            })}
                          </div>
                        </div>
                      )
                    }

                    if (isLong) {
                      return (
                        <div
                          key={cardId}
                          data-card-id={cardId}
                          className="wf-row-align-cell min-w-0"
                          style={{ gridColumn: `span ${span} / span ${span}` }}
                        >
                          {renderCard(cardId, true, {
                            isRowAlignBrowse: true,
                            hasPinnedRowHeight: false,
                            pinnedRowHeightPx: null,
                            isAnchoredScrollCard: false,
                            soloScrollMaxHeightPx:
                              getSoloScrollMaxHeightPx(cardId),
                            isSoloInRow: row.cardIds.length === 1,
                            rowCardIds: row.cardIds,
                          })}
                        </div>
                      )
                    }

                    return (
                      <div
                        key={cardId}
                        data-card-id={cardId}
                        className="wf-row-align-cell min-w-0"
                        style={{ gridColumn: `span ${span} / span ${span}` }}
                      >
                        {renderCard(cardId, true, {
                          isRowAlignBrowse: true,
                          hasPinnedRowHeight: false,
                          pinnedRowHeightPx: null,
                          isAnchoredScrollCard: false,
                          soloScrollMaxHeightPx: null,
                          isSoloInRow: row.cardIds.length === 1,
                          rowCardIds: row.cardIds,
                        })}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )
      ) : (
        /* 桌面 12 列 4px 精细步进 RGL 网格（编辑态与关闭「同行对齐」的自由拼图浏览态共用） */
        containerWidth > 0 && (
          <div
            className={`-mb-4 ${
              effectiveEditMode ? 'wf-grid-editing' : 'wf-grid-locked'
            } ${effectiveEditMode && rowAlignMode ? 'wf-grid-row-align' : ''}`}
          >
            <Responsive
              key={`wf-grid-${activePage}-${layoutResetRevision}`}
              width={containerWidth}
              layouts={responsiveLayouts}
              breakpoints={GRID_BREAKPOINTS}
              cols={GRID_COLS}
              rowHeight={GRID_ROW_HEIGHT}
              margin={GRID_MARGIN}
              containerPadding={[0, 0]}
              compactor={verticalCompactor}
              dragConfig={{
                enabled: effectiveEditMode,
                cancel: '[data-no-drag]',
                allowMobileScroll: true,
              }}
              resizeConfig={{
                enabled: effectiveEditMode,
                handles: rowAlignMode
                  ? ['e', 'w', 's', 'se']
                  : ['se', 'n', 's', 'e', 'w'],
              }}
              onBreakpointChange={(bp) => {
                if (isGridBreakpoint(bp)) {
                  activeBpRef.current = bp
                }
              }}
              onDragStart={(_layout, oldItem, _newItem, _placeholder, e, element) => {
                if (!effectiveEditMode) return
                const cardId =
                  oldItem && isCardId(oldItem.i) ? oldItem.i : null
                activeDragCardIdRef.current = cardId
                const slitLeftX =
                  shredderDockRef?.current?.getSlitLeftX() ?? null
                const initialRight = element?.getBoundingClientRect().right
                dragAllowCardEdgeRef.current =
                  slitLeftX !== null &&
                  typeof initialRight === 'number' &&
                  initialRight < slitLeftX
                const pt = extractClientPoint(e)
                if (pt) {
                  dragPointerRef.current = pt
                }
              }}
              onDrag={(_layout, _oldItem, newItem, _placeholder, e, element) => {
                if (!effectiveEditMode) return
                if (newItem && isCardId(newItem.i)) {
                  activeDragCardIdRef.current = newItem.i
                }
                const nextPt = extractClientPoint(e)
                if (nextPt) {
                  dragPointerRef.current = nextPt
                }
                const pt = dragPointerRef.current
                if (pt) {
                  const cardRightX =
                    element?.getBoundingClientRect().right ?? null
                  const hit =
                    shredderDockRef?.current?.isPointInDropZone(
                      pt.x,
                      pt.y,
                      cardRightX,
                      dragAllowCardEdgeRef.current,
                    ) ?? false
                  shredderDockRef?.current?.setExternalHot(hit)
                }
              }}
              onDragStop={(
                nextLayout,
                oldItem,
                _newItem,
                _placeholder,
                e,
                element,
              ) => {
                const draggedId =
                  activeDragCardIdRef.current ??
                  (oldItem && isCardId(oldItem.i) ? oldItem.i : null)
                const allowEdge = dragAllowCardEdgeRef.current
                activeDragCardIdRef.current = null
                dragAllowCardEdgeRef.current = false
                const nextPt = extractClientPoint(e)
                if (nextPt) {
                  dragPointerRef.current = nextPt
                }
                const pt = dragPointerRef.current
                dragPointerRef.current = null
                const cardRightX =
                  element?.getBoundingClientRect().right ?? null
                const droppedInShredder =
                  effectiveEditMode &&
                  Boolean(draggedId) &&
                  Boolean(pt) &&
                  (shredderDockRef?.current?.isPointInDropZone(
                    pt!.x,
                    pt!.y,
                    cardRightX,
                    allowEdge,
                  ) ??
                    false)

                shredderDockRef?.current?.setExternalHot(false)

                if (!effectiveEditMode) return
                if (droppedInShredder && draggedId) {
                  shredderDockRef?.current?.shredAndDock(draggedId, pt?.y)
                  return
                }
                const bp = activeBpRef.current
                if (rowAlignMode && draggedId) {
                  const cols = GRID_COLS[bp]
                  const nextMap = { ...layouts[bp] }
                  nextLayout.forEach((it) => {
                    if (isCardId(it.i)) {
                      nextMap[it.i] = {
                        ...nextMap[it.i],
                        x: it.x,
                        y: it.y,
                        w: it.w,
                        h: it.h,
                      }
                    }
                  })
                  const nextRows = groupCardsIntoRows(
                    visibleCardIds,
                    nextMap,
                    cols,
                  )
                  const nextPinned = reconcileRowAlignPinnedH(
                    rowAlignRows,
                    nextRows,
                    rowAlignPinnedH,
                    new Set<CardId>([draggedId]),
                  )
                  const syncedLayout = nextLayout.map((it) => {
                    if (isCardId(it.i) && typeof nextPinned[it.i] === 'number') {
                      return { ...it, h: nextPinned[it.i]! }
                    }
                    return it
                  })
                  browseMeasuredHRef.current = {}
                  commitVisibleLayout(bp, syncedLayout, nextPinned)
                  return
                }
                commitVisibleLayout(bp, nextLayout)
              }}
              onResizeStart={(_layout, oldItem) => {
                if (!effectiveEditMode || !oldItem || !isCardId(oldItem.i)) {
                  return
                }
                const cardId = oldItem.i
                const row = rowGroupByCardId.get(cardId)
                const rowCardIds = row?.cardIds ?? [cardId]
                const bp = activeBpRef.current
                const rowMinH = rowCardIds.reduce(
                  (acc, id) => Math.max(acc, layouts[bp][id]?.minH ?? 28),
                  28,
                )
                activeRowResizeRef.current = {
                  anchorCardId: cardId,
                  rowCardIds,
                  initialH: oldItem.h,
                  rowMinH,
                }
              }}
              onResize={(_layout, _oldItem, newItem) => {
                if (!effectiveEditMode || !newItem || !isCardId(newItem.i)) {
                  return
                }
                const cardId = newItem.i
                const session = activeRowResizeRef.current
                const rowPeerIds =
                  rowAlignMode && session && session.anchorCardId === cardId
                    ? session.rowCardIds
                    : undefined
                const clampedH =
                  rowAlignMode && session
                    ? Math.max(session.rowMinH, newItem.h)
                    : newItem.h
                setLiveResize((prev) => {
                  if (
                    prev &&
                    prev.cardId === cardId &&
                    prev.w === newItem.w &&
                    prev.h === clampedH
                  ) {
                    return prev
                  }
                  return {
                    cardId,
                    w: newItem.w,
                    h: clampedH,
                    rowPeerIds,
                  }
                })
              }}
              onResizeStop={(nextLayout, oldItem, newItem) => {
                const session = activeRowResizeRef.current
                activeRowResizeRef.current = null
                setLiveResize(null)
                setHoveredRowResizeCardId(null)
                if (!effectiveEditMode) return
                const bp = activeBpRef.current
                const anchorId =
                  newItem && isCardId(newItem.i) ? newItem.i : null
                const heightChanged = Boolean(
                  newItem &&
                    oldItem &&
                    (session
                      ? newItem.h !== session.initialH
                      : newItem.h !== oldItem.h),
                )

                const syncDynamicCardConfigs = (
                  items: readonly LayoutItem[],
                ) => {
                  if (bp !== 'lg' && bp !== 'md') return
                  for (const item of items) {
                    if (!isCardId(item.i)) continue
                    const prevH = layouts[bp][item.i].h
                    if (item.h === prevH) continue
                    if (item.i === 'voidTrader' && dashboard.voidTrader.data) {
                      const nextH = Math.max(
                        VOID_TRADER_AWAY_MIN_H,
                        Math.round(item.h),
                      )
                      if (dashboard.voidTrader.data.isActive) {
                        updateVoidTraderConfig({ activeH: nextH })
                      } else {
                        updateVoidTraderConfig({ awayH: nextH })
                      }
                    } else if (item.i === 'circuit') {
                      const nextH = Math.max(
                        CIRCUIT_COLLAPSED_MIN_H,
                        Math.round(item.h),
                      )
                      if (nextH > COLLAPSED_STRIP_MAX_H) {
                        updateCircuitConfig({ expandedH: nextH })
                      } else {
                        updateCircuitConfig({ collapsedH: nextH })
                      }
                    } else if (item.i === 'archimedea') {
                      const nextH = Math.max(
                        ARCHIMEDEA_COLLAPSED_MIN_H,
                        Math.round(item.h),
                      )
                      if (nextH > COLLAPSED_STRIP_MAX_H) {
                        updateArchimedeaConfig({ expandedH: nextH })
                      } else {
                        updateArchimedeaConfig({ collapsedH: nextH })
                      }
                    } else if (item.i === 'calendar1999') {
                      const nextH = Math.max(
                        CALENDAR_1999_COMPACT_MIN_H,
                        Math.round(item.h),
                      )
                      if (calendar1999Config.showEmbeddedBounties) {
                        updateCalendar1999Config({ expandedH: nextH })
                      } else {
                        updateCalendar1999Config({ compactH: nextH })
                      }
                    }
                  }
                }

                if (rowAlignMode && anchorId && newItem) {
                  const cols = GRID_COLS[bp]
                  const rowMinH = session?.rowMinH ?? layouts[bp][anchorId].minH
                  const targetH = Math.max(rowMinH, Math.round(newItem.h))

                  const nextMap = { ...layouts[bp] }
                  nextLayout.forEach((it) => {
                    if (isCardId(it.i)) {
                      nextMap[it.i] = {
                        ...nextMap[it.i],
                        x: it.x,
                        y: it.y,
                        w: it.w,
                        h: it.h,
                      }
                    }
                  })

                  const nextRows = groupCardsIntoRows(
                    visibleCardIds,
                    nextMap,
                    cols,
                  )
                  const movedIds = new Set<CardId>([anchorId])
                  if (session) {
                    const anchorNextRow = nextRows.find((r) =>
                      r.cardIds.includes(anchorId),
                    )
                    for (const prevPeer of session.rowCardIds) {
                      if (!anchorNextRow?.cardIds.includes(prevPeer)) {
                        movedIds.add(prevPeer)
                      }
                    }
                  }

                  const nextPinned = reconcileRowAlignPinnedH(
                    rowAlignRows,
                    nextRows,
                    rowAlignPinnedH,
                    movedIds,
                    heightChanged ? { anchorId, targetH } : undefined,
                  )

                  const syncedLayout = nextLayout.map((it) => {
                    if (!isCardId(it.i)) return it
                    if (typeof nextPinned[it.i] === 'number') {
                      return { ...it, h: nextPinned[it.i]! }
                    }
                    return it
                  })

                  if (heightChanged) {
                    syncDynamicCardConfigs(syncedLayout)
                  }
                  browseMeasuredHRef.current = {}
                  commitVisibleLayout(bp, syncedLayout, nextPinned)
                  return
                }

                if (heightChanged && newItem) {
                  syncDynamicCardConfigs([newItem])
                }
                commitVisibleLayout(bp, nextLayout)
              }}
            >
              {visibleCardIds.map((cardId) => (
                <div
                  key={cardId}
                  data-card-id={cardId}
                  data-row-resize-peer={
                    highlightedRowPeerSet.has(cardId) ? 'true' : undefined
                  }
                  onPointerOver={(e) => {
                    if (!effectiveEditMode || !rowAlignMode) return
                    const target = e.target as HTMLElement | null
                    if (
                      target?.closest(
                        '.react-resizable-handle-s, .react-resizable-handle-se',
                      )
                    ) {
                      setHoveredRowResizeCardId(cardId)
                    }
                  }}
                  onPointerOut={(e) => {
                    if (!effectiveEditMode || !rowAlignMode) return
                    const target = e.target as HTMLElement | null
                    if (
                      target?.closest(
                        '.react-resizable-handle-s, .react-resizable-handle-se',
                      )
                    ) {
                      setHoveredRowResizeCardId((cur) =>
                        cur === cardId ? null : cur,
                      )
                    }
                  }}
                  className="h-full min-h-0 min-w-0 pb-4"
                >
                  {renderCard(cardId, true)}
                </div>
              ))}
            </Responsive>
          </div>
        )
      )}
    </div>
  )
}
