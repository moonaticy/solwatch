import {
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { BookOpen, RefreshCw, Star } from 'lucide-react'
import {
  ALL_CORE_VENDOR_WEAPONS,
  TENET_VENDOR_WEAPONS,
  VALENCE_ELEMENT_MAP,
  classifyValenceTier,
  formatValencePercent,
  getVendorCycleWindow,
  resolveVendorWeaponZhName,
  stripVendorWeaponPrefix,
  type VendorId,
} from '../../data/vendorWeapons'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import { useVendorMaxedTracker } from '../../hooks/useVendorMaxedTracker'
import {
  useVendorRotation,
  type VendorChannelState,
} from '../../hooks/useVendorRotation'
import type { VendorWeaponsSubId } from '../../store/defaultLayouts'
import { useLayoutStore } from '../../store/useLayoutStore'
import { formatCountdown } from '../../utils/time'
import { DragGripHandle, DragReorderList } from '../ui/DragReorderList'
import { FlipSwitch } from '../ui/FlipSwitch'
import { SlidingNumber } from '../ui/SlidingNumber'
import { StatusMark, type StatusMarkState } from '../ui/StatusMark'
import {
  ElasticCheckboxIndicator,
  HideModuleButton,
  QuickAddAlertButton,
  triggerElasticRowNudge,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

const LazyVendorCatalogModal = lazy(() =>
  import('../ui/VendorCatalogModal').then((m) => ({
    default: m.VendorCatalogModal,
  })),
)

export interface VendorWeaponsCardProps {
  nowMs: number
  isEditMode?: boolean
  isGridMode?: boolean
}

const VENDOR_META: Record<
  VendorId,
  {
    shortTitle: string
    npcName: string
    emptyHint: string
  }
> = {
  tenet: {
    shortTitle: '信条',
    npcName: '艾尔戈·格拉斯',
    emptyHint: '暂无信条库存',
  },
  coda: {
    shortTitle: '终幕',
    npcName: '埃莉诺',
    emptyHint: '暂无终幕库存',
  },
}

function VendorColumnScrollArea({
  children,
  scrollable = true,
}: {
  children: ReactNode
  scrollable?: boolean
}) {
  const scrollFadeRef = useScrollEdgeFade<HTMLDivElement>(scrollable)
  if (!scrollable) {
    return <div className="flex min-h-0 flex-1 flex-col">{children}</div>
  }
  return (
    <div
      ref={scrollFadeRef}
      className="wf-scroll-area wf-scroll-fade flex min-h-0 flex-1 flex-col overflow-y-auto pr-0.5"
    >
      {children}
    </div>
  )
}

export function VendorWeaponsCard({
  nowMs,
  isEditMode = false,
  isGridMode = false,
}: VendorWeaponsCardProps) {
  const { isFixedGridHeight } = useCardLayout()
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)
  const groupConfig = useLayoutStore((s) => s.vendorWeaponsGroupConfig)
  const setVendorWeaponsOrder = useLayoutStore((s) => s.setVendorWeaponsOrder)
  const setVendorWeaponsSubVisible = useLayoutStore(
    (s) => s.setVendorWeaponsSubVisible,
  )

  const rotation = useVendorRotation(nowMs)
  const tracker = useVendorMaxedTracker()

  const isRefreshingAny =
    rotation.tenet.isRefreshing || rotation.coda.isRefreshing

  const hiddenSet = useMemo(
    () => new Set<VendorWeaponsSubId>(groupConfig.hidden),
    [groupConfig.hidden],
  )

  const visibleVendors = useMemo<VendorWeaponsSubId[]>(() => {
    const visible = groupConfig.order.filter((id) => !hiddenSet.has(id))
    return visible.length > 0 ? visible : [groupConfig.order[0] ?? 'tenet']
  }, [groupConfig.order, hiddenSet])

  const [isCatalogOpen, setIsCatalogOpen] = useState<boolean>(false)
  const [hasOpenedCatalog, setHasOpenedCatalog] = useState<boolean>(false)
  const [isWideTwoCol, setIsWideTwoCol] = useState<boolean>(false)
  const [refreshBtnHovered, setRefreshBtnHovered] = useState<boolean>(false)
  const [justRefreshed, setJustRefreshed] = useState<boolean>(false)
  const [justMaxedKey, setJustMaxedKey] = useState<string | null>(null)

  const gridRef = useRef<HTMLDivElement | null>(null)
  const rowRefs = useRef<Map<string, HTMLElement>>(new Map())
  const prevRefreshingAnyRef = useRef<boolean>(false)
  const sheenTimerRef = useRef<number | null>(null)

  useEffect(() => {
    let timerId: number | null = null
    const hasError = Boolean(rotation.tenet.error || rotation.coda.error)
    if (prevRefreshingAnyRef.current && !isRefreshingAny && !hasError) {
      setJustRefreshed(true)
      timerId = window.setTimeout(() => {
        setJustRefreshed(false)
      }, 650)
    }
    prevRefreshingAnyRef.current = isRefreshingAny
    return () => {
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [isRefreshingAny, rotation.tenet.error, rotation.coda.error])

  useEffect(() => {
    return () => {
      if (sheenTimerRef.current !== null) {
        window.clearTimeout(sheenTimerRef.current)
      }
    }
  }, [])

  // 与 @[480px]:grid-cols-2 断点严格同步，窄卡单列或隐藏单栏时自动退场保持标准紧凑
  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const updateWidth = () => {
      const next = el.clientWidth >= 480
      setIsWideTwoCol((prev) => (prev === next ? prev : next))
    }
    updateWidth()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(updateWidth)
    ro.observe(el)
    return () => ro.disconnect()
  }, [visibleVendors.length])

  const isSideBySide = visibleVendors.length === 2 && isWideTwoCol
  const tenetTotalCount = TENET_VENDOR_WEAPONS.length
  const codaTotalCount = Math.max(
    1,
    ALL_CORE_VENDOR_WEAPONS.length - tenetTotalCount,
  )
  const tenetMaxedCount = tracker.getMaxedCount('tenet')
  const codaMaxedCount = tracker.getMaxedCount('coda')

  useEffect(() => {
    if (isCatalogOpen && !hasOpenedCatalog) {
      setHasOpenedCatalog(true)
    }
  }, [isCatalogOpen, hasOpenedCatalog])

  const handleToggleMaxed = (vendor: VendorId, weaponKey: string) => {
    const wasMaxed = tracker.isMaxed(vendor, weaponKey)
    const refKey = `${vendor}:${weaponKey}`
    tracker.toggleMaxed(vendor, weaponKey)
    triggerElasticRowNudge(rowRefs.current.get(refKey) ?? null)

    // M12.5 武器 60% 毕业「单次哑光微掠光」：仅在用户手动标记「未满 → 已满 60%」瞬间触发一次
    if (!wasMaxed) {
      setJustMaxedKey(refKey)
      if (sheenTimerRef.current !== null) {
        window.clearTimeout(sheenTimerRef.current)
      }
      sheenTimerRef.current = window.setTimeout(() => {
        setJustMaxedKey((cur) => (cur === refKey ? null : cur))
        sheenTimerRef.current = null
      }, 360)
    } else if (justMaxedKey === refKey) {
      setJustMaxedKey(null)
    }
  }

  const renderValenceBadge = (percent1dp: number, isMaxed: boolean) => {
    const tier = classifyValenceTier(percent1dp)
    const text = formatValencePercent(percent1dp)

    if (isMaxed) {
      return (
        <span className="inline-flex w-[60px] shrink-0 items-center justify-end">
          <span className="wf-meta pr-1.5 font-normal text-[var(--text-muted)] tabular-nums">
            {text}
          </span>
        </span>
      )
    }

    if (tier === 'max') {
      return (
        <span className="inline-flex w-[60px] shrink-0 items-center justify-end">
          <span className="wf-meta inline-flex items-center gap-0.5 rounded-[var(--radius-chip)] bg-[var(--accent-solid)] px-1.5 py-0.5 font-semibold text-[var(--accent-on-solid)] tabular-nums">
            <Star
              className="h-2.5 w-2.5 shrink-0 fill-current"
              aria-hidden="true"
            />
            <span>{text}</span>
          </span>
        </span>
      )
    }

    if (tier === 'high') {
      return (
        <span className="inline-flex w-[60px] shrink-0 items-center justify-end">
          <span className="wf-meta rounded-[var(--radius-chip)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-semibold text-[var(--accent-text)] tabular-nums">
            {text}
          </span>
        </span>
      )
    }

    if (tier === 'normal') {
      return (
        <span className="inline-flex w-[60px] shrink-0 items-center justify-end">
          <span className="wf-meta pr-1.5 font-semibold text-[var(--text-primary)] tabular-nums">
            {text}
          </span>
        </span>
      )
    }

    return (
      <span className="inline-flex w-[60px] shrink-0 items-center justify-end">
        <span className="wf-meta pr-1.5 font-normal text-[var(--text-secondary)] tabular-nums">
          {text}
        </span>
      </span>
    )
  }

  /**
   * 倒计时始终按固定 4 天北京时间 08:00 周期正常走秒，绝不被「手动更新」盖掉：
   * - 若快照仍在有效期内，优先使用实盘 expiresAtMs；
   * - 若已过轮换时刻但上游尚未发布新一轮，按本地 4 天周期继续显示倒计时，并在标题旁以克制小标记提示。
   */
  const renderCountdownPill = (
    vendor: VendorId,
    channel: VendorChannelState,
  ) => {
    const snap = channel.snapshot
    const targetMs =
      snap && snap.expiresAtMs > nowMs
        ? snap.expiresAtMs
        : getVendorCycleWindow(vendor, nowMs).expiryMs

    return (
      <span
        className="wf-header-timer !h-6 !px-2 !text-[12px]"
        title="距本轮北京时间 08:00 轮换剩余时间"
      >
        <span>{formatCountdown(targetMs, nowMs, { padHours: true })}</span>
      </span>
    )
  }

  const renderWeaponRows = (vendor: VendorId, channel: VendorChannelState) => {
    const meta = VENDOR_META[vendor]

    if (channel.isLoading && !channel.snapshot) {
      return (
        <div className="space-y-1 py-0.5" aria-busy="true">
          {Array.from({ length: vendor === 'coda' ? 7 : 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[34px] motion-safe:animate-pulse rounded-[var(--radius-item)] bg-[var(--bg-card)]/70"
            />
          ))}
        </div>
      )
    }

    if (channel.error && !channel.snapshot) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] px-3 py-6 text-center">
          <p className="wf-meta text-[var(--text-secondary)]">{channel.error}</p>
          <button
            type="button"
            data-no-drag="true"
            onClick={() => rotation.refreshVendor(vendor, true)}
            className="wf-meta inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 py-1 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)]/80"
          >
            <RefreshCw className="h-3 w-3" />
            <span>重试</span>
          </button>
        </div>
      )
    }

    const items = channel.snapshot?.items ?? []
    if (items.length === 0) {
      return (
        <div className="wf-meta flex flex-1 items-center justify-center py-6 text-[var(--text-muted)]">
          {meta.emptyHint}
        </div>
      )
    }

    return (
      <div className="flex flex-col gap-1.5">
        {items.map((item) => {
          const isMaxed = tracker.isMaxed(vendor, item.key)
          const fullZhName = resolveVendorWeaponZhName(
            item.key,
            rotation.zhDict,
            rotation.dynamicWeaponNames,
          )
          const displayName = stripVendorWeaponPrefix(fullZhName)
          const elementMeta = VALENCE_ELEMENT_MAP[item.element]
          const refKey = `${vendor}:${item.key}`

          return (
            <label
              key={item.key}
              ref={(el) => {
                if (el) {
                  rowRefs.current.set(refKey, el)
                } else {
                  rowRefs.current.delete(refKey)
                }
              }}
              data-no-drag="true"
              className={`flex min-h-[34px] cursor-pointer select-none items-center justify-between gap-1.5 rounded-[var(--radius-item)] border px-2 py-1 transition-colors ${
                justMaxedKey === refKey ? 'wf-valence-sheen' : ''
              } ${
                isMaxed
                  ? 'border-transparent bg-[var(--bg-item)]/55 opacity-55 hover:opacity-80'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-item)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <ElasticCheckboxIndicator
                  checked={isMaxed}
                  onChange={() => handleToggleMaxed(vendor, item.key)}
                  ariaLabel={`标记 ${fullZhName} 已满 60%`}
                />
                <span
                  title={fullZhName}
                  className={`wf-body truncate whitespace-nowrap ${
                    isMaxed
                      ? 'font-normal text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/50'
                      : 'font-semibold text-[var(--text-primary)]'
                  }`}
                >
                  {displayName}
                </span>
              </span>

              <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                <span
                  title={elementMeta.labelZh}
                  data-sem-tone={isMaxed ? 'neutral' : elementMeta.semTone}
                  className={`wf-badge wf-sem-badge min-w-[2.5rem] ${
                    isMaxed ? 'font-normal opacity-80' : ''
                  }`}
                >
                  {elementMeta.labelZh}
                </span>

                {renderValenceBadge(item.percent1dp, isMaxed)}
              </span>
            </label>
          )
        })}
      </div>
    )
  }

  const renderCollectionProgressPanel = () => {
    const tenetPct = Math.min(100, (tenetMaxedCount / tenetTotalCount) * 100)
    const codaPct = Math.min(100, (codaMaxedCount / codaTotalCount) * 100)

    return (
      <button
        type="button"
        data-no-drag="true"
        onClick={() => setIsCatalogOpen(true)}
        title="点击打开武器图鉴"
        aria-label={`查看武器收集进度：信条 ${tenetMaxedCount}/${tenetTotalCount}，终幕 ${codaMaxedCount}/${codaTotalCount}，点击打开武器图鉴`}
        className="group flex flex-1 cursor-pointer flex-col justify-center gap-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-3 text-left transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]"
      >
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="wf-body font-semibold text-[var(--text-primary)]">
              信条
            </span>
            <span className="inline-flex items-baseline gap-1 tabular-nums">
              <span className="text-[15px] font-semibold leading-none text-[var(--text-primary)]">
                <SlidingNumber value={tenetMaxedCount} />
              </span>
              <span className="wf-meta text-[var(--text-secondary)]">
                / {tenetTotalCount}
              </span>
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300"
              style={{ width: `${tenetPct.toFixed(1)}%` }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="wf-body font-semibold text-[var(--text-primary)]">
              终幕
            </span>
            <span className="inline-flex items-baseline gap-1 tabular-nums">
              <span className="text-[15px] font-semibold leading-none text-[var(--text-primary)]">
                <SlidingNumber value={codaMaxedCount} />
              </span>
              <span className="wf-meta text-[var(--text-secondary)]">
                / {codaTotalCount}
              </span>
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]">
            <div
              className="h-full rounded-full bg-[var(--highlight)] transition-[width] duration-300"
              style={{ width: `${codaPct.toFixed(1)}%` }}
            />
          </div>
        </div>
      </button>
    )
  }

  const renderVendorColumn = (vendor: VendorId, channel: VendorChannelState) => {
    const meta = VENDOR_META[vendor]
    const codaBatch = vendor === 'coda' ? channel.snapshot?.codaBatch : undefined
    const isStale = Boolean(
      channel.snapshot &&
        (channel.isStale || channel.snapshot.expiresAtMs <= nowMs),
    )
    const showProgressBelow = isSideBySide && vendor === 'tenet'

    const panelNode = (
      <div
        key={showProgressBelow ? undefined : vendor}
        className={`flex min-h-0 min-w-0 flex-col rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5 ${
          showProgressBelow ? 'shrink-0' : 'flex-1'
        }`}
      >
        <div className="mb-2 flex shrink-0 items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3
              title={meta.npcName}
              className="wf-title-sub shrink-0 whitespace-nowrap text-[var(--text-primary)]"
            >
              {meta.shortTitle}
            </h3>
            {codaBatch && (
              <span className="wf-badge !h-[20px] shrink-0 !px-1.5 !text-[11px] bg-[var(--bg-card)] font-normal text-[var(--text-secondary)]">
                {codaBatch} 批
              </span>
            )}
            {isStale && (
              <button
                type="button"
                data-no-drag="true"
                disabled={channel.isRefreshing}
                onClick={() => rotation.refreshVendor(vendor, true)}
                className="wf-status-warning-pill wf-micro inline-flex h-[20px] shrink-0 cursor-pointer items-center gap-0.5 rounded-full px-1.5 font-semibold transition disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-2.5 w-2.5 shrink-0 ${
                    channel.isRefreshing ? 'motion-safe:animate-spin' : ''
                  }`}
                />
                <span>{channel.isRefreshing ? '同步中' : '手动更新'}</span>
              </button>
            )}
          </div>
          <div className="shrink-0">{renderCountdownPill(vendor, channel)}</div>
        </div>

        <VendorColumnScrollArea scrollable={isFixedGridHeight && !showProgressBelow}>
          {renderWeaponRows(vendor, channel)}
        </VendorColumnScrollArea>
      </div>
    )

    if (showProgressBelow) {
      return (
        <div
          key={vendor}
          className={`flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 ${
            isFixedGridHeight ? 'wf-scroll-area overflow-y-auto pr-0.5' : ''
          }`}
        >
          {panelNode}
          {renderCollectionProgressPanel()}
        </div>
      )
    }

    return panelNode
  }

  const vendorRefreshMarkState: StatusMarkState = isRefreshingAny
    ? 'loading'
    : justRefreshed
      ? 'success'
      : rotation.tenet.error || rotation.coda.error
        ? 'error'
        : 'idle'

  const headerRight = (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        data-no-drag="true"
        onClick={() => setIsCatalogOpen(true)}
        className="wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]"
        title="查看全部 19 把武器轮换批次与 60% 图鉴"
      >
        <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
        <span>图鉴</span>
      </button>

      <button
        type="button"
        data-no-drag="true"
        disabled={isRefreshingAny}
        onClick={() => rotation.refreshBoth(true)}
        onMouseEnter={() => setRefreshBtnHovered(true)}
        onMouseLeave={() => setRefreshBtnHovered(false)}
        aria-label="刷新武器数值轮换数据"
        title={justRefreshed ? '已同步最新轮换' : '刷新武器数值轮换数据'}
        className={`inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors disabled:opacity-60 ${
          justRefreshed
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
            : vendorRefreshMarkState === 'error'
              ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-dot)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]'
        }`}
      >
        <StatusMark
          status={vendorRefreshMarkState}
          hovered={refreshBtnHovered && !isRefreshingAny}
          size={14}
          strokeWidth={1.75}
          className={
            vendorRefreshMarkState === 'loading' ? 'text-[var(--accent)]' : ''
          }
        />
      </button>
    </div>
  )

  return (
    <>
      <CardShell
        title="武器数值轮换"
        iconId="module-vendor"
        headerRight={headerRight}
        isEditMode={isEditMode}
        isGridMode={isGridMode}
        bodyClassName={
          isFixedGridHeight
            ? '@container flex min-h-0 flex-1 flex-col overflow-hidden'
            : '@container flex flex-1 flex-col'
        }
        editConfig={{
          label: '武器数值轮换设置',
          popoverTitle: '武器数值轮换',
          renderPopover: ({ close }) => (
            <div className="space-y-2.5">
              {/* 子栏位排布顺序与显隐控制（保护至少保留 1 个开启） */}
              <DragReorderList<VendorWeaponsSubId>
                items={groupConfig.order}
                getItemKey={(id) => id}
                onReorder={setVendorWeaponsOrder}
                className="space-y-1.5"
                itemClassName="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1.5"
                renderItem={(subId, { isDragging, dragHandleProps }) => {
                  const meta = VENDOR_META[subId]
                  const isVisible = !hiddenSet.has(subId)
                  const isLastVisible = isVisible && visibleVendors.length <= 1

                  return (
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <DragGripHandle
                          dragHandleProps={dragHandleProps}
                          isDragging={isDragging}
                        />
                        <span
                          className={`wf-body shrink-0 whitespace-nowrap font-semibold ${
                            isVisible
                              ? 'text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {meta.shortTitle}
                        </span>
                        <span className="wf-meta truncate text-[var(--text-muted)]">
                          {meta.npcName}
                        </span>
                      </div>

                      <FlipSwitch
                        size="sm"
                        checked={isVisible}
                        disabled={isLastVisible}
                        onChange={(checked) =>
                          setVendorWeaponsSubVisible(subId, checked)
                        }
                        ariaLabel={`切换${meta.shortTitle}显示状态`}
                      />
                    </div>
                  )
                }}
              />

              <QuickAddAlertButton
                preset={{ category: 'vendorWeapon' }}
                onBeforeOpen={close}
              />

              <div className="border-t border-[var(--border-hairline)] pt-2">
                <HideModuleButton
                  onHide={() => {
                    close()
                    setCardVisible('vendorWeapons', false)
                  }}
                />
              </div>
            </div>
          ),
        }}
      >
        <div
          ref={gridRef}
          className={`grid min-h-0 flex-1 grid-cols-1 gap-2.5 ${
            visibleVendors.length > 1 ? '@[480px]:grid-cols-2' : ''
          }`}
        >
          {visibleVendors.map((vendorId) =>
            renderVendorColumn(
              vendorId,
              vendorId === 'tenet' ? rotation.tenet : rotation.coda,
            ),
          )}
        </div>
      </CardShell>

      {hasOpenedCatalog && (
        <Suspense fallback={null}>
          <LazyVendorCatalogModal
            open={isCatalogOpen}
            onClose={() => setIsCatalogOpen(false)}
            nowMs={nowMs}
            tenetSnapshot={rotation.tenet.snapshot}
            codaSnapshot={rotation.coda.snapshot}
            zhDict={rotation.zhDict}
            dynamicWeaponNames={rotation.dynamicWeaponNames}
            tracker={tracker}
          />
        </Suspense>
      )}
    </>
  )
}
