import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpDown, CalendarDays, Search, Star, X } from 'lucide-react'
import {
  getAllCircuitKeys,
  getCircuitItemDisplayName,
  getIncarnonVariantHint,
  isHardToFarmWarframe,
  resolveCanonicalCircuitKey,
  type AnchoredCircuitRotation,
  type CircuitTrack,
} from '../../data/circuitRotations'
import type { CircuitTrackerState } from '../../hooks/useCircuitTracker'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import { useAlertStore } from '../../store/useAlertStore'
import { formatBeijingShortDateTime } from '../../utils/time'
import {
  ElasticCheckboxIndicator,
  triggerElasticRowNudge,
} from '../cards/CardEditControls'
import { CircuitIcon } from '../icons/EndgameIcons'
import { GameIcon } from '../icons/GameIcon'
import {
  IncarnonMaterialsTooltip,
  useIncarnonMaterialsTooltip,
} from './IncarnonMaterialsTooltip'
import { ModalShell } from './ModalShell'

export interface CircuitCalendarModalProps {
  open: boolean
  onClose: () => void
  initialTrack?: CircuitTrack
  normalRotation: AnchoredCircuitRotation
  steelRotation: AnchoredCircuitRotation
  tracker: CircuitTrackerState
}

/**
 * 无尽回廊全周期轮换日历与永久「已毕业」图鉴原生居中 <dialog>：
 * - 遵循 Modern Web Guidance：showModal() + closedby="any" 声明式轻点遮罩关闭 + Safari 兜底；
 * - 原生 Esc 关闭、焦点环与 overscroll-behavior 滚动隔离；
 * - 点击任意战甲或灵化武器芯片可直接批量切换永久「已毕业」图鉴状态。
 */
export function CircuitCalendarModal({
  open,
  onClose,
  initialTrack = 'steel',
  normalRotation,
  steelRotation,
  tracker,
}: CircuitCalendarModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const chipRefs = useRef<Map<string, HTMLElement>>(new Map())
  const scrollFadeRef = useScrollEdgeFade<HTMLDivElement>(open)

  const [activeTrack, setActiveTrack] = useState<CircuitTrack>(initialTrack)
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [onlyWatched, setOnlyWatched] = useState<boolean>(false)
  const [sortOrder, setSortOrder] = useState<'relative' | 'alpha'>('relative')
  const materialsTooltip = useIncarnonMaterialsTooltip(
    !open || activeTrack !== 'steel',
  )

  const watchedWarframes = useAlertStore(
    (s) => s.circuitAlert.watchedWarframes,
  )
  const watchedIncarnons = useAlertStore(
    (s) => s.circuitAlert.watchedIncarnons,
  )
  const toggleCircuitWatch = useAlertStore((s) => s.toggleCircuitWatch)

  const watchedSetInTrack = useMemo(() => {
    const rawList =
      activeTrack === 'steel' ? watchedIncarnons : watchedWarframes
    return new Set(
      rawList
        .map((k) => resolveCanonicalCircuitKey(activeTrack, k))
        .filter(Boolean),
    )
  }, [activeTrack, watchedIncarnons, watchedWarframes])

  const watchedCountInTrack = watchedSetInTrack.size

  useEffect(() => {
    if (open) {
      setActiveTrack(initialTrack)
      setSearchQuery('')
      setOnlyWatched(false)
    }
  }, [open, initialTrack])

  useEffect(() => {
    if (watchedCountInTrack === 0 && onlyWatched) {
      setOnlyWatched(false)
    }
  }, [watchedCountInTrack, onlyWatched])

  const activeRotation =
    activeTrack === 'steel' ? steelRotation : normalRotation
  const totalItemsInTrack = useMemo(
    () => getAllCircuitKeys(activeTrack).length,
    [activeTrack],
  )
  const masteredCount = tracker.getMasteredCount(activeTrack)

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredSchedule = useMemo(() => {
    const result: Array<{
      week: (typeof activeRotation.schedule)[number]
      matchedItemKeys: Set<string>
    }> = []

    for (const week of activeRotation.schedule) {
      if (onlyWatched) {
        const hasWatchedInWeek = week.items.some((itemKey) =>
          watchedSetInTrack.has(
            resolveCanonicalCircuitKey(activeTrack, itemKey),
          ),
        )
        if (!hasWatchedInWeek) continue
      }

      if (!normalizedQuery) {
        result.push({ week, matchedItemKeys: new Set<string>() })
        continue
      }

      const matched = new Set<string>()
      const groupHit =
        `${week.group}组`.toLowerCase().includes(normalizedQuery) ||
        `${week.group} 组`.toLowerCase().includes(normalizedQuery)

      for (const itemKey of week.items) {
        const displayName = getCircuitItemDisplayName(activeTrack, itemKey)
        const variantHint =
          activeTrack === 'steel' ? (getIncarnonVariantHint(itemKey) ?? '') : ''
        if (
          groupHit ||
          itemKey.toLowerCase().includes(normalizedQuery) ||
          displayName.toLowerCase().includes(normalizedQuery) ||
          variantHint.toLowerCase().includes(normalizedQuery)
        ) {
          matched.add(itemKey)
        }
      }

      if (matched.size > 0) {
        result.push({ week, matchedItemKeys: matched })
      }
    }

    if (sortOrder === 'relative' && activeRotation.matched) {
      result.sort((a, b) => {
        const wa = a.week.isCurrent ? 0 : (a.week.weeksAway ?? 999)
        const wb = b.week.isCurrent ? 0 : (b.week.weeksAway ?? 999)
        return wa - wb
      })
    }

    return result
  }, [
    activeRotation.matched,
    activeRotation.schedule,
    activeTrack,
    normalizedQuery,
    onlyWatched,
    sortOrder,
    watchedSetInTrack,
  ])

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      dialogRef={dialogRef}
      title="无尽回廊轮换日历"
      titleClassName="truncate text-[19px] font-bold leading-snug tracking-[-0.015em] text-[var(--text-primary)]"
      icon={<CircuitIcon className="h-4.5 w-4.5" />}
      iconBoxClassName="h-9 w-9"
      closeLabel="关闭轮换日历"
      dialogClassName="!w-[min(1120px,calc(100vw-2rem))] !max-w-[min(1120px,calc(100vw-2rem))] !max-h-[min(88vh,840px)]"
      panelClassName="max-h-[min(88vh,840px)]"
      headerBadge={
        <>
          <span className="wf-badge !h-6 !px-2.5 !text-[13px] bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">
            已毕业 {masteredCount} / {totalItemsInTrack}
          </span>
          {watchedCountInTrack > 0 ? (
            <button
              type="button"
              aria-pressed={onlyWatched}
              onClick={() => setOnlyWatched((prev) => !prev)}
              title={
                onlyWatched ? '显示全部轮换周次' : '仅看包含已关注条目的周次'
              }
              className={`wf-badge !h-6 !px-2.5 !text-[13px] cursor-pointer gap-1 tabular-nums transition ${
                onlyWatched
                  ? 'bg-amber-500/18 text-amber-800 ring-1 ring-amber-500/40 dark:bg-amber-400/20 dark:text-amber-300 dark:ring-amber-400/40'
                  : 'bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-amber-500/12 hover:text-amber-800 dark:hover:text-amber-300'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 shrink-0 ${
                  onlyWatched
                    ? 'fill-current text-amber-500 dark:text-amber-400'
                    : 'fill-current text-amber-500/80 dark:text-amber-400/80'
                }`}
              />
              <span>已关注 {watchedCountInTrack}</span>
            </button>
          ) : (
            <span className="wf-badge !h-6 !px-2.5 !text-[13px] gap-1 bg-[var(--bg-panel)] text-[var(--text-muted)] tabular-nums">
              <Star className="h-3.5 w-3.5 shrink-0 opacity-60" />
              <span>已关注 0</span>
            </span>
          )}
          {activeRotation.matched && (
            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) =>
                  prev === 'relative' ? 'alpha' : 'relative',
                )
              }
              title={
                sortOrder === 'relative'
                  ? '当前按「本周 → 下周」顺排，点击切换为按字母序 A–I'
                  : '当前按字母序 A–I 排布，点击切换为「本周置顶」'
              }
              className="wf-badge !h-6 !px-2.5 !text-[12px] cursor-pointer gap-1 bg-[var(--bg-panel)] font-normal text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowUpDown className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {sortOrder === 'relative' ? '本周置顶' : '按字母序'}
              </span>
            </button>
          )}
        </>
      }
      subtitle={
        <p className="mt-0.5 truncate text-[13px] leading-snug text-[var(--text-secondary)]">
          每周一 08:00（UTC+8）轮换
        </p>
      }
      afterPanel={
        <IncarnonMaterialsTooltip
          active={materialsTooltip.active}
          portalContainerRef={dialogRef}
        />
      }
    >
      {/* 控制带：轨道分段切换 + 实时中英文搜索 */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-hairline)] px-5 py-3">
          <div
            role="tablist"
            aria-label="无尽回廊轮换轨道切换"
            className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-panel)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTrack === 'steel'}
              onClick={() => setActiveTrack('steel')}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold leading-none transition-colors ${
                activeTrack === 'steel'
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <GameIcon id="circuit-steel" size={14} />
              <span>钢铁灵化轮换</span>
              <span
                className={`text-[12px] font-semibold tabular-nums ${
                  activeTrack === 'steel'
                    ? 'text-[var(--accent-on-solid)]/85'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {steelRotation.totalWeeks}周
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTrack === 'normal'}
              onClick={() => setActiveTrack('normal')}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold leading-none transition-colors ${
                activeTrack === 'normal'
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <GameIcon id="circuit-normal" size={14} />
              <span>普通战甲轮换</span>
              <span
                className={`text-[12px] font-semibold tabular-nums ${
                  activeTrack === 'normal'
                    ? 'text-[var(--accent-on-solid)]/85'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {normalRotation.totalWeeks}周
              </span>
            </button>
          </div>

          <search className="relative min-w-[220px] flex-1 sm:max-w-[300px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              id="circuit-calendar-search"
              name="circuitCalendarSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTrack === 'steel'
                  ? '搜索武器名（如 托里德、Torid）...'
                  : '搜索战甲名（如 Khora、Ash）...'
              }
              aria-label="搜索轮换周次与条目"
              className="h-9 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] pl-9 pr-7 text-[13.5px] text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)]"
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

        {/* 未锚定容错提示 */}
        {!activeRotation.matched && (
          <div className="mx-5 mt-3 flex shrink-0 items-center gap-2 rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-2 text-[var(--text-secondary)]">
            <CalendarDays
              className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
              aria-hidden="true"
            />
            <span className="wf-meta">
              当前实盘周组暂未收录于本地轮换表，无法精确推算回归日期；以下列出全部已知周组，仍可自由勾选永久「已毕业」图鉴。
            </span>
          </div>
        )}

        {/* 轮换列表主体 */}
        <div
          ref={scrollFadeRef}
          className="wf-scroll-area wf-scroll-fade min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5 py-3.5"
        >
          {filteredSchedule.length === 0 ? (
            <div className="wf-body rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 py-10 text-center text-[var(--text-secondary)]">
              未找到匹配「{searchQuery.trim()}」的
              {activeTrack === 'steel' ? '灵化武器' : '战甲'}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredSchedule.map(({ week, matchedItemKeys }) => {
                const isWeekFullyMastered = tracker.isWeekFullyMastered(
                  activeTrack,
                  week.items,
                )
                const hasSearchMatch =
                  normalizedQuery.length > 0 && matchedItemKeys.size > 0

                const phaseLabel = week.isCurrent
                  ? '本周'
                  : week.isNext
                    ? '下周'
                    : week.weeksAway !== null
                      ? `${week.weeksAway} 周后`
                      : '待锚定'
                const returnDateText =
                  !week.isCurrent && week.returnDateMs !== null
                    ? formatBeijingShortDateTime(week.returnDateMs)
                    : null

                return (
                  <div
                    key={`${activeTrack}-${week.group}`}
                    className={`flex flex-col gap-2 rounded-[var(--radius-panel)] border px-3.5 py-2.5 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${
                      week.isCurrent
                        ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_6%,var(--bg-panel))]'
                        : hasSearchMatch
                          ? 'border-[var(--highlight-border)] bg-[color-mix(in_srgb,var(--highlight)_6%,var(--bg-panel))]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
                    }`}
                  >
                    {/* 左侧：上下双行排布（第一行：A组 下周；第二行：具体日期） */}
                    <div className="flex shrink-0 flex-col gap-1 sm:w-[128px]">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex shrink-0 items-center justify-center rounded-full px-2.5 py-0.5 text-[14px] font-bold leading-tight tabular-nums ${
                            week.isCurrent
                              ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)]'
                              : week.isNext
                                ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                : 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                          }`}
                        >
                          {week.group}组
                        </span>
                        <span
                          className={`text-[15px] font-bold leading-tight ${
                            week.isCurrent
                              ? 'text-[var(--accent-text)]'
                              : week.isNext
                                ? 'text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {phaseLabel}
                        </span>
                      </div>

                      {returnDateText && (
                        <span
                          className={`text-[13.5px] font-semibold leading-tight tabular-nums ${
                            week.isNext
                              ? 'text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {returnDateText}
                        </span>
                      )}

                      {isWeekFullyMastered && (
                        <span className="wf-meta text-[var(--text-muted)]">
                          本组全毕业 · 可跳过
                        </span>
                      )}
                    </div>

                    {/* 右侧：该周全部条目芯片（补足左右安全内距，防止弹性微推时削边） */}
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 px-0.5 py-0.5">
                      {week.items.map((itemKey) => {
                        const displayName = getCircuitItemDisplayName(
                          activeTrack,
                          itemKey,
                        )
                        const mastered = tracker.isMastered(
                          activeTrack,
                          itemKey,
                        )
                        const canonicalKey = resolveCanonicalCircuitKey(
                          activeTrack,
                          itemKey,
                        )
                        const watched = watchedSetInTrack.has(canonicalKey)
                        const isSearchHit = matchedItemKeys.has(itemKey)
                        const isHardFarm =
                          activeTrack === 'normal' &&
                          isHardToFarmWarframe(itemKey)
                        const variantHint =
                          activeTrack === 'steel'
                            ? getIncarnonVariantHint(itemKey)
                            : null

                        const tooltipText =
                          activeTrack === 'steel'
                            ? `${displayName}${variantHint ? ` · 底胚：${variantHint}` : ''}（点击${mastered ? '取消' : '标记'}永久已毕业）`
                            : `${displayName}${isHardFarm ? ' · 本体难刷' : ''}（点击${mastered ? '取消' : '标记'}永久已毕业）`

                        const chipKey = `${activeTrack}:${week.group}:${itemKey}`
                        const isSteelTrack = activeTrack === 'steel'

                        const handleToggleMastered = () => {
                          tracker.toggleMastered(activeTrack, itemKey)
                          triggerElasticRowNudge(
                            chipRefs.current.get(chipKey) ?? null,
                          )
                        }

                        return (
                          <div
                            key={itemKey}
                            ref={(el) => {
                              if (el) {
                                chipRefs.current.set(chipKey, el)
                              } else {
                                chipRefs.current.delete(chipKey)
                              }
                            }}
                            onMouseEnter={
                              isSteelTrack
                                ? (e) =>
                                    materialsTooltip.show(
                                      itemKey,
                                      displayName,
                                      e.currentTarget,
                                    )
                                : undefined
                            }
                            onMouseLeave={
                              isSteelTrack ? materialsTooltip.hide : undefined
                            }
                            onFocus={
                              isSteelTrack
                                ? (e) => {
                                    if (e.target.matches(':focus-visible')) {
                                      materialsTooltip.show(
                                        itemKey,
                                        displayName,
                                        e.currentTarget,
                                      )
                                    }
                                  }
                                : undefined
                            }
                            onBlur={
                              isSteelTrack ? materialsTooltip.hide : undefined
                            }
                            className={`wf-chip !min-h-[34px] !rounded-[var(--radius-item)] !py-1.5 !pl-2.5 !pr-1.5 select-none gap-1.5 transition-[background-color,border-color,color,transform] duration-120 ease-out ${
                              isSearchHit
                                ? 'bg-[var(--highlight-soft)] font-semibold text-[var(--highlight-text)] ring-1 ring-[var(--highlight-border)]'
                                : mastered
                                  ? 'bg-[var(--bg-card)]/65 hover:bg-[var(--bg-card)]'
                                  : 'bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
                            }`}
                          >
                            <label
                              title={isSteelTrack ? undefined : tooltipText}
                              onPointerDown={(e) => e.stopPropagation()}
                              onMouseDown={(e) => {
                                e.stopPropagation()
                                e.preventDefault()
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 active:scale-[0.98]"
                            >
                              <ElasticCheckboxIndicator
                                checked={mastered}
                                onChange={handleToggleMastered}
                                ariaLabel={
                                  mastered
                                    ? `取消 ${displayName} 永久已毕业`
                                    : `标记 ${displayName} 永久已毕业`
                                }
                              />

                              <span
                                className="wf-elastic-strike text-[14px] font-semibold leading-snug"
                                data-checked={mastered ? 'true' : 'false'}
                              >
                                {displayName}
                              </span>

                              {variantHint && (
                                <span
                                  className={`text-[12px] font-normal leading-none text-[var(--text-muted)] transition-opacity duration-120 ${
                                    mastered ? 'opacity-60' : 'opacity-100'
                                  }`}
                                >
                                  {variantHint}
                                </span>
                              )}

                              {isHardFarm && (
                                <span
                                  className={`rounded-[var(--radius-chip)] px-1.5 py-0.5 text-[12px] font-semibold leading-none transition-opacity duration-120 ${
                                    mastered
                                      ? 'bg-[var(--bg-panel)] text-[var(--text-muted)] opacity-60'
                                      : 'bg-[var(--highlight-soft)] text-[var(--highlight-text)]'
                                  }`}
                                >
                                  难刷
                                </span>
                              )}
                            </label>

                            <button
                              type="button"
                              aria-pressed={watched}
                              aria-label={
                                watched
                                  ? `取消关注 ${displayName}`
                                  : `关注 ${displayName} 到货提醒`
                              }
                              title={watched ? '已关注（点击取消）' : '星标关注'}
                              onPointerDown={(e) => {
                                e.stopPropagation()
                              }}
                              onMouseDown={(e) => {
                                e.stopPropagation()
                                e.preventDefault()
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                toggleCircuitWatch(activeTrack, itemKey)
                              }}
                              className={`inline-flex h-5.5 w-5.5 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${
                                watched
                                  ? 'text-amber-500 hover:bg-amber-500/12 dark:text-amber-400'
                                  : 'text-[var(--text-muted)]/50 hover:bg-[var(--bg-panel)] hover:text-amber-500 dark:hover:text-amber-400'
                              }`}
                            >
                              <Star
                                size={14}
                                className={watched ? 'fill-current' : ''}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </ModalShell>
  )
}
