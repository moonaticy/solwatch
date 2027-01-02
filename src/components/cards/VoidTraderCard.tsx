import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  Clock,
  History,
  Maximize2,
  Minus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { AnimatedCopyIcon } from '../icons/AnimatedToolIcons'
import { HoldButton } from '../ui/HoldButton'
import { SlidingNumber } from '../ui/SlidingNumber'
import {
  BARO_ITEM_MAX_QUANTITY,
  useBaroWishlist,
  type BaroWishlistState,
} from '../../hooks/useBaroWishlist'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import { getStoredBaroLastManifest } from '../../services/api/staticCache'
import type {
  BaroItemCategory,
  VoidTraderData,
  VoidTraderItem,
} from '../../services/parsers/types'
import { isBaroSurplusItem } from '../../services/parsers/voidTraderParser'
import {
  COLLAPSED_STRIP_MAX_H,
  VOID_TRADER_TALL_MIN_H,
} from '../../store/defaultLayouts'
import { useLayoutStore } from '../../store/useLayoutStore'
import {
  MS_PER_DAY,
  formatBeijingMonthDay,
  formatBeijingShortDateTime,
  formatCountdown,
} from '../../utils/time'
import { GameIcon } from '../icons/GameIcon'
import { PlanetIcon } from '../icons/PlanetIcon'
import { FlipSwitch } from '../ui/FlipSwitch'
import { ModalShell } from '../ui/ModalShell'
import {
  ElasticCheckboxIndicator,
  HideModuleButton,
  OpenAlertSettingsButton,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface VoidTraderCardProps {
  data: VoidTraderData | null
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

type CategoryFilter = 'all' | BaroItemCategory

const BARO_AWAY_WINDOW_MS = 12 * MS_PER_DAY

const CATEGORY_LABELS: Record<BaroItemCategory, string> = {
  mod: 'Mod',
  weapon: '武器',
  utility: '实用',
  cosmetic: '外观',
}

const FILTER_TABS: ReadonlyArray<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'mod', label: 'Mod' },
  { id: 'weapon', label: '武器' },
  { id: 'utility', label: '实用' },
  { id: 'cosmetic', label: '外观' },
]

function computeBaroCycleProgress(
  data: VoidTraderData | null,
  nowMs: number,
): number {
  if (!data) return 0
  if (data.isActive && data.activationMs !== null && data.expiryMs !== null) {
    const total = data.expiryMs - data.activationMs
    if (total <= 0) return 0
    return Math.min(100, Math.max(0, ((nowMs - data.activationMs) / total) * 100))
  }
  if (!data.isActive && data.activationMs !== null) {
    const remaining = Math.max(0, data.activationMs - nowMs)
    const elapsed = Math.max(0, BARO_AWAY_WINDOW_MS - remaining)
    return Math.min(100, Math.max(0, (elapsed / BARO_AWAY_WINDOW_MS) * 100))
  }
  return 0
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 走下方兼容兜底
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

interface BaroCenterModalProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  headerBadge?: ReactNode
  children: ReactNode
}

/**
 * 虚空商人居中模态浮层（复用共享 ModalShell：统一 showModal、closedby="any"、<h2> 语义与焦点回还）。
 */
function BaroCenterModal({
  open,
  onClose,
  title,
  subtitle,
  headerBadge,
  children,
}: BaroCenterModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={title}
      subtitle={
        subtitle ? (
          <p className="wf-meta mt-0.5 truncate text-[var(--text-secondary)]">
            {subtitle}
          </p>
        ) : undefined
      }
      headerBadge={headerBadge}
      icon={<GameIcon id="module-baro" size={18} />}
      closeLabel="关闭弹窗"
    >
      <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-5">{children}</div>
    </ModalShell>
  )
}

interface BaroManifestBrowserProps {
  items: readonly VoidTraderItem[]
  readOnly?: boolean
  wishlist?: BaroWishlistState
  scrollMaxHeightClass?: string
  scrollMaxHeightPx?: number
}

/**
 * 虚空商人货单完整浏览、分类搜索、一键复制与顶部融合双货币算账视图
 * （形态 1 主卡直显、形态 2 居中弹窗、形态 3 上期货单只读回顾共用）
 */
function BaroManifestBrowser({
  items,
  readOnly = false,
  wishlist,
  scrollMaxHeightClass,
  scrollMaxHeightPx,
}: BaroManifestBrowserProps) {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  const scrollFadeRef = useScrollEdgeFade<HTMLDivElement>(true)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: items.length,
      mod: 0,
      weapon: 0,
      utility: 0,
      cosmetic: 0,
    }
    for (const item of items) {
      if (item.category in counts) {
        counts[item.category] += 1
      }
    }
    return counts
  }, [items])

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false
      }
      if (q && !(item.name ?? '').toLowerCase().includes(q)) return false
      return true
    })
  }, [items, activeCategory, searchQuery])

  const handleCopyName = useCallback(async (item: VoidTraderItem) => {
    const ok = await copyTextSafe(item.name)
    if (!ok) return
    setCopiedId(item.id)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId((cur) => (cur === item.id ? null : cur))
    }, 1500)
  }, [])

  const showInlineCheckout =
    !readOnly && Boolean(wishlist) && (wishlist?.selectedItemCount ?? 0) > 0

  const checkoutCountText =
    wishlist && wishlist.totalQuantity > wishlist.selectedItemCount
      ? `已选 ${wishlist.selectedItemCount} 项 · 共 ${wishlist.totalQuantity} 件`
      : `已选 ${wishlist?.selectedItemCount ?? 0} 件`

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-clip">
      {/* 顶部融合控制带（固定 min-h-[32px]，勾选 0 -> 1 下方列表容器零高度抖动） */}
      <div className="mb-2.5 flex min-h-[32px] shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = activeCategory === tab.id
            const count = categoryCounts[tab.id]

            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveCategory(tab.id)}
                className={`wf-meta inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${
                  active
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)]'
                    : 'bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`wf-micro ${
                    active
                      ? 'text-[var(--accent-on-solid)]/85'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {showInlineCheckout && wishlist && (
            <div
              aria-live="polite"
              className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] pl-2.5 pr-1 text-[12px] leading-none tabular-nums"
            >
              <span className="font-semibold text-[var(--accent-text)]">
                {checkoutCountText}
              </span>
              <span className="text-[var(--border-strong)]" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-baseline gap-0.5 font-semibold text-[var(--sem-amber-text)]">
                <SlidingNumber value={wishlist.totalDucats} formatThousands />
                <span>杜卡德</span>
              </span>
              <span className="text-[var(--border-strong)]" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-baseline gap-0.5 font-semibold text-[var(--text-primary)]">
                <SlidingNumber value={wishlist.totalCredits} formatThousands />
                <span>星币</span>
              </span>
              <HoldButton
                onConfirm={wishlist.clearAll}
                holdDurationMs={650}
                tone="danger"
                title="长按清空已选采购清单（防误触）"
                ariaLabel="长按清空已选采购清单"
                className="wf-meta inline-flex h-5 cursor-pointer items-center rounded-full px-1.5 font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card)] hover:text-[var(--status-danger-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
              >
                {({ isHolding }) => (
                  <>
                    <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{isHolding ? '按住...' : '清空'}</span>
                  </>
                )}
              </HoldButton>
            </div>
          )}

          <search className="relative w-[176px] shrink-0 sm:w-[196px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              id="void-trader-search"
              name="voidTraderSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索中文商品名..."
              aria-label="搜索虚空商人商品"
              className="wf-body h-7 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] pl-8 pr-7 text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)]"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清空搜索"
                className="absolute right-1.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </search>
        </div>
      </div>

      {/* 中部 3 列 Bento 商品网格（唯一可滚动区域，严格禁用横向滚动条） */}
      <div
        ref={scrollFadeRef}
        style={
          scrollMaxHeightPx !== undefined
            ? { maxHeight: `${scrollMaxHeightPx}px` }
            : undefined
        }
        className={`wf-scroll-area wf-scroll-fade min-h-0 overflow-x-hidden overflow-y-auto pr-1 ${
          scrollMaxHeightPx !== undefined ? 'flex-auto' : 'flex-1'
        } ${scrollMaxHeightClass ?? ''}`}
      >
        {filteredItems.length === 0 ? (
          <div className="wf-body rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 py-8 text-center text-[var(--text-secondary)]">
            {searchQuery.trim()
              ? `未找到匹配「${searchQuery.trim()}」的商品`
              : '当前筛选条件下暂无商品'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {filteredItems.map((item) => {
              const qty = !readOnly && wishlist ? wishlist.getQuantity(item.id) : 0
              const checked = qty > 0
              const isHighlightChip =
                item.category === 'mod' ||
                item.category === 'weapon' ||
                isBaroSurplusItem(item.itemType)
              const isCopied = copiedId === item.id
              const safeDucats = Number.isFinite(item.ducats) ? item.ducats : 0
              const safeCredits = Number.isFinite(item.credits) ? item.credits : 0

              return (
                <div
                  key={item.id}
                  role={readOnly ? undefined : 'button'}
                  tabIndex={readOnly ? undefined : 0}
                  aria-pressed={readOnly ? undefined : checked}
                  aria-label={
                    readOnly
                      ? undefined
                      : qty > 1
                        ? `${item.name}（已选 ${qty} 件，请使用步进器或移除按钮调整）`
                        : checked
                          ? `取消采购 ${item.name}`
                          : `勾选采购 ${item.name}`
                  }
                  onMouseDown={
                    readOnly
                      ? undefined
                      : (e) => {
                          const target = e.target as HTMLElement | null
                          if (target?.closest('button[data-baro-action]')) return
                          // 阻止鼠标点击触发多余的祖先焦点滚跳（键盘 Tab 仍正常聚焦显示 focus-visible）
                          e.preventDefault()
                        }
                  }
                  onClick={
                    readOnly
                      ? undefined
                      : (e) => {
                          const target = e.target as HTMLElement | null
                          if (target?.closest('button[data-baro-action]')) {
                            return
                          }
                          wishlist?.toggleItem(item.id)
                        }
                  }
                  onKeyDown={
                    readOnly
                      ? undefined
                      : (e) => {
                          const target = e.target as HTMLElement | null
                          if (target?.closest('button[data-baro-action]')) {
                            return
                          }
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            wishlist?.toggleItem(item.id)
                          }
                        }
                  }
                  className={`group flex items-start justify-between gap-2.5 rounded-[var(--radius-item)] border px-2.5 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${
                    readOnly ? '' : 'cursor-pointer select-none'
                  } ${
                    checked
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-panel-hover)]'
                  }`}
                >
                  {/* 左侧：无删除线弹性勾选框 + 商品中文名 + 分类芯片与行内数量步进器 */}
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    {!readOnly && wishlist && (
                      <span className="mt-0.5 inline-flex shrink-0 items-center">
                        <ElasticCheckboxIndicator checked={checked} decorative />
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-1">
                        <p
                          title={item.name}
                          className="line-clamp-2 text-[13px] font-semibold leading-snug text-[var(--text-primary)]"
                        >
                          {item.name}
                        </p>
                        <button
                          type="button"
                          data-baro-action="copy"
                          onPointerDown={(e) => e.stopPropagation()}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleCopyName(item)
                          }}
                          title={isCopied ? '已复制中文名' : '复制中文名'}
                          aria-label={`复制 ${item.name}`}
                          className={`mt-0.5 inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-chip)] transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${
                            isCopied
                              ? 'bg-[var(--status-success-bg)] text-[var(--status-success-text)] opacity-100'
                              : 'text-[var(--text-muted)] opacity-0 hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100'
                          }`}
                        >
                          <AnimatedCopyIcon
                            size={12}
                            strokeWidth={1.75}
                            copied={isCopied}
                          />
                        </button>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`wf-chip ${
                            isHighlightChip
                              ? 'wf-chip-highlight'
                              : 'bg-[var(--bg-card)]'
                          }`}
                        >
                          {CATEGORY_LABELS[item.category] ?? '其他'}
                        </span>
                        {item.isSpecialOffer && (
                          <span className="wf-chip wf-chip-highlight">特惠</span>
                        )}

                        {!readOnly && wishlist && qty > 0 && (
                          <div
                            className="inline-flex h-[22px] shrink-0 items-center gap-1"
                            onPointerDown={(e) => e.stopPropagation()}
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex h-[22px] shrink-0 items-center overflow-hidden rounded-[var(--radius-chip)] border border-[var(--border-hairline)] bg-[var(--bg-card)]">
                              <button
                                type="button"
                                data-baro-action="decrement"
                                onPointerDown={(e) => e.stopPropagation()}
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  wishlist.decrementItem(item.id)
                                }}
                                aria-label={`减少 ${item.name} 采购数量`}
                                title={qty === 1 ? '取消选中' : '减少数量'}
                                className="inline-flex h-full w-5 cursor-pointer items-center justify-center text-[var(--text-secondary)] transition hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
                              >
                                <Minus className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <span
                                aria-label={`当前数量 ${qty}`}
                                className="min-w-[20px] px-0.5 text-center text-[12px] font-semibold leading-none text-[var(--text-primary)] tabular-nums"
                              >
                                {qty}
                              </span>
                              <button
                                type="button"
                                data-baro-action="increment"
                                disabled={qty >= BARO_ITEM_MAX_QUANTITY}
                                onPointerDown={(e) => e.stopPropagation()}
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  wishlist.incrementItem(item.id)
                                }}
                                aria-label={`增加 ${item.name} 采购数量`}
                                title="增加数量"
                                className="inline-flex h-full w-5 cursor-pointer items-center justify-center text-[var(--text-secondary)] transition hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>

                            {qty > 1 && (
                              <button
                                type="button"
                                data-baro-action="remove"
                                onPointerDown={(e) => e.stopPropagation()}
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  wishlist.removeItem(item.id)
                                }}
                                title="移除此物品"
                                aria-label={`移除 ${item.name}`}
                                className="inline-flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-chip)] text-[var(--text-muted)] transition hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 右侧：双货币右对齐等宽价格列 */}
                  <div className="shrink-0 text-right text-[12px] leading-tight tabular-nums">
                    {safeDucats > 0 ? (
                      <>
                        <p className="font-semibold text-[var(--sem-amber-text)]">
                          {safeDucats.toLocaleString('en-US')} 杜卡德
                        </p>
                        <p className="mt-0.5 text-[var(--text-secondary)]">
                          {safeCredits.toLocaleString('en-US')} 星币
                        </p>
                      </>
                    ) : (
                      <p className="font-semibold text-[var(--text-secondary)]">
                        {safeCredits.toLocaleString('en-US')} 星币
                      </p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export function VoidTraderCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: VoidTraderCardProps) {
  const {
    gridW,
    gridH,
    isRowAlignBrowse,
    isAnchoredScrollCard,
    soloScrollMaxHeightPx,
  } = useCardLayout()

  const voidTraderConfig = useLayoutStore((s) => s.voidTraderConfig)
  const setVoidTraderAutoResizeHeight = useLayoutStore(
    (s) => s.setVoidTraderAutoResizeHeight,
  )
  const syncVoidTraderHeight = useLayoutStore((s) => s.syncVoidTraderHeight)
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const [isActiveModalOpen, setIsActiveModalOpen] = useState<boolean>(false)
  const [isLastManifestModalOpen, setIsLastManifestModalOpen] =
    useState<boolean>(false)

  // 双态高度自动同步：仅当数据已就绪、非编辑态且开启了 autoResizeHeight 时幂等触发
  const hasData = Boolean(data)
  const isBaroActive = Boolean(data?.isActive)
  useEffect(() => {
    if (!hasData || isEditMode || !voidTraderConfig.autoResizeHeight) return
    syncVoidTraderHeight(isBaroActive)
  }, [
    hasData,
    isBaroActive,
    isEditMode,
    voidTraderConfig.autoResizeHeight,
    syncVoidTraderHeight,
  ])

  const wishlist = useBaroWishlist(
    data?.isActive ? data.activationMs : null,
    data?.items ?? [],
  )

  const lastManifest = useMemo(
    () => getStoredBaroLastManifest(),
    // 当在线状态或实盘数据刷新时重读上期存档
    [data?.isActive, data?.activationMs, data?.items.length],
  )

  const progressPercent = useMemo(
    () => computeBaroCycleProgress(data, nowMs),
    [data, nowMs],
  )

  // 形态判定（同行对齐浏览态下不因 RGL 历史高度误判：到访全宽直显，离去自然收矮为横幅）
  const isActiveFullView =
    Boolean(data?.isActive) &&
    (!isGridMode ||
      (isRowAlignBrowse
        ? gridW >= 8
        : gridW >= 8 && gridH >= VOID_TRADER_TALL_MIN_H))
  const isActiveCompactFallback =
    Boolean(data?.isActive) &&
    isGridMode &&
    (isRowAlignBrowse
      ? gridW < 8
      : gridH < VOID_TRADER_TALL_MIN_H || gridW < 8)
  const isAwayTallView =
    Boolean(data && !data.isActive) &&
    isGridMode &&
    !isRowAlignBrowse &&
    gridH >= VOID_TRADER_TALL_MIN_H

  // 形态 2 矮/窄卡高亮预览列表（优先 Mod + 武器，不足时回退至列表前段）
  const highlightPreviewItems = useMemo(() => {
    const items = data?.items ?? []
    const combat = items.filter(
      (item) => item.category === 'mod' || item.category === 'weapon',
    )
    const source = combat.length > 0 ? combat : items
    return source.slice(
      0,
      !isRowAlignBrowse && gridH <= COLLAPSED_STRIP_MAX_H ? 4 : 8,
    )
  }, [data?.items, gridH, isRowAlignBrowse])

  const isNarrowHeader = isGridMode && gridW <= 4

  const headerRight = data ? (
    <div className="flex items-center gap-1.5">
      <span
        title={data.isActive ? `已到达 · ${data.location}` : '旅途中'}
        className={`wf-badge h-7 max-w-[220px] gap-1.5 px-2.5 ${
          data.isActive
            ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
            : 'bg-[var(--bg-panel)] text-[var(--text-secondary)]'
        }`}
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            data.isActive ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]'
          }`}
        />
        <span className="truncate">
          {data.isActive
            ? isNarrowHeader
              ? '已到达'
              : `已到达 · ${data.location}`
            : '旅途中'}
        </span>
      </span>

      <span
        title={data.isActive ? '距离开倒计时' : '距抵达倒计时'}
        className="wf-header-timer"
      >
        <Clock
          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
          aria-hidden="true"
        />
        <span>
          {formatCountdown(data.targetCountdownMs, nowMs, {
            padHours: true,
          })}
        </span>
      </span>
    </div>
  ) : undefined

  const renderAwayBanner = (showLastModalTrigger: boolean) => {
    if (!data) return null
    const lastDateText = lastManifest
      ? formatBeijingMonthDay(
          lastManifest.activationMs ?? lastManifest.savedAtMs,
        )
      : ''
    const isNarrowBanner = isGridMode && gridW <= 6

    return (
      <div
        className={`rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] ${
          isNarrowBanner ? 'space-y-2.5 p-3' : 'px-3.5 py-2.5'
        }`}
      >
        <div
          className={
            isNarrowBanner
              ? 'flex flex-col gap-2.5'
              : 'flex flex-wrap items-center justify-between gap-x-5 gap-y-2'
          }
        >
          {/* 左区：下次到达地点 + 精确北京时间 */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <div className="wf-title-item flex min-w-0 items-center gap-1.5 text-[var(--text-primary)]">
              <PlanetIcon
                name={data.planetName}
                className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
              />
              <span className="truncate">{data.location}</span>
            </div>
            <span className="wf-meta-tag text-[var(--text-secondary)]">
              {formatBeijingShortDateTime(data.activationMs)} 抵达
            </span>
          </div>

          {/* 中区：14 天回归周期平滑进度条（按 12 天离开窗口推算） */}
          <div className="flex min-w-[160px] flex-1 items-center gap-2.5">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.12]"
              role="progressbar"
              aria-label="虚空商人回归周期进度"
              aria-valuenow={Math.round(progressPercent)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-500"
                style={{ width: `${progressPercent.toFixed(1)}%` }}
              />
            </div>
            <span className="wf-meta shrink-0 text-[var(--text-secondary)] tabular-nums">
              {Math.round(progressPercent)}%
            </span>
          </div>

          {/* 右区：上期到访货单回看入口（仅当本地存在存档时显现） */}
          {showLastModalTrigger && lastManifest && lastManifest.items.length > 0 && (
            <button
              type="button"
              onClick={() => setIsLastManifestModalOpen(true)}
              className="wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]"
            >
              <History
                className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                aria-hidden="true"
              />
              <span className="tabular-nums">
                上期货单（{lastDateText} · {lastManifest.items.length} 件）
              </span>
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      <CardShell
        title="虚空商人 - Baro Ki'Teer"
        iconId="module-baro"
        headerRight={headerRight}
        bodyClassName={
          isRowAlignBrowse && !isAnchoredScrollCard
            ? 'flex flex-1 flex-col'
            : 'flex min-h-0 flex-col overflow-clip'
        }
        editConfig={{
          label: '虚空商人高度与货单显示设置',
          popoverTitle: '虚空商人设置',
          renderPopover: ({ close }) => (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
                <span className="wf-body font-semibold text-[var(--text-primary)]">
                  离开时自动收缩高度
                </span>
                <FlipSwitch
                  size="sm"
                  checked={voidTraderConfig.autoResizeHeight}
                  onChange={setVoidTraderAutoResizeHeight}
                  ariaLabel="离开时自动收缩高度"
                />
              </div>

              <OpenAlertSettingsButton
                label="虚空商人提醒设置"
                onBeforeOpen={close}
              />

              <HideModuleButton
                onHide={() => {
                  close()
                  setCardVisible('voidTrader', false)
                }}
              />
            </div>
          ),
        }}
        isLoading={isLoading}
        error={error}
        onRetry={onRetry}
        isEditMode={isEditMode}
        isGridMode={isGridMode}
      >
        {!data ? (
          <div className="wf-body flex flex-1 items-center justify-center rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 px-4 py-6 text-center text-[var(--text-secondary)]">
            暂无虚空商人行程数据
          </div>
        ) : isActiveFullView ? (
          /* 形态 1：到达态全宽舒展直显（w >= 4 && h >= 10，或移动端流式） */
          <BaroManifestBrowser
            items={data.items}
            wishlist={wishlist}
            scrollMaxHeightClass={!isGridMode ? 'max-h-[460px]' : undefined}
            scrollMaxHeightPx={
              isRowAlignBrowse &&
              !isAnchoredScrollCard &&
              soloScrollMaxHeightPx !== null
                ? Math.max(240, soloScrollMaxHeightPx - 140)
                : undefined
            }
          />
        ) : isActiveCompactFallback ? (
          /* 形态 2：到达态矮卡/窄卡降级（h < 10 || w < 4） */
          <div className="flex min-h-0 flex-1 flex-col justify-between gap-2.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3">
            <div className="min-h-0 flex-1 space-y-2 overflow-clip">
              <div className="flex items-center justify-between gap-2">
                <div className="wf-meta flex min-w-0 items-center gap-1.5 text-[var(--text-secondary)]">
                  <PlanetIcon
                    name={data.planetName}
                    className="h-3.5 w-3.5 shrink-0"
                  />
                  <span className="truncate">{data.location}</span>
                </div>
                <span className="wf-meta-tag shrink-0">
                  共 {data.items.length} 件商品
                </span>
              </div>

              {highlightPreviewItems.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {highlightPreviewItems.map((item) => (
                    <span key={item.id} className="wf-chip wf-chip-highlight">
                      {item.name}
                    </span>
                  ))}
                  {data.items.length > highlightPreviewItems.length && (
                    <span className="wf-chip bg-[var(--bg-card)]">
                      +{data.items.length - highlightPreviewItems.length} 件
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2">
              {wishlist.selectedItemCount > 0 ? (
                <span className="wf-meta text-[var(--text-secondary)] tabular-nums">
                  {wishlist.totalQuantity > wishlist.selectedItemCount
                    ? `已选 ${wishlist.selectedItemCount} 项 · 共 ${wishlist.totalQuantity} 件`
                    : `已选 ${wishlist.selectedItemCount} 件`}{' '}
                  ·{' '}
                  <strong className="font-semibold text-[var(--sem-amber-text)]">
                    {wishlist.totalDucats.toLocaleString('en-US')}
                  </strong>{' '}
                  杜卡德
                </span>
              ) : (
                <span className="wf-meta-tag">
                  离开：{formatBeijingShortDateTime(data.expiryMs)}
                </span>
              )}

              <button
                type="button"
                onClick={() => setIsActiveModalOpen(true)}
                className="wf-body inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-item)] bg-[var(--accent-solid)] px-3 font-semibold text-[var(--accent-on-solid)] transition hover:bg-[var(--accent-solid-hover)]"
              >
                <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>完整清单与算账（{data.items.length} 件）</span>
              </button>
            </div>
          </div>
        ) : isAwayTallView ? (
          /* 形态 3b：离开态手动拉高（!isActive && h >= 10）— 横幅 + 原地上期到访货单回顾（只读） */
          <div className="flex min-h-0 flex-1 flex-col gap-2.5">
            {renderAwayBanner(false)}

            {lastManifest && lastManifest.items.length > 0 ? (
              <div className="flex min-h-0 flex-1 flex-col rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
                <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <History
                      className="h-3.5 w-3.5 text-[var(--accent)]"
                      aria-hidden="true"
                    />
                    <h3 className="wf-title-sub text-[var(--text-primary)]">
                      上期到访货单回顾
                    </h3>
                    <span className="wf-badge bg-[var(--bg-panel)] text-[var(--text-secondary)]">
                      只读
                    </span>
                  </div>
                  <span className="wf-meta-tag">
                    {formatBeijingMonthDay(
                      lastManifest.activationMs ?? lastManifest.savedAtMs,
                    )}{' '}
                    · {lastManifest.location} · {lastManifest.items.length} 件
                  </span>
                </div>

                <BaroManifestBrowser
                  items={lastManifest.items}
                  readOnly
                />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/50 px-4 py-6 text-center">
                <p className="wf-body font-semibold text-[var(--text-primary)]">
                  Baro Ki&apos;Teer 正在虚空中筹备下期货物
                </p>
                <p className="wf-meta text-[var(--text-secondary)] tabular-nums">
                  预计 {formatBeijingShortDateTime(data.activationMs)} 抵达{' '}
                  {data.location}
                  {data.expiryMs
                    ? ` · ${formatBeijingShortDateTime(data.expiryMs)} 离开`
                    : ''}
                </p>
              </div>
            )}
          </div>
        ) : (
          /* 形态 3a：离开态默认收缩全宽横幅（!isActive && h < 10） */
          <div className="flex flex-1 flex-col justify-center">
            {renderAwayBanner(true)}
          </div>
        )}
      </CardShell>

      {/* 形态 2 居中模态：完整货单勾选与双货币算账 */}
      {data?.isActive && (
        <BaroCenterModal
          open={isActiveModalOpen}
          onClose={() => setIsActiveModalOpen(false)}
          title="Baro Ki'Teer 完整货单与算账"
          subtitle={`${data.location} · 离开时间 ${formatBeijingShortDateTime(data.expiryMs)}（北京时间）`}
          headerBadge={
            <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)]">
              共 {data.items.length} 件
            </span>
          }
        >
          <BaroManifestBrowser
            items={data.items}
            wishlist={wishlist}
          />
        </BaroCenterModal>
      )}

      {/* 形态 3a 居中模态：上期到访货单只读回看 */}
      {lastManifest && lastManifest.items.length > 0 && (
        <BaroCenterModal
          open={isLastManifestModalOpen}
          onClose={() => setIsLastManifestModalOpen(false)}
          title="上期到访货单回顾"
          subtitle={`${lastManifest.location} · 到访日期 ${formatBeijingMonthDay(
            lastManifest.activationMs ?? lastManifest.savedAtMs,
          )}（北京时间）`}
          headerBadge={
            <span className="wf-badge bg-[var(--bg-panel)] text-[var(--text-secondary)]">
              只读 · {lastManifest.items.length} 件
            </span>
          }
        >
          <BaroManifestBrowser
            items={lastManifest.items}
            readOnly
          />
        </BaroCenterModal>
      )}
    </>
  )
}
