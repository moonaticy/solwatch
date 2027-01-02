import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Sparkles } from 'lucide-react'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import type { ArbitrationData, ArbitrationEntry } from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import {
  extractArbitrationFilterOptions,
  getActiveArbitrationTargets,
  groupArbitrationEntriesByBeijingDay,
  matchesAnyArbitrationTarget,
} from '../../utils/arbitrationFilter'
import { formatBeijingHourMinute, MS_PER_HOUR } from '../../utils/time'
import { GameIcon } from '../icons/GameIcon'
import { PlanetIcon } from '../icons/PlanetIcon'
import { ArbitrationTargetFilterSection } from './ArbitrationTargetFilterSection'
import { ModalShell } from './ModalShell'
import { RubberSegment, type RubberSegmentItem } from './RubberSegment'

export interface ArbitrationScheduleModalProps {
  open: boolean
  onClose: () => void
  data: ArbitrationData
  nowMs: number
}

type ScheduleRangeKey = '7d' | '15d' | '30d'

const RANGE_HOURS: Record<ScheduleRangeKey, number> = {
  '7d': 168,
  '15d': 360,
  '30d': 720,
}

const RANGE_DAY_COUNT: Record<ScheduleRangeKey, number> = {
  '7d': 7,
  '15d': 15,
  '30d': 30,
}

const THIRTY_DAY_DISABLED_TIP = '仅在仅看关注模式才可切换'

/**
 * 仲裁多日排期总览原生居中 <dialog>：
 * - 支持 7 天 / 15 天 / 30 天切换（默认 7 天），按北京时间自然日分组并以长细单行小模块排列；
 * - 30 天仅在已启用筛选目标时可选，进入 30 天自动切入「只看命中目标」模式，切回 7/15 天自动恢复进入前的模式；
 * - 与主卡共享同一套多目标筛选配置，命中的场次在排期表中醒目高亮。
 */
export function ArbitrationScheduleModal({
  open,
  onClose,
  data,
  nowMs,
}: ArbitrationScheduleModalProps) {
  const scrollFadeRef = useScrollEdgeFade<HTMLDivElement>(open)
  const [rangeKey, setRangeKey] = useState<ScheduleRangeKey>('7d')
  const [onlyMatched, setOnlyMatched] = useState<boolean>(false)
  /** 记录进入 30 天前的「看全部 / 只看命中目标」模式，切回 7 天或 15 天时自动恢复 */
  const prevOnlyMatchedBefore30dRef = useRef<boolean | null>(null)
  const prevNon30dRangeRef = useRef<'7d' | '15d'>('7d')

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

  const activeTargets = useMemo(
    () => getActiveArbitrationTargets(filterTargets),
    [filterTargets],
  )
  const hasActiveTargets = activeTargets.length > 0
  const is30d = rangeKey === '30d'

  // 当所有筛选目标被清空或停用时，退出 30 天与「仅看命中目标」模式
  useEffect(() => {
    if (!hasActiveTargets) {
      if (rangeKey === '30d') {
        setRangeKey(prevNon30dRangeRef.current)
      }
      if (onlyMatched) {
        setOnlyMatched(false)
      }
      prevOnlyMatchedBefore30dRef.current = null
    }
  }, [hasActiveTargets, onlyMatched, rangeKey])

  const handleRangeChange = (nextRange: ScheduleRangeKey) => {
    if (nextRange === '30d') {
      if (!hasActiveTargets) return
      if (rangeKey !== '30d') {
        prevNon30dRangeRef.current = rangeKey
        prevOnlyMatchedBefore30dRef.current = onlyMatched
      }
      setRangeKey('30d')
      setOnlyMatched(true)
      return
    }

    prevNon30dRangeRef.current = nextRange
    if (rangeKey === '30d') {
      const restored = prevOnlyMatchedBefore30dRef.current ?? false
      prevOnlyMatchedBefore30dRef.current = null
      setOnlyMatched(hasActiveTargets ? restored : false)
    }
    setRangeKey(nextRange)
  }

  const rangeSegmentItems = useMemo<readonly RubberSegmentItem<ScheduleRangeKey>[]>(
    () => [
      { value: '7d', label: '未来 7 天' },
      { value: '15d', label: '未来 15 天' },
      {
        value: '30d',
        label: '未来 30 天',
        disabled: !hasActiveTargets,
        title: !hasActiveTargets ? THIRTY_DAY_DISABLED_TIP : undefined,
      },
    ],
    [hasActiveTargets],
  )

  const allAvailableEntries = useMemo<ArbitrationEntry[]>(() => {
    const list: ArbitrationEntry[] = []
    if (data.current) list.push(data.current)
    list.push(...data.upcoming)
    return list
  }, [data.current, data.upcoming])

  const filterOptions = useMemo(
    () => extractArbitrationFilterOptions(allAvailableEntries),
    [allAvailableEntries],
  )

  const windowEntries = useMemo<ArbitrationEntry[]>(() => {
    const maxHours = RANGE_HOURS[rangeKey]
    const baseHourMs =
      data.current?.hourStartMs ??
      Math.floor(nowMs / MS_PER_HOUR) * MS_PER_HOUR
    const cutoffMs = baseHourMs + maxHours * MS_PER_HOUR

    return allAvailableEntries.filter(
      (entry) => entry.hourStartMs >= baseHourMs && entry.hourStartMs < cutoffMs,
    )
  }, [allAvailableEntries, data.current?.hourStartMs, nowMs, rangeKey])

  const totalMatchedInWindow = useMemo(() => {
    if (!hasActiveTargets) return 0
    let count = 0
    for (const entry of windowEntries) {
      if (matchesAnyArbitrationTarget(entry, activeTargets)) {
        count += 1
      }
    }
    return count
  }, [activeTargets, hasActiveTargets, windowEntries])

  const effectiveOnlyMatched = hasActiveTargets && (is30d || onlyMatched)

  const displayEntries = useMemo(() => {
    if (!effectiveOnlyMatched) return windowEntries
    return windowEntries.filter((entry) =>
      matchesAnyArbitrationTarget(entry, activeTargets),
    )
  }, [activeTargets, effectiveOnlyMatched, windowEntries])

  const dayGroups = useMemo(
    () =>
      groupArbitrationEntriesByBeijingDay(displayEntries, nowMs, activeTargets),
    [activeTargets, displayEntries, nowMs],
  )

  const currentHourStartMs = data.current?.hourStartMs ?? null

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="仲裁日历"
      titleClassName="truncate text-[18px] font-bold leading-snug tracking-[-0.015em] text-[var(--text-primary)]"
      icon={<GameIcon id="module-arbitration" size={18} />}
      iconBoxClassName="h-8 w-8"
      closeLabel="关闭仲裁日历"
      dialogClassName="!w-[min(760px,calc(100vw-2rem))] !max-w-[min(760px,calc(100vw-2rem))] !max-h-[min(86vh,760px)]"
      panelClassName="max-h-[min(86vh,760px)]"
      headerBadge={
        hasActiveTargets ? (
          <button
            type="button"
            aria-pressed={effectiveOnlyMatched}
            aria-disabled={is30d ? 'true' : undefined}
            onClick={() => {
              if (is30d) return
              setOnlyMatched((prev) => !prev)
            }}
            title={
              is30d
                ? '未来 30 天仅支持仅看关注模式，切回 7/15 天可恢复'
                : effectiveOnlyMatched
                  ? '点击显示全部排期（关注项保持高亮）'
                  : '点击仅查看关注目标的场次'
            }
            className={`wf-badge !h-6 !px-2.5 !text-[13px] gap-1 tabular-nums transition-colors ${
              is30d ? 'cursor-default' : 'cursor-pointer'
            } ${
              effectiveOnlyMatched
                ? 'bg-[var(--highlight-soft)] text-[var(--highlight-text)] ring-1 ring-[var(--highlight-border)]'
                : 'bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--highlight-soft)] hover:text-[var(--highlight-text)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {effectiveOnlyMatched
                ? `仅看关注 ${totalMatchedInWindow} 场`
                : `关注目标 ${totalMatchedInWindow} 场`}
            </span>
          </button>
        ) : (
          <span className="wf-badge !h-6 !px-2.5 !text-[13px] bg-[var(--bg-panel)] text-[var(--text-secondary)] tabular-nums">
            共 {windowEntries.length} 场
          </span>
        )
      }
      subtitle={
        <p className="mt-0.5 truncate text-[13px] leading-snug text-[var(--text-secondary)]">
          每小时整点轮换（北京时间 UTC+8）
        </p>
      }
    >
      {/* 顶部控制带：7/15/30 天范围切换 + 四维组合目标筛选 */}
      <div className="shrink-0 space-y-2.5 border-b border-[var(--border-hairline)] px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <RubberSegment
            items={rangeSegmentItems}
            value={rangeKey}
            onChange={handleRangeChange}
            size="sm"
            aria-label="排期查看天数"
          />

          {hasActiveTargets && (
            <span className="wf-meta text-[var(--text-secondary)] tabular-nums">
              {effectiveOnlyMatched
                ? `仅看关注 · 共 ${totalMatchedInWindow} / ${windowEntries.length} 场`
                : `高亮显示关注目标 · 共关注 ${totalMatchedInWindow} / ${windowEntries.length} 场`}
            </span>
          )}
        </div>

        <ArbitrationTargetFilterSection
          variant="modal"
          targets={filterTargets}
          options={filterOptions}
          onAddTarget={addArbitrationFilterTarget}
          onToggleTarget={toggleArbitrationFilterTarget}
          onRemoveTarget={removeArbitrationFilterTarget}
          onClearTargets={clearArbitrationFilterTargets}
        />
      </div>

      {/* 按北京时间自然日分组的长细小模块列表 */}
      <div
        ref={scrollFadeRef}
        className="wf-scroll-area wf-scroll-fade min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3"
      >
        {windowEntries.length === 0 ? (
          <div className="wf-body flex flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 py-12 text-center text-[var(--text-secondary)]">
            <CalendarDays
              className="h-5 w-5 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <span>暂无可用仲裁排期数据</span>
          </div>
        ) : dayGroups.length === 0 ? (
          <div className="wf-body flex flex-col items-center justify-center gap-2.5 rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 py-12 text-center text-[var(--text-secondary)]">
            <span>
              未来 {RANGE_DAY_COUNT[rangeKey]} 天内暂无关注目标场次
            </span>
            <div className="flex items-center gap-2">
              {rangeKey !== '30d' && hasActiveTargets && (
                <button
                  type="button"
                  onClick={() => handleRangeChange('30d')}
                  className="wf-meta inline-flex h-7 cursor-pointer items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
                >
                  扩展至未来 30 天
                </button>
              )}
              {effectiveOnlyMatched && !is30d && (
                <button
                  type="button"
                  onClick={() => setOnlyMatched(false)}
                  className="wf-meta inline-flex h-7 cursor-pointer items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                >
                  显示全部场次
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {dayGroups.map((group) => (
              <section
                key={group.dayKey}
                aria-label={group.heading}
                className="space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="wf-title-sub text-[var(--text-primary)] tabular-nums">
                    {group.heading}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {hasActiveTargets && group.matchedCount > 0 && (
                      <span className="wf-badge bg-[var(--highlight-soft)] text-[var(--highlight-text)] tabular-nums">
                        关注 {group.matchedCount} 场
                      </span>
                    )}
                    <span className="wf-meta text-[var(--text-secondary)] tabular-nums">
                      {group.entries.length} 场
                    </span>
                  </div>
                </div>

                {/* 长细单行小模块排列 */}
                <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
                  {group.entries.map((entry) => {
                    const isCurrent =
                      currentHourStartMs !== null &&
                      entry.hourStartMs === currentHourStartMs
                    const isMatched =
                      hasActiveTargets &&
                      matchesAnyArbitrationTarget(entry, activeTargets)
                    const isDimmed =
                      hasActiveTargets && !isMatched && !isCurrent

                    return (
                      <div
                        key={entry.hourStartMs}
                        className={`flex min-h-[34px] items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-1 transition-colors ${
                          isMatched
                            ? 'border-[var(--highlight-border)] bg-[var(--highlight-soft)] ring-1 ring-[var(--highlight-border)]'
                            : isCurrent
                              ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_7%,var(--bg-panel))]'
                              : isDimmed
                                ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)]/70 opacity-70 hover:opacity-100'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`wf-time-row w-[42px] shrink-0 tabular-nums ${
                              isMatched
                                ? 'text-[var(--highlight-text)]'
                                : isCurrent
                                  ? 'text-[var(--accent-text)]'
                                  : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {formatBeijingHourMinute(entry.hourStartMs)}
                          </span>

                          <span
                            className={`wf-body shrink-0 font-semibold ${
                              isMatched
                                ? 'text-[var(--highlight-text)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {entry.missionType}
                          </span>

                          <span className="wf-meta flex min-w-0 items-center gap-1 truncate text-[var(--text-secondary)]">
                            <PlanetIcon name={entry.planetName} />
                            <span className="truncate">
                              {entry.planetName} · {entry.nodeName}
                            </span>
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {isCurrent && (
                            <span className="wf-micro rounded-full bg-[var(--accent-solid)] px-1.5 py-0.5 text-[var(--accent-on-solid)]">
                              进行中
                            </span>
                          )}
                          {isMatched && (
                            <span className="wf-micro inline-flex items-center gap-0.5 rounded-full bg-[var(--bg-card)] px-1.5 py-0.5 text-[var(--highlight-text)]">
                              <Sparkles
                                className="h-2.5 w-2.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>关注</span>
                            </span>
                          )}
                          <span className="wf-meta-tag shrink-0">
                            {entry.faction}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  )
}
