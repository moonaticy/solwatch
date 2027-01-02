/**
 * 氏族每周倡议主卡（长期信息行 6，w = 12 通栏）
 * - 顶栏：加成区域徽标 + 复用无尽回廊同款「下周 / 返回本周」切换交互 + 本周重置倒计时；
 * - 主体：横向 4 栏阶梯卡片（500 / 1,000 / 1,500 / 2,000），支持本周打卡（按 WeekCount 持久化，换周自动清零）；
 *   切至下周预览态自动隐藏打卡交互避免误触。
 */

import { useMemo, useRef, useState } from 'react'
import { Clock, Eye, Monitor, RotateCcw, Shield } from 'lucide-react'
import type {
  ClanInitiativeData,
  ClanInitiativeTierReward,
} from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import { useTodoStore } from '../../store/useTodoStore'
import { formatCountdown } from '../../utils/time'
import {
  ElasticCheckboxIndicator,
  HideModuleButton,
  triggerElasticRowNudge,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface ClanInitiativeCardProps {
  data: ClanInitiativeData
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

export function ClanInitiativeCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: ClanInitiativeCardProps) {
  const { gridW, widthTier } = useCardLayout()
  const isQuarterWidth = isGridMode && widthTier === 'quarter'
  const isFourColCapable = !isGridMode || gridW >= 8

  const setCardVisible = useLayoutStore((s) => s.setCardVisible)
  const storedWeekCount = useTodoStore((s) => s.clanInitiativeWeekCount)
  const storedCheckedThresholds = useTodoStore(
    (s) => s.clanInitiativeCheckedThresholds,
  )
  const toggleClanInitiativeChecked = useTodoStore(
    (s) => s.toggleClanInitiativeChecked,
  )
  const resetClanInitiativeChecks = useTodoStore(
    (s) => s.resetClanInitiativeChecks,
  )

  const [isPreviewNextWeek, setIsPreviewNextWeek] = useState<boolean>(false)
  const rowRefs = useRef<Map<number, HTMLElement>>(new Map())

  const hasNextWeek = data.nextWeek !== null
  const activePreviewNext = isPreviewNextWeek && hasNextWeek
  const displayedWeek = activePreviewNext ? data.nextWeek : data.currentWeek

  const checkedSet = useMemo(() => {
    const curWeek = data.currentWeek
    if (!curWeek || storedWeekCount !== curWeek.weekCount) {
      return new Set<number>()
    }
    return new Set(storedCheckedThresholds)
  }, [data.currentWeek, storedWeekCount, storedCheckedThresholds])

  const completedCount = useMemo(() => {
    if (!data.currentWeek) return 0
    return data.currentWeek.rewards.reduce(
      (acc, r) => (checkedSet.has(r.threshold) ? acc + 1 : acc),
      0,
    )
  }, [data.currentWeek, checkedSet])

  const countdownText = formatCountdown(data.weeklyResetMs, nowMs, {
    padHours: true,
  })

  const handleToggleTier = (threshold: number) => {
    if (activePreviewNext || !data.currentWeek) return
    toggleClanInitiativeChecked(threshold, data.currentWeek.weekCount)
    triggerElasticRowNudge(rowRefs.current.get(threshold) ?? null)
  }

  const renderTierCard = (tier: ClanInitiativeTierReward) => {
    const isChecked = !activePreviewNext && checkedSet.has(tier.threshold)
    const thresholdText = tier.threshold.toLocaleString('en-US')
    const countText =
      tier.count > 1 ? `×${tier.count.toLocaleString('en-US')}` : null

    if (activePreviewNext) {
      return (
        <div
          key={`next-${tier.threshold}-${tier.itemType}`}
          className="flex min-w-0 flex-col justify-between gap-1.5 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)] tabular-nums">
              {thresholdText} 积分
            </span>
            {countText && (
              <span className="wf-meta font-semibold text-[var(--text-secondary)] tabular-nums">
                {countText}
              </span>
            )}
          </div>
          <div
            title={tier.name}
            className={`wf-title-item truncate ${
              tier.isHighValue
                ? 'text-[var(--highlight-text)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {tier.name}
          </div>
        </div>
      )
    }

    return (
      <label
        key={`cur-${tier.threshold}-${tier.itemType}`}
        ref={(el) => {
          if (el) rowRefs.current.set(tier.threshold, el)
          else rowRefs.current.delete(tier.threshold)
        }}
        className={`flex min-w-0 cursor-pointer select-none flex-col justify-between gap-1.5 rounded-[var(--radius-item)] border px-3 py-2.5 transition-colors ${
          isChecked
            ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_6%,var(--bg-panel))]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-hover)]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => handleToggleTier(tier.threshold)}
              className="sr-only"
            />
            <ElasticCheckboxIndicator checked={isChecked} />
            <span
              className={`wf-badge tabular-nums ${
                isChecked
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
              }`}
            >
              {thresholdText} 积分
            </span>
          </div>
          {countText && (
            <span
              className={`wf-meta font-semibold tabular-nums ${
                isChecked
                  ? 'text-[var(--text-muted)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {countText}
            </span>
          )}
        </div>

        <div
          title={tier.name}
          className={`wf-title-item truncate ${
            isChecked
              ? 'text-[var(--text-muted)]'
              : tier.isHighValue
                ? 'text-[var(--highlight-text)]'
                : 'text-[var(--text-primary)]'
          }`}
        >
          <span className="wf-elastic-strike" data-checked={isChecked}>
            {tier.name}
          </span>
        </div>
      </label>
    )
  }

  return (
    <CardShell
      title="氏族每周倡议"
      iconId="module-clan-initiative"
      titleExtra={
        !data.isUnsupportedSource && displayedWeek ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)]">
              加成区域：{displayedWeek.bonusRegionName}
            </span>
            {activePreviewNext && (
              <span className="wf-badge bg-[var(--highlight-soft)] text-[var(--highlight-text)]">
                下周预告
              </span>
            )}
          </div>
        ) : undefined
      }
      headerRight={
        !data.isUnsupportedSource ? (
          <div className="flex items-center gap-1.5">
            {hasNextWeek && (
              <button
                type="button"
                data-no-drag="true"
                aria-pressed={activePreviewNext}
                onClick={() => setIsPreviewNextWeek((prev) => !prev)}
                title={
                  activePreviewNext
                    ? '返回查看本周氏族每周倡议'
                    : '原地预览下周加成区域与四档奖励'
                }
                className={`wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 font-semibold transition-colors ${
                  activePreviewNext
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)] hover:bg-[var(--accent-solid-hover)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]'
                }`}
              >
                {activePreviewNext ? (
                  <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Eye
                    className="h-3 w-3 shrink-0 text-[var(--accent)]"
                    aria-hidden="true"
                  />
                )}
                <span>{activePreviewNext ? '返回本周' : '下周'}</span>
              </button>
            )}

            <span
              title="每周北京时间周一 08:00 重置"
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
          </div>
        ) : undefined
      }
      bodyFlexColumn
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
      editConfig={{
        label: '氏族每周倡议卡片设置',
        popoverTitle: '氏族每周倡议设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            {data.currentWeek && (
              <div className="flex items-center justify-between gap-2">
                <span className="wf-meta text-[var(--text-secondary)]">
                  本周进度打卡：{completedCount}/
                  {data.currentWeek.rewards.length} 档
                </span>
                {completedCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      resetClanInitiativeChecks(data.currentWeek!.weekCount)
                    }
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
                  setCardVisible('clanInitiative', false)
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
      ) : !displayedWeek || displayedWeek.rewards.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-center">
          <Shield
            className="h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="wf-body text-[var(--text-secondary)]">
            当前暂无氏族每周倡议数据
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-2 ${
            isFourColCapable ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2'
          }`}
        >
          {displayedWeek.rewards.map(renderTierCard)}
        </div>
      )}
    </CardShell>
  )
}
