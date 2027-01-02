import { useEffect, useMemo, useRef, useState } from 'react'
import { Calculator, Clock, Gift, Monitor, Radio, RotateCcw } from 'lucide-react'
import type {
  NightwaveChallengeItem,
  NightwaveChallengeTier,
  NightwaveData,
} from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import {
  useTodoStore,
  type ArchivedNightwaveChallenge,
} from '../../store/useTodoStore'
import {
  formatBeijingShortDateTime,
  formatCountdown,
  getNextBeijingMonday8amMs,
} from '../../utils/time'
import { ModalShell } from '../ui/ModalShell'
import { FloatingTooltip } from '../ui/ModifierTooltip'
import {
  ElasticCheckboxIndicator,
  HideModuleButton,
  triggerElasticRowNudge,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface NightwaveCardProps {
  data: NightwaveData
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

const TIER_META: Record<
  NightwaveChallengeTier,
  { label: string; tone: string }
> = {
  elite: { label: '精英', tone: 'violet' },
  weekly: { label: '每周', tone: 'steel' },
  daily: { label: '每日', tone: 'amber' },
}

const RECOVERED_TOOLTIP_TEXT =
  '本周的每周行动与每周精英行动低于3个时，就可以挑战已保留的行动。'

const RECOVERED_SLOT_DEFAULTS: ReadonlyArray<{
  id: string
  title: string
  defaultStanding: 4500 | 7000
}> = [
  { id: 'nw-recovered-slot-1', title: '保留行动 1', defaultStanding: 7000 },
  { id: 'nw-recovered-slot-2', title: '保留行动 2', defaultStanding: 4500 },
  { id: 'nw-recovered-slot-3', title: '保留行动 3', defaultStanding: 4500 },
  { id: 'nw-recovered-slot-4', title: '保留行动 4', defaultStanding: 4500 },
]

interface DisplayRecoveredChallenge {
  id: string
  title: string
  description: string
  standing: number
  isPlaceholder: boolean
  defaultStanding: 4500 | 7000
}

function formatCompactDailyRemaining(targetMs: number, nowMs: number): string {
  const totalSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000))
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  if (days > 0) {
    return `${days}天${String(hours).padStart(2, '0')}时`
  }
  return formatCountdown(targetMs, nowMs, { padHours: false })
}

export function NightwaveCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: NightwaveCardProps) {
  const rowRefs = useRef<Map<string, HTMLElement>>(new Map())
  const [isRewardsModalOpen, setIsRewardsModalOpen] = useState<boolean>(false)
  const { widthTier } = useCardLayout()
  const isTwoColCapable = widthTier === 'regular' || widthTier === 'wide'
  const isQuarterWidth = widthTier === 'micro' || widthTier === 'quarter'

  const setCardVisible = useLayoutStore((s) => s.setCardVisible)
  const checkedIds = useTodoStore((s) => s.nightwaveCheckedIds)
  const currentStanding = useTodoStore((s) => s.nightwaveCurrentStanding)
  const weeklyArchive = useTodoStore((s) => s.nightwaveWeeklyArchive)
  const recoveredSlotStanding = useTodoStore(
    (s) => s.nightwaveRecoveredSlotStanding,
  )
  const toggleNightwaveChecked = useTodoStore((s) => s.toggleNightwaveChecked)
  const pruneNightwaveChecked = useTodoStore((s) => s.pruneNightwaveChecked)
  const resetNightwaveChecks = useTodoStore((s) => s.resetNightwaveChecks)
  const setNightwaveCurrentStanding = useTodoStore(
    (s) => s.setNightwaveCurrentStanding,
  )
  const recordNightwaveWeeklyArchive = useTodoStore(
    (s) => s.recordNightwaveWeeklyArchive,
  )
  const toggleNightwaveRecoveredSlotStanding = useTodoStore(
    (s) => s.toggleNightwaveRecoveredSlotStanding,
  )

  // 自动记录本周活跃的每周/精英行动至本地档案，换周后未完成项自动转入「保留」列表
  useEffect(() => {
    if (data.isUnsupportedSource || data.challenges.length === 0) return
    const archivable: ArchivedNightwaveChallenge[] = data.challenges
      .filter((c) => c.tier === 'elite' || c.tier === 'weekly')
      .map((c) => ({
        id: c.id,
        tier: c.tier === 'elite' ? 'elite' : 'weekly',
        standing: c.standing,
        title: c.title,
        description: c.description,
        expiryMs: c.expiryMs,
      }))
    if (archivable.length > 0) {
      recordNightwaveWeeklyArchive(archivable)
    }
  }, [data.isUnsupportedSource, data.challenges, recordNightwaveWeeklyArchive])

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds])

  // 构建 4 项「保留」往期行动（优先展示本地自动归档的往期真实行动，不足 4 项以可切分值追赶槽位补齐以平衡左右双栏高度）
  const recoveredItems = useMemo<DisplayRecoveredChallenge[]>(() => {
    const activeIdSet = new Set(data.challenges.map((c) => c.id))
    const archivedPast = weeklyArchive
      .filter((item) => !activeIdSet.has(item.id))
      .slice(0, RECOVERED_SLOT_DEFAULTS.length)
      .map<DisplayRecoveredChallenge>((item) => ({
        id: item.id,
        title: item.title,
        description: item.description || '往期未完成的每周/精英行动',
        standing: item.standing,
        isPlaceholder: false,
        defaultStanding: item.tier === 'elite' ? 7000 : 4500,
      }))

    if (archivedPast.length >= RECOVERED_SLOT_DEFAULTS.length) {
      return archivedPast
    }

    const result = [...archivedPast]
    for (
      let i = archivedPast.length;
      i < RECOVERED_SLOT_DEFAULTS.length;
      i += 1
    ) {
      const slot = RECOVERED_SLOT_DEFAULTS[i]
      const standing = recoveredSlotStanding[slot.id] ?? slot.defaultStanding
      result.push({
        id: slot.id,
        title: slot.title,
        description:
          standing === 7000
            ? '往期未完成精英行动 · 点右侧分值可切换'
            : '往期未完成每周行动 · 点右侧分值可切换',
        standing,
        isPlaceholder: true,
        defaultStanding: slot.defaultStanding,
      })
    }
    return result
  }, [data.challenges, weeklyArchive, recoveredSlotStanding])

  // 自动清理已失效的午夜电波勾选 ID（同时保留当前活跃任务与可见保留槽位）
  useEffect(() => {
    if (data.isUnsupportedSource || data.challenges.length === 0) return
    pruneNightwaveChecked([
      ...data.challenges.map((c) => c.id),
      ...recoveredItems.map((r) => r.id),
    ])
  }, [
    data.isUnsupportedSource,
    data.challenges,
    recoveredItems,
    pruneNightwaveChecked,
  ])

  const totalCount = data.challenges.length
  const activeCompletedCount = useMemo(
    () =>
      data.challenges.reduce(
        (acc, c) => (checkedSet.has(c.id) ? acc + 1 : acc),
        0,
      ),
    [data.challenges, checkedSet],
  )
  const totalCheckedCount = useMemo(
    () =>
      activeCompletedCount +
      recoveredItems.reduce(
        (acc, r) => (checkedSet.has(r.id) ? acc + 1 : acc),
        0,
      ),
    [activeCompletedCount, recoveredItems, checkedSet],
  )

  const selectedStanding = useMemo(() => {
    const activeSum = data.challenges.reduce(
      (sum, c) => (checkedSet.has(c.id) ? sum + c.standing : sum),
      0,
    )
    const recoveredSum = recoveredItems.reduce(
      (sum, r) => (checkedSet.has(r.id) ? sum + r.standing : sum),
      0,
    )
    return activeSum + recoveredSum
  }, [data.challenges, recoveredItems, checkedSet])

  const totalStanding = currentStanding + selectedStanding
  const rankGain = Math.floor(totalStanding / 10_000)

  const weeklyResetTargetMs =
    data.weeklyResetMs ?? getNextBeijingMonday8amMs(nowMs)
  const weeklyCountdown = formatCountdown(weeklyResetTargetMs, nowMs, {
    padHours: true,
  })
  const seasonRemainingDays =
    data.expiryMs !== null && data.expiryMs > nowMs
      ? Math.max(0, Math.floor((data.expiryMs - nowMs) / 86_400_000))
      : null
  const seasonCountdownText =
    data.expiryMs !== null && data.expiryMs > nowMs
      ? seasonRemainingDays !== null && seasonRemainingDays >= 1
        ? `本期余 ${seasonRemainingDays}天`
        : `本期余 ${formatCountdown(data.expiryMs, nowMs, { padHours: false })}`
      : null

  const handleToggle = (id: string) => {
    toggleNightwaveChecked(id)
    triggerElasticRowNudge(rowRefs.current.get(id) ?? null)
  }

  const handleStandingChange = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '')
    if (!digits) {
      setNightwaveCurrentStanding(0)
      return
    }
    setNightwaveCurrentStanding(Number.parseInt(digits, 10))
  }

  const renderChallengeItem = (item: NightwaveChallengeItem) => {
    const isChecked = checkedSet.has(item.id)
    const meta = TIER_META[item.tier]

    return (
      <label
        key={item.id}
        ref={(el) => {
          if (el) rowRefs.current.set(item.id, el)
          else rowRefs.current.delete(item.id)
        }}
        className={`flex cursor-pointer select-none items-start gap-2 rounded-[var(--radius-item)] border px-2.5 py-2 transition-colors ${
          isChecked
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/55'
            : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
        }`}
      >
        <div className="pt-0.5">
          <ElasticCheckboxIndicator
            checked={isChecked}
            onChange={() => handleToggle(item.id)}
            ariaLabel={`${meta.label} ${item.title} (${item.standing} 声望)`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`wf-micro shrink-0 rounded-[var(--radius-chip)] px-1.5 py-0.5 ${
                  isChecked
                    ? 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                    : 'wf-sem-badge'
                }`}
                data-sem-tone={isChecked ? undefined : meta.tone}
              >
                {meta.label}
              </span>
              <span
                title={item.title}
                className="wf-elastic-strike wf-body truncate font-semibold text-[var(--text-primary)]"
                data-checked={isChecked ? 'true' : 'false'}
              >
                {item.title}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {item.isDaily && item.expiryMs !== null && (
                <span
                  title={`剩余 ${formatCountdown(item.expiryMs, nowMs, { padHours: true })}`}
                  className="wf-micro inline-flex items-center gap-0.5 text-[var(--text-muted)]"
                >
                  <Clock className="h-2.5 w-2.5 opacity-75" aria-hidden="true" />
                  <span>{formatCompactDailyRemaining(item.expiryMs, nowMs)}</span>
                </span>
              )}
              <span
                className={`wf-micro shrink-0 tabular-nums ${
                  isChecked
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                +{item.standing.toLocaleString('zh-CN')}
              </span>
            </div>
          </div>
          {item.description && (
            <p
              className={`wf-meta mt-0.5 leading-snug ${
                isChecked
                  ? 'text-[var(--text-muted)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {item.description}
            </p>
          )}
        </div>
      </label>
    )
  }

  const renderRecoveredItem = (item: DisplayRecoveredChallenge) => {
    const isChecked = checkedSet.has(item.id)

    return (
      <div
        key={item.id}
        ref={(el) => {
          if (el) rowRefs.current.set(item.id, el)
          else rowRefs.current.delete(item.id)
        }}
        onClick={() => handleToggle(item.id)}
        className={`flex cursor-pointer select-none items-start gap-2 rounded-[var(--radius-item)] border px-2.5 py-2 transition-colors ${
          isChecked
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/55'
            : 'border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/70 hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
        }`}
      >
        <div
          className="pt-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <ElasticCheckboxIndicator
            checked={isChecked}
            onChange={() => handleToggle(item.id)}
            ariaLabel={`保留 ${item.title} (${item.standing} 声望)`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <div
                className="inline-flex shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <FloatingTooltip
                  title="保留行动规则"
                  content={RECOVERED_TOOLTIP_TEXT}
                  toggleOnClick={false}
                  disabled={isEditMode}
                  ariaLabel={`保留说明：${RECOVERED_TOOLTIP_TEXT}`}
                  triggerClassName="inline-flex shrink-0 cursor-help rounded-[var(--radius-chip)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
                >
                  <span
                    className={`wf-micro rounded-[var(--radius-chip)] px-1.5 py-0.5 ${
                      isChecked
                        ? 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                        : 'wf-sem-badge'
                    }`}
                    data-sem-tone={isChecked ? undefined : 'emerald'}
                  >
                    保留
                  </span>
                </FloatingTooltip>
              </div>
              <span
                title={item.title}
                className="wf-elastic-strike wf-body truncate font-semibold text-[var(--text-primary)]"
                data-checked={isChecked ? 'true' : 'false'}
              >
                {item.title}
              </span>
            </div>

            {item.isPlaceholder ? (
              <button
                type="button"
                title="点击切换保留行动分值（4,500 每周 / 7,000 精英）"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleNightwaveRecoveredSlotStanding(
                    item.id,
                    item.defaultStanding,
                  )
                }}
                className={`wf-micro shrink-0 cursor-pointer rounded-[var(--radius-chip)] px-1 py-0.5 tabular-nums transition-colors hover:bg-[var(--bg-card)] ${
                  isChecked
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--accent-text)]'
                }`}
              >
                +{item.standing.toLocaleString('zh-CN')}
              </button>
            ) : (
              <span
                className={`wf-micro shrink-0 tabular-nums ${
                  isChecked
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                +{item.standing.toLocaleString('zh-CN')}
              </span>
            )}
          </div>
          {item.description && (
            <p
              className={`wf-meta mt-0.5 truncate leading-snug ${
                isChecked
                  ? 'text-[var(--text-muted)]'
                  : 'text-[var(--text-secondary)]'
              }`}
              title={item.description}
            >
              {item.description}
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
    <CardShell
      title="午夜电波任务"
      headerRight={
        !data.isUnsupportedSource ? (
          <div className="flex items-center gap-1.5">
            {seasonCountdownText && !isQuarterWidth && (
              <span
                title={
                  data.expiryMs
                    ? `本期午夜电波结束时间（北京时间）：${formatBeijingShortDateTime(data.expiryMs)}`
                    : '本期午夜电波结束倒计时'
                }
                className="wf-meta hidden h-7 shrink-0 items-center rounded-full bg-[var(--bg-panel)] px-2.5 font-normal text-[var(--text-secondary)] tabular-nums sm:inline-flex"
              >
                {seasonCountdownText}
              </span>
            )}

            <span
              title="午夜电波周常重置倒计时（北京时间）"
              className={`wf-header-timer ${isQuarterWidth ? '!text-[12px]' : ''}`}
            >
              {!isQuarterWidth && (
                <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
              )}
              <span>{weeklyCountdown}</span>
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
        label: '午夜电波卡片设置',
        popoverTitle: '午夜电波设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="wf-meta text-[var(--text-secondary)]">
                已勾选任务：{totalCheckedCount} 项（本周 {activeCompletedCount}/
                {totalCount}）
              </span>
              {totalCheckedCount > 0 && (
                <button
                  type="button"
                  onClick={resetNightwaveChecks}
                  className="wf-meta inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>清空勾选</span>
                </button>
              )}
            </div>
            <div className="border-t border-[var(--border-hairline)] pt-2">
              <HideModuleButton
                onHide={() => {
                  close()
                  setCardVisible('nightwave', false)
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
      ) : data.challenges.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-center">
          <Radio
            className="h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="wf-body text-[var(--text-secondary)]">
            当前暂无活跃午夜电波挑战
          </p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2.5">
          {/* 无外层灰框，统一两列平铺展示（精英 → 每周 → 每日 → 4 项保留行动平衡右侧高度） */}
          <div
            className={`grid gap-2 ${
              isTwoColCapable ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {data.challenges.map(renderChallengeItem)}
            {recoveredItems.map(renderRecoveredItem)}
          </div>

          {/* 底部积分计算器（两行结构：第一行标题「当前积分」，第二行实际计算） */}
          <div
            data-no-drag="true"
            className="mt-auto flex flex-col gap-1.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Calculator
                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span className="wf-meta font-semibold text-[var(--text-primary)]">
                  当前积分
                </span>
              </div>

              {totalCheckedCount > 0 && (
                <button
                  type="button"
                  onClick={resetNightwaveChecks}
                  className="wf-meta inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-panel-hover)] hover:text-[var(--accent-text)]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>清空</span>
                </button>
              )}
            </div>

            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  value={currentStanding > 0 ? String(currentStanding) : ''}
                  placeholder="0"
                  aria-label="当前午夜电波积分"
                  onChange={(e) => handleStandingChange(e.target.value)}
                  className="wf-body h-7 w-24 rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-item)] px-2 text-right font-semibold text-[var(--text-primary)] tabular-nums transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent-border)] focus:outline-none"
                />

                <span className="wf-meta text-[var(--text-muted)]">+</span>
                <span
                  title="上方已勾选的本周与保留任务积分总和"
                  className="wf-body inline-flex items-baseline gap-1 font-semibold text-[var(--accent-text)] tabular-nums"
                >
                  <span className="wf-meta font-normal text-[var(--text-secondary)]">
                    本周
                  </span>
                  <span>{selectedStanding.toLocaleString('zh-CN')}</span>
                </span>

                <span className="wf-meta text-[var(--text-muted)]">=</span>
                <span className="wf-body inline-flex items-baseline gap-1 font-bold text-[var(--text-primary)] tabular-nums">
                  <span>{totalStanding.toLocaleString('zh-CN')}</span>
                  {rankGain > 0 && (
                    <span className="wf-micro rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 font-semibold text-[var(--accent-text)]">
                      +{rankGain} 级
                    </span>
                  )}
                </span>
              </div>

              {data.rewards.length > 0 && (
                <button
                  type="button"
                  data-no-drag="true"
                  onClick={() => setIsRewardsModalOpen(true)}
                  title="查看本期午夜电波 1–30 级奖励列表"
                  className="wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--accent-text)]"
                >
                  <Gift
                    className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                    aria-hidden="true"
                  />
                  <span>奖励列表</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </CardShell>

    {isRewardsModalOpen && (
      <ModalShell
        open={isRewardsModalOpen}
        onClose={() => setIsRewardsModalOpen(false)}
        title="午夜电波 · 本期奖励列表"
        subtitle={
          data.expiryMs
            ? `${data.seasonLabel} · 结束于 ${formatBeijingShortDateTime(data.expiryMs)}（北京时间）`
            : data.seasonLabel
        }
        icon={<Gift className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />}
        dialogClassName="w-[min(48rem,calc(100vw-2rem))]"
        panelClassName="max-h-[82vh]"
      >
        <div className="wf-scroll-area space-y-3 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.rewards.map((item) => (
              <div
                key={`nw-rank-${item.rank}`}
                title={
                  item.description
                    ? `${item.name}：${item.description}`
                    : item.name
                }
                className="flex items-start gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-2"
              >
                <span className="wf-micro mt-0.5 inline-flex h-5 min-w-[26px] shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] px-1.5 font-semibold text-[var(--accent-text)] tabular-nums">
                  {item.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-1.5">
                    <span className="wf-body truncate font-semibold text-[var(--text-primary)]">
                      {item.name}
                    </span>
                    {item.count > 1 && (
                      <span className="wf-micro shrink-0 text-[var(--text-secondary)] tabular-nums">
                        ×{item.count.toLocaleString('en-US')}
                      </span>
                    )}
                  </div>
                  {item.description && (
                    <p className="wf-micro mt-0.5 line-clamp-1 font-normal text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>

          {data.prestigeRewardName && (
            <div className="wf-meta flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2 text-[var(--text-secondary)]">
              <span>31 级及以上每升 1 级声望奖励</span>
              <span className="font-semibold text-[var(--accent-text)] tabular-nums">
                {data.prestigeRewardName}
                {data.prestigeRewardCount && data.prestigeRewardCount > 1
                  ? ` ×${data.prestigeRewardCount}`
                  : ''}
              </span>
            </div>
          )}
        </div>
      </ModalShell>
    )}
    </>
  )
}
