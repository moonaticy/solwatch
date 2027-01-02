import { useMemo, useRef } from 'react'
import { Clock, RefreshCw, RotateCcw } from 'lucide-react'
import { useShortCardBalance } from '../../hooks/useShortCardBalance'
import type { IncursionItem, IncursionsData } from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import { useTodoStore } from '../../store/useTodoStore'
import {
  formatCountdown,
  getBeijingDailyCycleStartMs,
} from '../../utils/time'
import { PlanetIcon } from '../icons/PlanetIcon'
import { FlipSwitch } from '../ui/FlipSwitch'
import {
  ElasticCheckboxIndicator,
  HideModuleButton,
  QuickAddAlertButton,
  triggerElasticRowNudge,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface IncursionsCardProps {
  data: IncursionsData
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

export function IncursionsCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: IncursionsCardProps) {
  const rowRefs = useRef<Map<string, HTMLLabelElement>>(new Map())
  const {
    widthTier,
    heightTier,
    isRowAlignBrowse,
    hasPinnedRowHeight,
    allowShortCardBalance,
    shortCardBalanceMaxSurplusPx,
  } = useCardLayout()
  const isQuarterWidth = widthTier === 'micro' || widthTier === 'quarter'
  const isCompactWidth = isQuarterWidth || widthTier === 'compact'
  const isExpandedHeight =
    !isGridMode ||
    (isRowAlignBrowse && !hasPinnedRowHeight) ||
    heightTier === 'l' ||
    heightTier === 'xl'

  const balanceRowCount = isCompactWidth
    ? data.items.length
    : Math.ceil(data.items.length / 2)
  const balance = useShortCardBalance({
    enabled:
      allowShortCardBalance && isExpandedHeight && data.items.length > 0,
    itemCount: balanceRowCount,
    baseGapPx: isCompactWidth ? 6 : 10,
    maxGapPx: isCompactWidth ? 13 : 14,
    maxItemPadYDeltaPx: 5,
    maxSurplusPx: shortCardBalanceMaxSurplusPx,
  })
  const compactItemPadY = 6 + balance.itemPadYDeltaPx
  const regularItemPadY = 8 + balance.itemPadYDeltaPx

  const checkEnabled = useLayoutStore((s) => s.incursionsCheckEnabled)
  const setIncursionsCheckEnabled = useLayoutStore(
    (s) => s.setIncursionsCheckEnabled,
  )
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const dailyCycleStartMs = useTodoStore((s) => s.incursionDailyCycleStartMs)
  const rawCheckedIds = useTodoStore((s) => s.incursionCheckedIds)
  const toggleIncursionChecked = useTodoStore((s) => s.toggleIncursionChecked)
  const resetDailyIncursionChecks = useTodoStore(
    (s) => s.resetDailyIncursionChecks,
  )

  const expectedDailyStartMs = getBeijingDailyCycleStartMs(nowMs)
  const checkedSet = useMemo(
    () =>
      new Set(
        dailyCycleStartMs === expectedDailyStartMs ? rawCheckedIds : [],
      ),
    [dailyCycleStartMs, expectedDailyStartMs, rawCheckedIds],
  )

  const completedCount = useMemo(
    () =>
      data.items.reduce(
        (acc, item) => (checkedSet.has(item.id) ? acc + 1 : acc),
        0,
      ),
    [data.items, checkedSet],
  )

  const handleToggleRow = (incursionId: string) => {
    toggleIncursionChecked(incursionId, nowMs)
    const rowEl = rowRefs.current.get(incursionId) ?? null
    triggerElasticRowNudge(rowEl)
  }

  const renderCompactRow = (item: IncursionItem, idx: number) => {
    const isChecked = checkedSet.has(item.id)

    /* h=3(l) 展开完整星球、节点与阵营细节 */
    if (isExpandedHeight) {
      if (checkEnabled) {
        return (
          <label
            key={item.id}
            ref={(el) => {
              if (el) {
                rowRefs.current.set(item.id, el)
              } else {
                rowRefs.current.delete(item.id)
              }
            }}
            style={
              balance.isBalanced
                ? { paddingBlock: `${compactItemPadY}px` }
                : undefined
            }
            className={`flex max-h-[76px] cursor-pointer select-none items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-1.5 transition ${
              isChecked
                ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)]/45'
                : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <ElasticCheckboxIndicator
                checked={isChecked}
                onChange={() => handleToggleRow(item.id)}
                ariaLabel={`${item.missionType} · ${item.planetName} ${item.nodeName}`}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="wf-elastic-strike wf-title-item truncate"
                    data-checked={isChecked ? 'true' : 'false'}
                  >
                    {item.missionType}
                  </span>
                  <span className="wf-meta-tag shrink-0 rounded-[var(--radius-chip)] bg-[var(--bg-card)] px-1.5 py-0.5">
                    {item.faction}
                  </span>
                </div>
                <p
                  className={`wf-body mt-0.5 flex items-center gap-1 truncate transition-colors ${
                    isChecked
                      ? 'text-[var(--text-muted)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <PlanetIcon name={item.planetName} />
                  <span className="truncate">
                    {item.planetName} · {item.nodeName}
                  </span>
                </p>
              </div>
            </div>
            <span
              className={`wf-chip shrink-0 tabular-nums ${
                isChecked
                  ? 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                  : 'wf-chip-highlight'
              }`}
            >
              +5
            </span>
          </label>
        )
      }

      return (
        <div
          key={item.id}
          style={
            balance.isBalanced
              ? { paddingBlock: `${compactItemPadY}px` }
              : undefined
          }
          className="flex max-h-[76px] items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-1.5"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="wf-micro flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--text-secondary)]">
              {idx + 1}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="wf-title-item truncate text-[var(--text-primary)]">
                  {item.missionType}
                </span>
                <span className="wf-meta-tag shrink-0 rounded-[var(--radius-chip)] bg-[var(--bg-card)] px-1.5 py-0.5">
                  {item.faction}
                </span>
              </div>
              <p className="wf-body mt-0.5 flex items-center gap-1 truncate text-[var(--text-secondary)]">
                <PlanetIcon name={item.planetName} />
                <span className="truncate">
                  {item.planetName} · {item.nodeName}
                </span>
              </p>
            </div>
          </div>
          <span className="wf-chip wf-chip-highlight shrink-0 tabular-nums">
            {isQuarterWidth ? '+5' : '+5 精华'}
          </span>
        </div>
      )
    }

    /* h=2(m) 精准单行 5 条免滚动布局 */
    if (checkEnabled) {
      return (
        <label
          key={item.id}
          ref={(el) => {
            if (el) {
              rowRefs.current.set(item.id, el)
            } else {
              rowRefs.current.delete(item.id)
            }
          }}
          className={`flex min-h-[30px] cursor-pointer select-none items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-1 transition ${
            isChecked
              ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)]/45'
              : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <ElasticCheckboxIndicator
              checked={isChecked}
              onChange={() => handleToggleRow(item.id)}
              ariaLabel={`${item.missionType} · ${item.planetName} ${item.nodeName}`}
            />
            <span
              className="wf-elastic-strike wf-title-item shrink-0"
              data-checked={isChecked ? 'true' : 'false'}
            >
              {item.missionType}
            </span>
          </div>

          <span
            className={`wf-body inline-flex min-w-0 items-center gap-1 truncate transition-colors ${
              isChecked
                ? 'text-[var(--text-muted)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <PlanetIcon name={item.planetName} />
            <span className="truncate">{item.nodeName}</span>
          </span>
        </label>
      )
    }

    return (
      <div
        key={item.id}
        className="flex min-h-[30px] items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-1"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="wf-micro flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--text-secondary)]">
            {idx + 1}
          </span>
          <span className="wf-title-item truncate text-[var(--text-primary)]">
            {item.missionType}
          </span>
        </div>

        <span className="wf-body inline-flex min-w-0 items-center gap-1 truncate text-[var(--text-secondary)]">
          <PlanetIcon name={item.planetName} />
          <span className="truncate">
            {item.planetName} · {item.nodeName}
          </span>
        </span>
      </div>
    )
  }

  const renderRegularCard = (item: IncursionItem, idx: number) => {
    const isChecked = checkedSet.has(item.id)

    if (checkEnabled) {
      return (
        <label
          key={item.id}
          ref={(el) => {
            if (el) {
              rowRefs.current.set(item.id, el)
            } else {
              rowRefs.current.delete(item.id)
            }
          }}
          style={
            balance.isBalanced
              ? { paddingBlock: `${regularItemPadY}px` }
              : undefined
          }
          className={`flex max-h-[84px] cursor-pointer select-none items-center justify-between gap-2.5 rounded-[var(--radius-item)] border px-3 py-2 transition ${
            isChecked
              ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)]/45'
              : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <ElasticCheckboxIndicator
              checked={isChecked}
              onChange={() => handleToggleRow(item.id)}
              ariaLabel={`${item.missionType} · ${item.planetName} ${item.nodeName}`}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="wf-elastic-strike wf-title-item"
                  data-checked={isChecked ? 'true' : 'false'}
                >
                  {item.missionType}
                </span>
                <span className="wf-meta-tag rounded-[var(--radius-chip)] bg-[var(--bg-card)] px-1.5 py-0.5">
                  {item.faction}
                </span>
              </div>
              <p
                className={`wf-body mt-0.5 flex items-center gap-1 truncate transition-colors ${
                  isChecked
                    ? 'text-[var(--text-muted)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <PlanetIcon name={item.planetName} />
                <span className="truncate">
                  {item.planetName} · {item.nodeName}
                </span>
              </p>
            </div>
          </div>

          <span
            className={`wf-chip shrink-0 tabular-nums transition-colors ${
              isChecked
                ? 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                : 'wf-chip-highlight'
            }`}
          >
            +5 精华
          </span>
        </label>
      )
    }

    return (
      <div
        key={item.id}
        style={
          balance.isBalanced
            ? { paddingBlock: `${regularItemPadY}px` }
            : undefined
        }
        className="flex max-h-[84px] items-center justify-between gap-2.5 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="wf-micro flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--text-secondary)]">
            {idx + 1}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="wf-title-item truncate text-[var(--text-primary)]">
                {item.missionType}
              </span>
              <span className="wf-meta-tag rounded-[var(--radius-chip)] bg-[var(--bg-card)] px-1.5 py-0.5">
                {item.faction}
              </span>
              {item.levelRangeText && (
                <span className="wf-meta-tag">
                  {item.levelRangeText}
                </span>
              )}
            </div>
            <p className="wf-body mt-0.5 flex items-center gap-1 truncate text-[var(--text-secondary)]">
              <PlanetIcon name={item.planetName} />
              <span className="truncate">
                {item.planetName} · {item.nodeName}
              </span>
            </p>
          </div>
        </div>

        <span className="wf-chip wf-chip-highlight shrink-0 tabular-nums">
          +5 精华
        </span>
      </div>
    )
  }

  return (
    <CardShell
      title="钢铁侵袭"
      iconId="module-incursions"
      bodyFlexColumn={allowShortCardBalance || isRowAlignBrowse}
      headerRight={
        <div className="flex items-center gap-1">
          {checkEnabled && data.items.length > 0 && (
            <span
              className={`wf-badge tabular-nums ${
                isCompactWidth ? '!h-6 !px-1.5 !text-[11px]' : 'h-7'
              } ${
                completedCount === data.items.length
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'bg-[var(--bg-panel)] text-[var(--text-primary)]'
              }`}
            >
              {completedCount}/{data.items.length}
            </span>
          )}
          <span
            className={`wf-header-timer ${
              isCompactWidth ? '!gap-1 !px-2 !text-[12px]' : ''
            }`}
            title="每日北京时间 08:00 准时重置"
          >
            {!isQuarterWidth && (
              <Clock
                className={`shrink-0 text-[var(--accent)] ${
                  isCompactWidth ? 'h-3 w-3' : 'h-3.5 w-3.5'
                }`}
                aria-hidden="true"
              />
            )}
            <span>
              {formatCountdown(data.resetExpiryMs, nowMs, { padHours: true })}
            </span>
          </span>
        </div>
      }
      editConfig={{
        label: '钢铁侵袭打卡与显示设置',
        popoverTitle: '钢铁侵袭设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
              <span className="wf-body font-semibold text-[var(--text-primary)]">
                每日打卡勾选
              </span>
              <FlipSwitch
                size="sm"
                checked={checkEnabled}
                onChange={setIncursionsCheckEnabled}
                ariaLabel="每日打卡勾选"
              />
            </div>

            {checkEnabled && completedCount > 0 && (
              <button
                type="button"
                onClick={() => resetDailyIncursionChecks(nowMs)}
                className="wf-body flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-semibold text-[var(--accent-text)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重置今日打卡</span>
              </button>
            )}

            <QuickAddAlertButton
              preset={{ category: 'incursion' }}
              onBeforeOpen={close}
            />

            <HideModuleButton
              onHide={() => {
                close()
                setCardVisible('incursions', false)
              }}
            />
          </div>
        ),
      }}
      isLoading={isLoading}
      loadingHint="正在同步钢铁侵袭…"
      error={error}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
    >
      {data.items.length === 0 ? (
        <div className="wf-body flex flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 px-3 py-6 text-center text-[var(--text-secondary)]">
          <span>钢铁侵袭排期已过期或暂缺</span>
          <button
            type="button"
            onClick={onRetry}
            className="wf-micro inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>重试</span>
          </button>
        </div>
      ) : isCompactWidth ? (
        /* 窄卡：5 行纵列；同行对齐且落差适中时通过有上限弹性呼吸柔和补齐，大幅自定义自动退场保持顶部紧凑 */
        <div
          ref={balance.containerRef}
          className={
            allowShortCardBalance || isRowAlignBrowse
              ? 'flex flex-1 flex-col'
              : undefined
          }
        >
          <div
            ref={balance.contentRef}
            style={{ gap: `${balance.gapPx}px` }}
            className="flex flex-col overflow-x-hidden"
          >
            {data.items.map((item, idx) => renderCompactRow(item, idx))}
          </div>
        </div>
      ) : (
        /* 半宽/宽态：2 列网格排布 5 个侵袭任务，完整展示星球、节点名与任务类型 */
        <div
          ref={balance.containerRef}
          className={
            allowShortCardBalance || isRowAlignBrowse
              ? 'flex flex-1 flex-col'
              : undefined
          }
        >
          <div
            ref={balance.contentRef}
            style={
              isExpandedHeight
                ? { rowGap: `${balance.gapPx}px`, columnGap: '10px' }
                : undefined
            }
            className={`grid grid-cols-2 overflow-x-hidden ${
              isExpandedHeight ? '' : 'gap-1.5'
            }`}
          >
            {data.items.map((item, idx) => renderRegularCard(item, idx))}
          </div>
        </div>
      )}
    </CardShell>
  )
}
