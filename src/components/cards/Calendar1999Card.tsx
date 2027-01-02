/**
 * 1999 日历主卡（长期信息行 5，w = 12 通栏）
 * - 顶栏：当前季节徽标 + 下周季节轻预告 + 任务完成进度 + 本季倒计时 + 「区域赏金 ↗」跨页跳转 + 「在此显示 1999 赏金」开关；
 * - 主体：4 列响应式 Bento 网格统一呈现 生日 / 任务（跨季自动重置打卡）/ 奖励（二选一）/ 覆写（三选一）；
 * - 下方内嵌区：开启开关时直接复用 EmbeddedHexBountiesPanel 展示霍瓦尼亚 1999 实时赏金（零重复请求），
 *   并接入 syncCalendar1999Height 动态高度同步，确保展开/收起平滑顺推下方氏族每周倡议，绝不裁切重叠。
 */

import { useEffect, useMemo, useRef } from 'react'
import {
  ArrowUpRight,
  Cake,
  Calendar,
  Clock,
  Gift,
  Monitor,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import type {
  Calendar1999Data,
  Calendar1999DayEntry,
} from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import { useTodoStore } from '../../store/useTodoStore'
import { formatCountdown, getNextBeijingMonday8amMs } from '../../utils/time'
import { FlipSwitch } from '../ui/FlipSwitch'
import {
  ElasticCheckboxIndicator,
  HideModuleButton,
  triggerElasticRowNudge,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'
import { EmbeddedHexBountiesPanel } from './HexBountiesPanel'

export interface Calendar1999CardProps {
  data: Calendar1999Data
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

export function Calendar1999Card({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: Calendar1999CardProps) {
  const { gridW, widthTier } = useCardLayout()
  const isQuarterWidth = isGridMode && widthTier === 'quarter'
  const isWide = !isGridMode || gridW >= 8
  const isMedium = isGridMode && gridW >= 5 && gridW < 8

  const calendarConfig = useLayoutStore((s) => s.calendar1999Config)
  const setShowEmbeddedBounties = useLayoutStore(
    (s) => s.setCalendar1999ShowEmbeddedBounties,
  )
  const syncCalendar1999Height = useLayoutStore((s) => s.syncCalendar1999Height)
  const focusCard = useLayoutStore((s) => s.focusCard)
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)
  const globalEditMode = useLayoutStore((s) => s.isEditMode)

  const storedCycleKey = useTodoStore((s) => s.calendar1999CycleKey)
  const storedCheckedIds = useTodoStore((s) => s.calendar1999CheckedIds)
  const toggleCalendar1999Checked = useTodoStore(
    (s) => s.toggleCalendar1999Checked,
  )
  const resetCalendar1999Checks = useTodoStore(
    (s) => s.resetCalendar1999Checks,
  )

  const rowRefs = useRef<Map<string, HTMLElement>>(new Map())
  const showEmbeddedBounties = calendarConfig.showEmbeddedBounties
  const effectiveEditMode = isEditMode || globalEditMode

  // 接入与 voidTrader / circuit / archimedea 相同的动态高度同步机制（仅在非编辑态开关变更时同步）
  const prevEmbeddedRef = useRef<{ value: boolean; initialized: boolean }>({
    value: showEmbeddedBounties,
    initialized: false,
  })
  useEffect(() => {
    if (effectiveEditMode) return
    const prev = prevEmbeddedRef.current
    if (!prev.initialized) {
      prevEmbeddedRef.current = {
        value: showEmbeddedBounties,
        initialized: true,
      }
      if (showEmbeddedBounties) {
        syncCalendar1999Height(true)
      }
      return
    }
    if (prev.value !== showEmbeddedBounties) {
      prevEmbeddedRef.current = {
        value: showEmbeddedBounties,
        initialized: true,
      }
      syncCalendar1999Height(showEmbeddedBounties)
    }
  }, [showEmbeddedBounties, effectiveEditMode, syncCalendar1999Height])

  const checkedSet = useMemo(() => {
    if (!data.cycleKey || storedCycleKey !== data.cycleKey) {
      return new Set<string>()
    }
    return new Set(storedCheckedIds)
  }, [data.cycleKey, storedCycleKey, storedCheckedIds])

  const challengeDays = useMemo(
    () => data.days.filter((d) => d.kind === 'challenge' && d.challenge),
    [data.days],
  )
  const completedChallengeCount = useMemo(
    () =>
      challengeDays.reduce(
        (acc, d) =>
          d.challenge && checkedSet.has(d.challenge.id) ? acc + 1 : acc,
        0,
      ),
    [challengeDays, checkedSet],
  )

  const resetTargetMs = data.expiryMs ?? getNextBeijingMonday8amMs(nowMs)
  const countdownText = formatCountdown(resetTargetMs, nowMs, {
    padHours: true,
  })

  const handleToggleChallenge = (challengeId: string) => {
    if (!data.cycleKey) return
    toggleCalendar1999Checked(challengeId, data.cycleKey)
    triggerElasticRowNudge(rowRefs.current.get(challengeId) ?? null)
  }

  const colCount = isWide ? 4 : isMedium ? 2 : 1

  const dayColumns = useMemo(() => {
    if (colCount <= 1 || data.days.length === 0) return [data.days]
    const cols: Calendar1999DayEntry[][] = []
    const total = data.days.length
    const baseSize = Math.floor(total / colCount)
    const remainder = total % colCount
    let cursor = 0
    for (let c = 0; c < colCount; c += 1) {
      const size = baseSize + (c < remainder ? 1 : 0)
      cols.push(data.days.slice(cursor, cursor + size))
      cursor += size
    }
    return cols
  }, [data.days, colCount])

  const gridColsClass = isWide
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
    : isMedium
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1'

  const renderDayCard = (entry: Calendar1999DayEntry) => {
    if (entry.kind === 'birthday' && entry.birthday) {
      const b = entry.birthday
      return (
        <div
          key={`day-${entry.day}-birthday-${b.englishName}`}
          className="flex flex-col gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              data-sem-tone="amber"
              className="wf-badge wf-sem-badge inline-flex items-center gap-1"
            >
              <Cake className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>生日</span>
            </span>
            <span className="wf-meta-tag shrink-0 tabular-nums">
              {entry.dateLabel}
            </span>
          </div>

          <div className="flex flex-1 flex-col justify-center gap-1 rounded-[var(--radius-chip)] bg-[var(--bg-item)] px-2.5 py-2">
            <div className="flex flex-wrap items-baseline justify-between gap-1.5">
              <div className="flex min-w-0 items-baseline gap-1.5">
                <span className="wf-title-item truncate text-[var(--text-primary)]">
                  {b.name}
                </span>
                <span className="wf-meta shrink-0 text-[var(--text-secondary)]">
                  {b.englishName}
                </span>
              </div>
              <span className="wf-micro shrink-0 rounded-[var(--radius-chip)] bg-[var(--bg-panel)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                {b.warframe}
              </span>
            </div>
            <p className="wf-meta text-[var(--text-secondary)]">
              {b.group} · 可在石榴 2 代电脑发送生日祝福
            </p>
          </div>
        </div>
      )
    }

    if (entry.kind === 'challenge' && entry.challenge) {
      const ch = entry.challenge
      const isChecked = checkedSet.has(ch.id)

      return (
        <label
          key={`day-${entry.day}-${ch.id}`}
          ref={(el) => {
            if (el) rowRefs.current.set(ch.id, el)
            else rowRefs.current.delete(ch.id)
          }}
          className={`flex cursor-pointer select-none flex-col gap-2 rounded-[var(--radius-item)] border p-2.5 transition-colors ${
            isChecked
              ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_6%,var(--bg-panel))]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-hover)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => handleToggleChallenge(ch.id)}
                className="sr-only"
              />
              <ElasticCheckboxIndicator checked={isChecked} />
              <span
                className={`wf-badge font-semibold ${
                  isChecked
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                }`}
              >
                任务
              </span>
            </div>
            <span className="wf-meta-tag shrink-0 tabular-nums">
              {entry.dateLabel}
            </span>
          </div>

          <div className="flex flex-1 flex-col justify-center rounded-[var(--radius-chip)] bg-[var(--bg-item)] px-2.5 py-2">
            <div
              className={`wf-body font-semibold leading-snug ${
                isChecked
                  ? 'text-[var(--text-muted)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              <span className="wf-elastic-strike" data-checked={isChecked}>
                {ch.title}
              </span>
            </div>
            {ch.description && ch.description !== ch.title && (
              <p
                title={ch.description}
                className={`wf-meta mt-1 line-clamp-2 leading-relaxed ${
                  isChecked
                    ? 'text-[var(--text-muted)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {ch.description}
              </p>
            )}
          </div>
        </label>
      )
    }

    if (entry.kind === 'reward' && entry.rewards && entry.rewards.length > 0) {
      return (
        <div
          key={`day-${entry.day}-reward`}
          className="flex flex-col gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="wf-badge inline-flex items-center gap-1 bg-[var(--highlight-soft)] text-[var(--highlight-text)]">
              <Gift className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>奖励 · 二选一</span>
            </span>
            <span className="wf-meta-tag shrink-0 tabular-nums">
              {entry.dateLabel}
            </span>
          </div>

          <div className="flex flex-1 flex-col justify-center gap-1.5">
            {entry.rewards.map((opt, idx) => (
              <div
                key={`${opt.itemType}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-chip)] bg-[var(--bg-item)] px-2.5 py-1.5"
              >
                <span
                  title={opt.name}
                  className={`wf-body truncate font-semibold ${
                    opt.isHighValue
                      ? 'text-[var(--highlight-text)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {opt.name}
                </span>
                {opt.count > 1 && (
                  <span className="wf-micro shrink-0 text-[var(--text-secondary)] tabular-nums">
                    ×{opt.count.toLocaleString('en-US')}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )
    }

    if (
      entry.kind === 'upgrade' &&
      entry.upgrades &&
      entry.upgrades.length > 0
    ) {
      return (
        <div
          key={`day-${entry.day}-upgrade`}
          className="flex flex-col gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="wf-badge inline-flex items-center gap-1 bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>覆写 · 三选一</span>
            </span>
            <span className="wf-meta-tag shrink-0 tabular-nums">
              {entry.dateLabel}
            </span>
          </div>

          <div className="flex flex-1 flex-col justify-between gap-1">
            {entry.upgrades.map((up, idx) => (
              <div
                key={`${up.upgradePath}-${idx}`}
                title={
                  up.description ? `${up.name}：${up.description}` : up.name
                }
                className="rounded-[var(--radius-chip)] bg-[var(--bg-item)] px-2.5 py-1.5"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="wf-meta truncate font-semibold text-[var(--text-primary)]">
                    {up.name}
                  </span>
                  {up.owner && (
                    <span className="wf-micro shrink-0 font-normal text-[var(--text-muted)]">
                      {up.owner}
                    </span>
                  )}
                </div>
                {up.description && (
                  <div className="wf-micro mt-0.5 truncate font-normal text-[var(--text-secondary)]">
                    {up.description}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )
    }

    return null
  }

  return (
    <CardShell
      title="1999 日历"
      iconId="module-calendar-1999"
      titleExtra={
        !data.isUnsupportedSource && data.seasonCode ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)]">
              1999 · {data.seasonLabel}
            </span>
            {data.nextSeasonLabel && !isQuarterWidth && (
              <span className="wf-badge hidden bg-[var(--bg-panel)] font-normal text-[var(--text-secondary)] sm:inline-flex">
                下周：{data.nextSeasonLabel}
              </span>
            )}
            {challengeDays.length > 0 && !isQuarterWidth && (
              <span className="wf-badge hidden bg-[var(--bg-panel)] font-normal text-[var(--text-secondary)] tabular-nums md:inline-flex">
                任务 {completedChallengeCount}/{challengeDays.length}
              </span>
            )}
          </div>
        ) : undefined
      }
      headerRight={
        <div className="flex items-center gap-1.5">
          {!isQuarterWidth && (
            <label
              data-no-drag="true"
              title="在 1999 日历卡片下方内嵌展示霍瓦尼亚 1999 实时赏金"
              className="wf-meta hidden h-7 cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] md:inline-flex"
            >
              <span className="whitespace-nowrap">在此显示 1999 赏金</span>
              <FlipSwitch
                size="sm"
                checked={showEmbeddedBounties}
                onChange={setShowEmbeddedBounties}
                ariaLabel="切换在 1999 日历下方显示 1999 赏金"
              />
            </label>
          )}

          <button
            type="button"
            data-no-drag="true"
            onClick={() => focusCard('areaBounties')}
            title="跳转到实时信息页的区域赏金卡片"
            className="wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]"
          >
            <span>区域赏金</span>
            <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
          </button>

          {!data.isUnsupportedSource && (
            <span
              title="本季重置倒计时（北京时间周一 08:00）"
              className="wf-header-timer"
            >
              {!isQuarterWidth && (
                <Clock
                  className="h-3.5 w-3.5 shrink-0 opacity-75"
                  aria-hidden="true"
                />
              )}
              <span>{countdownText}</span>
            </span>
          )}
        </div>
      }
      bodyFlexColumn
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
      editConfig={{
        label: '1999 日历卡片设置',
        popoverTitle: '1999 日历设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
              <span className="wf-body font-semibold text-[var(--text-primary)]">
                在此显示 1999 赏金
              </span>
              <FlipSwitch
                size="sm"
                checked={showEmbeddedBounties}
                onChange={setShowEmbeddedBounties}
                ariaLabel="切换在 1999 日历下方显示 1999 赏金"
              />
            </div>

            {challengeDays.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="wf-meta text-[var(--text-secondary)]">
                  本季任务打卡：{completedChallengeCount}/{challengeDays.length}
                </span>
                {completedChallengeCount > 0 && data.cycleKey && (
                  <button
                    type="button"
                    onClick={() => resetCalendar1999Checks(data.cycleKey)}
                    className="wf-meta inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>清空勾选</span>
                  </button>
                )}
              </div>
            )}

            <div className="border-t border-[var(--border-hairline)] pt-2">
              <HideModuleButton
                onHide={() => {
                  close()
                  setCardVisible('calendar1999', false)
                }}
              />
            </div>
          </div>
        ),
      }}
    >
      {data.isUnsupportedSource ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-center">
          <Monitor
            className="h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="wf-body text-[var(--text-secondary)]">
            当前纯网页环境暂不支持该实时源，使用桌面端可获取完整数据
          </p>
        </div>
      ) : data.days.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-center">
          <Calendar
            className="h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="wf-body text-[var(--text-secondary)]">
            当前暂无 1999 日历日程数据
          </p>
        </div>
      ) : (
        <div className={`grid items-start gap-2.5 ${gridColsClass}`}>
          {dayColumns.map((colEntries, colIdx) => (
            <div key={`col-${colIdx}`} className="flex min-w-0 flex-col gap-2">
              {colEntries.map(renderDayCard)}
            </div>
          ))}
        </div>
      )}

      {showEmbeddedBounties && (
        <div className="mt-3 border-t border-[var(--border-hairline)] pt-3">
          <EmbeddedHexBountiesPanel
            nowMs={nowMs}
            useTwoCols={isWide}
            disabled={effectiveEditMode}
          />
        </div>
      )}
    </CardShell>
  )
}
