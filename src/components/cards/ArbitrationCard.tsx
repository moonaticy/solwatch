import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, Clock, RefreshCw, Sparkles, X } from 'lucide-react'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import type { ArbitrationData, ArbitrationEntry } from '../../services/parsers/types'
import {
  ARBITRATION_UPCOMING_COUNT_OPTIONS,
  MAX_ARBITRATION_UPCOMING_COUNT,
} from '../../store/defaultLayouts'
import { useLayoutStore } from '../../store/useLayoutStore'
import {
  extractArbitrationFilterOptions,
  formatArbitrationTargetLabel,
  formatArbitrationUpcomingTime,
  getActiveArbitrationTargets,
  matchesAnyArbitrationTarget,
} from '../../utils/arbitrationFilter'
import { formatBeijingHourMinute, formatCountdown } from '../../utils/time'
import { PlanetIcon } from '../icons/PlanetIcon'
import { ArbitrationScheduleModal } from '../ui/ArbitrationScheduleModal'
import { ArbitrationTargetFilterSection } from '../ui/ArbitrationTargetFilterSection'
import { SelectChip } from '../ui/SelectChip'
import { HideModuleButton, QuickAddAlertButton } from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface ArbitrationCardProps {
  data: ArbitrationData
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

export function ArbitrationCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: ArbitrationCardProps) {
  const customCountInputId = useId()
  const [showUpcoming, setShowUpcoming] = useState<boolean>(true)
  const [scheduleModalOpen, setScheduleModalOpen] = useState<boolean>(false)
  const {
    widthTier,
    heightTier,
    isRowAlignBrowse,
    isAnchoredScrollCard,
    soloScrollMaxHeightPx,
  } = useCardLayout()
  const isQuarterWidth = widthTier === 'micro' || widthTier === 'quarter'
  const isCompactWidth = isQuarterWidth || widthTier === 'compact'
  const isMinimalHeight = isGridMode && !isRowAlignBrowse && heightTier === 's'
  const isSoloScrollMode =
    isRowAlignBrowse && !isAnchoredScrollCard && soloScrollMaxHeightPx !== null
  const useFillScrollLayout =
    !isMinimalHeight &&
    (isAnchoredScrollCard || (isGridMode && !isRowAlignBrowse))
  const isSpaciousHeight =
    !isGridMode || isRowAlignBrowse || heightTier === 'l' || heightTier === 'xl'

  const upcomingLimit = useLayoutStore((s) => s.arbitrationUpcomingCount)
  const setArbitrationUpcomingCount = useLayoutStore(
    (s) => s.setArbitrationUpcomingCount,
  )
  const filterTargets = useLayoutStore((s) => s.arbitrationFilterTargets)
  const addArbitrationFilterTarget = useLayoutStore(
    (s) => s.addArbitrationFilterTarget,
  )
  const toggleArbitrationFilterTarget = useLayoutStore(
    (s) => s.toggleArbitrationFilterTarget,
  )
  const removeArbitrationFilterTarget = useLayoutStore(
    (s) => s.removeArbitrationFilterTarget,
  )
  const clearArbitrationFilterTargets = useLayoutStore(
    (s) => s.clearArbitrationFilterTargets,
  )
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const current = data.current
  const activeTargets = useMemo(
    () => getActiveArbitrationTargets(filterTargets),
    [filterTargets],
  )
  const hasActiveTargets = activeTargets.length > 0

  const allAvailableEntries = useMemo<ArbitrationEntry[]>(() => {
    const list: ArbitrationEntry[] = []
    if (current) list.push(current)
    list.push(...data.upcoming)
    return list
  }, [current, data.upcoming])

  const filterOptions = useMemo(
    () => extractArbitrationFilterOptions(allAvailableEntries),
    [allAvailableEntries],
  )

  const isCurrentMatched = useMemo(
    () =>
      Boolean(current) &&
      hasActiveTargets &&
      matchesAnyArbitrationTarget(current!, activeTargets),
    [activeTargets, current, hasActiveTargets],
  )

  // M12.5 仲裁整点换图「单拍呼吸环」：仅在当前整点节点切换瞬间触发一次（首次加载不触发）
  const currentArbKey = current
    ? `${current.hourStartMs}:${current.nodeName}`
    : null
  const prevArbKeyRef = useRef<string | null>(null)
  const [arbShiftRev, setArbShiftRev] = useState<number>(0)
  const [isArbShifted, setIsArbShifted] = useState<boolean>(false)

  useEffect(() => {
    if (!currentArbKey) return
    let timerId: number | null = null
    if (prevArbKeyRef.current !== null && prevArbKeyRef.current !== currentArbKey) {
      setArbShiftRev((r) => r + 1)
      setIsArbShifted(true)
      timerId = window.setTimeout(() => {
        setIsArbShifted(false)
      }, 620)
    }
    prevArbKeyRef.current = currentArbKey
    return () => {
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [currentArbKey])

  const effectiveMax = MAX_ARBITRATION_UPCOMING_COUNT

  const [customCountDraft, setCustomCountDraft] = useState<string>(() =>
    String(upcomingLimit),
  )

  useEffect(() => {
    setCustomCountDraft(String(upcomingLimit))
  }, [upcomingLimit])

  const commitCustomCount = (rawValue: string) => {
    const trimmed = rawValue.trim()
    if (trimmed === '') {
      setCustomCountDraft(String(upcomingLimit))
      return
    }
    const parsed = Number.parseInt(trimmed, 10)
    if (!Number.isFinite(parsed)) {
      setCustomCountDraft(String(upcomingLimit))
      return
    }
    const clamped = Math.min(effectiveMax, Math.max(0, parsed))
    setArbitrationUpcomingCount(clamped)
    setCustomCountDraft(String(clamped))
  }

  const visibleUpcoming = useMemo(() => {
    if (upcomingLimit === 0) return []
    if (!hasActiveTargets) {
      return data.upcoming.slice(0, upcomingLimit)
    }
    const matched: ArbitrationEntry[] = []
    for (const entry of data.upcoming) {
      if (matchesAnyArbitrationTarget(entry, activeTargets)) {
        matched.push(entry)
        if (matched.length >= upcomingLimit) break
      }
    }
    return matched
  }, [activeTargets, data.upcoming, hasActiveTargets, upcomingLimit])

  const hasUpcomingPanel =
    Boolean(current) &&
    upcomingLimit > 0 &&
    (visibleUpcoming.length > 0 || hasActiveTargets)
  const enableUpcomingScroll =
    hasUpcomingPanel &&
    showUpcoming &&
    (useFillScrollLayout || isSoloScrollMode || !isGridMode)
  const upcomingScrollFadeRef = useScrollEdgeFade<HTMLDivElement>(
    enableUpcomingScroll,
  )

  const upcomingMaxHeightPx = isSoloScrollMode
    ? Math.max(180, soloScrollMaxHeightPx - (isCompactWidth ? 236 : 220))
    : !isGridMode
      ? 360
      : undefined

  const hourProgressPercent = useMemo(() => {
    if (!current) return 0
    const duration = current.expiryMs - current.hourStartMs
    if (duration <= 0) return 0
    const pct = ((nowMs - current.hourStartMs) / duration) * 100
    return Math.min(100, Math.max(0, pct))
  }, [current, nowMs])

  return (
    <>
      <CardShell
        title="仲裁"
        iconId="module-arbitration"
        bodyClassName={
          useFillScrollLayout && Boolean(current)
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
            : isRowAlignBrowse && !isAnchoredScrollCard
              ? 'flex flex-1 flex-col'
              : undefined
        }
        headerRight={
          current ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(true)}
                title={
                  hasActiveTargets
                    ? `查看未来排期（已启用 ${activeTargets.length} 项目标高亮）`
                    : '查看未来 7 天仲裁排期'
                }
                aria-label="查看未来仲裁排期"
                className={`wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border font-semibold transition-colors ${
                  isQuarterWidth ? 'px-2' : 'px-2.5'
                } ${
                  hasActiveTargets
                    ? 'border-[var(--highlight-border)] bg-[var(--highlight-soft)] text-[var(--highlight-text)] hover:border-[var(--highlight)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>排期</span>
              </button>

              <span
                title={`当前整点时段 ${formatBeijingHourMinute(current.hourStartMs)} - ${formatBeijingHourMinute(current.expiryMs)}`}
                className={`wf-header-timer ${
                  isCompactWidth ? '!gap-1 !px-2 !text-[12px]' : ''
                }`}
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
                  {formatCountdown(current.expiryMs, nowMs, { padHours: false })}
                </span>
              </span>
            </div>
          ) : undefined
        }
        editConfig={{
          label: '仲裁预告与筛选设置',
          popoverTitle: '仲裁设置',
          renderPopover: ({ close }) => (
            <div className="space-y-3.5">
              <div className="space-y-2">
                <span className="wf-body block font-semibold text-[var(--text-primary)]">
                  后续预告显示条数
                </span>
                <div
                  role="group"
                  aria-label="后续预告显示条数快捷选项"
                  className="flex flex-wrap gap-1.5"
                >
                  {ARBITRATION_UPCOMING_COUNT_OPTIONS.map((count) => {
                    const active = upcomingLimit === count
                    return (
                      <SelectChip
                        key={count}
                        size="sm"
                        selected={active}
                        onClick={() => setArbitrationUpcomingCount(count)}
                        className="tabular-nums"
                      >
                        {count} 条
                      </SelectChip>
                    )
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-1.5">
                  <label
                    htmlFor={customCountInputId}
                    className="wf-meta shrink-0 font-semibold text-[var(--text-primary)]"
                  >
                    自定义
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={customCountInputId}
                      name="arbitrationUpcomingCount"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={effectiveMax}
                      step={1}
                      value={customCountDraft}
                      onChange={(e) => {
                        const nextRaw = e.target.value
                        setCustomCountDraft(nextRaw)
                        if (nextRaw.trim() === '') return
                        const parsed = Number.parseInt(nextRaw, 10)
                        if (!Number.isFinite(parsed)) return
                        const clamped = Math.min(effectiveMax, Math.max(0, parsed))
                        setArbitrationUpcomingCount(clamped)
                        if (clamped !== parsed) {
                          setCustomCountDraft(String(clamped))
                        }
                      }}
                      onBlur={(e) => commitCustomCount(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          commitCustomCount(e.currentTarget.value)
                          e.currentTarget.blur()
                        }
                      }}
                      aria-label="自定义后续预告显示条数"
                      className="wf-body h-7 w-16 rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-center font-semibold text-[var(--text-primary)] tabular-nums outline-none transition-colors focus:border-[var(--accent)]"
                    />
                    <span className="wf-meta shrink-0 text-[var(--text-secondary)] tabular-nums">
                      最多 {effectiveMax} 条
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-3">
                <ArbitrationTargetFilterSection
                  variant="compact"
                  targets={filterTargets}
                  options={filterOptions}
                  onAddTarget={addArbitrationFilterTarget}
                  onToggleTarget={toggleArbitrationFilterTarget}
                  onRemoveTarget={removeArbitrationFilterTarget}
                  onClearTargets={clearArbitrationFilterTargets}
                />
              </div>

              {current && (
                <button
                  type="button"
                  onClick={() => {
                    close()
                    setScheduleModalOpen(true)
                  }}
                  className="wf-body flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
                >
                  <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>查看未来排期</span>
                </button>
              )}

              <QuickAddAlertButton
                preset={{ category: 'arbitration' }}
                onBeforeOpen={close}
              />

              <HideModuleButton
                onHide={() => {
                  close()
                  setCardVisible('arbitration', false)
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
        {!current ? (
          <div
            className={`wf-body flex flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 px-3 text-center text-[var(--text-secondary)] ${
              isMinimalHeight ? 'py-2.5' : 'py-6'
            }`}
          >
            <span>仲裁排期已过期或暂缺</span>
            <button
              type="button"
              onClick={onRetry}
              className="wf-micro inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>重试</span>
            </button>
          </div>
        ) : isMinimalHeight ? (
          /* h=1 (S, 128px)：极简单行/双元素状态布局 */
          <div
            className={`relative flex h-full items-center justify-between gap-2.5 overflow-hidden rounded-[var(--radius-panel)] border px-3 py-2 ${
              isCurrentMatched
                ? 'border-[var(--highlight-border)] bg-[var(--highlight-soft)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
            }`}
          >
            <div className="relative z-10 flex min-w-0 items-center gap-2">
              <span className="wf-badge bg-[var(--accent-solid)] text-[var(--accent-on-solid)]">
                {current.missionType}
              </span>
              {!isCompactWidth && (
                <span className="wf-meta-tag shrink-0 rounded-[var(--radius-chip)] bg-[var(--bg-card)] px-1.5 py-0.5">
                  {current.faction}
                </span>
              )}
              <span className="wf-title-item flex min-w-0 items-center gap-1 text-[var(--text-primary)]">
                <PlanetIcon
                  name={current.planetName}
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]"
                />
                <span className="truncate">
                  {isCompactWidth
                    ? current.nodeName
                    : `${current.planetName} · ${current.nodeName}`}
                </span>
              </span>
            </div>
            <span
              className={`relative z-10 shrink-0 text-[var(--accent-text)] ${
                isCompactWidth ? 'wf-time-row' : 'wf-num-lg'
              }`}
            >
              {formatCountdown(current.expiryMs, nowMs, { padHours: false })}
            </span>
          </div>
        ) : (
          <div
            className={`flex flex-col ${
              useFillScrollLayout
                ? 'min-h-0 flex-1 gap-2.5'
                : isSpaciousHeight && !isCompactWidth && !hasUpcomingPanel
                  ? 'min-h-full justify-center gap-3'
                  : 'gap-2.5'
            }`}
          >
            {isCompactWidth ? (
              /* 1/4（w=3）与 1/3（w=4）窄卡：单列纵向堆叠，避免横向挤压，顶部固定不随预告滚走 */
              <div
                className={`relative shrink-0 overflow-hidden rounded-[var(--radius-panel)] border ${
                  isCurrentMatched
                    ? 'border-[var(--highlight-border)] bg-[var(--highlight-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
                } ${isQuarterWidth ? 'p-2.5' : 'p-3'}`}
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        data-cycle-shifted={isArbShifted ? 'true' : undefined}
                        className="wf-cycle-shift-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                      />
                      <span
                        key={isArbShifted ? `arb-badge-${arbShiftRev}` : 'arb-badge'}
                        className={`wf-badge bg-[var(--accent-solid)] text-[var(--accent-on-solid)] ${
                          isArbShifted ? 'wf-cycle-shift-text' : ''
                        }`}
                      >
                        {current.missionType}
                      </span>
                      <span className="wf-meta-tag truncate rounded-[var(--radius-chip)] bg-[var(--bg-card)] px-1.5 py-0.5">
                        {current.faction}
                      </span>
                      {isCurrentMatched && (
                        <span className="wf-micro inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--bg-card)] px-1.5 py-0.5 text-[var(--highlight-text)]">
                          <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>关注</span>
                        </span>
                      )}
                    </div>
                    <span className="wf-meta shrink-0 text-[var(--text-secondary)] tabular-nums">
                      {formatBeijingHourMinute(current.hourStartMs)}-
                      {formatBeijingHourMinute(current.expiryMs)}
                    </span>
                  </div>

                  <p
                    key={isArbShifted ? `arb-node-${arbShiftRev}` : 'arb-node'}
                    className={`wf-title-item mt-2 flex items-center gap-1.5 text-[var(--text-primary)] ${
                      isArbShifted ? 'wf-cycle-shift-text' : ''
                    }`}
                  >
                    <PlanetIcon
                      name={current.planetName}
                      className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
                    />
                    <span className="truncate">
                      {current.planetName} · {current.nodeName}
                    </span>
                  </p>

                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <span className="wf-meta text-[var(--text-secondary)]">
                      距整点轮换
                    </span>
                    <span className="wf-meta font-semibold text-[var(--text-secondary)] tabular-nums">
                      {Math.round(hourProgressPercent)}%
                    </span>
                  </div>

                  <div
                    className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.12]"
                    role="progressbar"
                    aria-label="当前仲裁小时轮换进度"
                    aria-valuenow={Math.round(hourProgressPercent)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-500"
                      style={{ width: `${hourProgressPercent.toFixed(1)}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* 半宽 / 宽态：横向展开布局，左侧突出任务类型/星球/节点与阵营暗纹，右侧展示倒计时与当前小时周期进度条 */
              <div
                className={`relative shrink-0 overflow-hidden rounded-[var(--radius-panel)] border ${
                  isCurrentMatched
                    ? 'border-[var(--highlight-border)] bg-[var(--highlight-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
                } ${isSpaciousHeight ? 'p-4' : 'p-3.5'}`}
              >
                <div className="relative z-10 grid grid-cols-[1.2fr_1fr] items-center gap-4">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        data-cycle-shifted={isArbShifted ? 'true' : undefined}
                        className="wf-cycle-shift-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                      />
                      <span
                        key={isArbShifted ? `arb-w-badge-${arbShiftRev}` : 'arb-w-badge'}
                        className={`wf-badge bg-[var(--accent-solid)] text-[var(--accent-on-solid)] ${
                          isArbShifted ? 'wf-cycle-shift-text' : ''
                        }`}
                      >
                        {current.missionType}
                      </span>
                      <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)]">
                        {current.faction}
                      </span>
                      {isCurrentMatched && (
                        <span className="wf-badge gap-1 bg-[var(--bg-card)] text-[var(--highlight-text)]">
                          <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>关注目标</span>
                        </span>
                      )}
                    </div>

                    <p
                      key={isArbShifted ? `arb-w-node-${arbShiftRev}` : 'arb-w-node'}
                      className={`wf-title-item flex items-center gap-1.5 text-[var(--text-primary)] ${
                        isArbShifted ? 'wf-cycle-shift-text' : ''
                      }`}
                    >
                      <PlanetIcon
                        name={current.planetName}
                        className="h-4.5 w-4.5 shrink-0 text-[var(--text-secondary)]"
                      />
                      <span className="truncate">
                        {current.planetName} · {current.nodeName}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-col justify-center border-l border-[var(--border-hairline)] pl-4">
                    <div className="wf-meta flex items-baseline justify-between gap-2 text-[var(--text-secondary)]">
                      <span>距整点轮换</span>
                      <span className="tabular-nums">
                        {Math.round(hourProgressPercent)}%
                      </span>
                    </div>

                    <p className="wf-num-lg mt-1 !text-[1.25rem] leading-none text-[var(--accent-text)]">
                      {formatCountdown(current.expiryMs, nowMs, {
                        padHours: false,
                      })}
                    </p>

                    <div
                      className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.12]"
                      role="progressbar"
                      aria-label="当前仲裁小时轮换进度"
                      aria-valuenow={Math.round(hourProgressPercent)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-500"
                        style={{ width: `${hourProgressPercent.toFixed(1)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 可折叠的后续预告（为 0 条时彻底隐藏；启用目标筛选时全部显示被筛选的未来场次） */}
            {hasUpcomingPanel && (
              <div
                className={`flex flex-col rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] ${
                  useFillScrollLayout && showUpcoming ? 'min-h-0 flex-1' : ''
                }`}
              >
                <button
                  type="button"
                  aria-expanded={showUpcoming}
                  onClick={() => setShowUpcoming((prev) => !prev)}
                  className="wf-body flex w-full shrink-0 cursor-pointer items-center justify-between rounded-[var(--radius-panel)] px-3 py-2 font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-panel-hover)]"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5 tabular-nums">
                    {hasActiveTargets && (
                      <Sparkles
                        className="h-3.5 w-3.5 shrink-0 text-[var(--highlight-text)]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">
                      {hasActiveTargets
                        ? `关注目标 · ${visibleUpcoming.length} 场`
                        : `后续 ${visibleUpcoming.length} 场预告`}
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[var(--text-secondary)]">
                    {showUpcoming ? '收起' : '展开'}
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        showUpcoming ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                <div
                  className={`wf-collapse ${
                    useFillScrollLayout && showUpcoming ? 'min-h-0 flex-1' : ''
                  }`}
                  data-open={showUpcoming ? 'true' : 'false'}
                  inert={!showUpcoming ? true : undefined}
                >
                  <div
                    className={`wf-collapse-inner ${
                      useFillScrollLayout && showUpcoming
                        ? 'flex h-full min-h-0 flex-col'
                        : ''
                    }`}
                  >
                    {hasActiveTargets && (
                      <div className="flex shrink-0 flex-wrap items-center gap-1 border-t border-[var(--border-hairline)] px-2.5 py-1.5">
                        {activeTargets.map((target) => {
                          const label = formatArbitrationTargetLabel(target)
                          return (
                            <span
                              key={target.id}
                              className="wf-micro inline-flex max-w-full items-center gap-0.5 rounded-full bg-[var(--highlight-soft)] pl-2 pr-1 py-0.5 text-[var(--highlight-text)]"
                            >
                              <span className="truncate">{label}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  removeArbitrationFilterTarget(target.id)
                                }
                                aria-label={`移除筛选目标 ${label}`}
                                className="inline-flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-75 transition-opacity hover:opacity-100"
                              >
                                <X className="h-2.5 w-2.5" aria-hidden="true" />
                              </button>
                            </span>
                          )
                        })}
                      </div>
                    )}

                    <div
                      ref={upcomingScrollFadeRef}
                      style={
                        upcomingMaxHeightPx !== undefined
                          ? { maxHeight: `${upcomingMaxHeightPx}px` }
                          : undefined
                      }
                      className={`wf-scroll-area wf-scroll-fade overflow-x-hidden overflow-y-auto border-t border-[var(--border-hairline)] ${
                        useFillScrollLayout && showUpcoming
                          ? 'min-h-0 flex-1'
                          : ''
                      } ${
                        visibleUpcoming.length === 0
                          ? 'p-3'
                          : isCompactWidth
                            ? isQuarterWidth
                              ? 'space-y-1.5 p-2'
                              : 'space-y-1.5 p-2.5'
                            : 'grid grid-cols-2 gap-2 p-2.5'
                      }`}
                    >
                      {visibleUpcoming.length === 0 ? (
                        <div className="wf-meta flex flex-col items-center justify-center gap-2 py-3 text-center text-[var(--text-secondary)]">
                          <span>未来 30 天内暂无关注目标</span>
                          <button
                            type="button"
                            onClick={clearArbitrationFilterTargets}
                            className="wf-micro inline-flex cursor-pointer items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
                          >
                            清空关注
                          </button>
                        </div>
                      ) : (
                        visibleUpcoming.map((entry) => (
                          <div
                            key={entry.hourStartMs}
                            className={`flex items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-1.5 ${
                              hasActiveTargets
                                ? 'border-[var(--highlight-border)] bg-[var(--bg-card)]'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-card)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="wf-body font-semibold text-[var(--text-primary)]">
                                  {entry.missionType}
                                </span>
                                <span className="wf-meta-tag truncate">
                                  · {entry.faction}
                                </span>
                              </div>
                              <p className="wf-meta mt-0.5 flex items-center gap-1 truncate text-[var(--text-secondary)]">
                                <PlanetIcon name={entry.planetName} />
                                <span className="truncate">
                                  {entry.planetName} · {entry.nodeName}
                                </span>
                              </p>
                            </div>
                            <span
                              className={`wf-badge shrink-0 tabular-nums ${
                                hasActiveTargets
                                  ? 'bg-[var(--highlight-soft)] text-[var(--highlight-text)]'
                                  : 'bg-[var(--bg-panel)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {formatArbitrationUpcomingTime(
                                entry.hourStartMs,
                                nowMs,
                              )}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </CardShell>

      <ArbitrationScheduleModal
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        data={data}
        nowMs={nowMs}
      />
    </>
  )
}
