import { useEffect, useMemo, useRef } from 'react'
import { Clock, Monitor, Radio, RotateCcw } from 'lucide-react'
import type {
  NightwaveChallengeItem,
  NightwaveChallengeTier,
  NightwaveData,
} from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import { useTodoStore } from '../../store/useTodoStore'
import { formatCountdown, getNextBeijingMonday8amMs } from '../../utils/time'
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
  { label: string; tone: string; standingLabel: string }
> = {
  elite: { label: '精英每周', tone: 'violet', standingLabel: '7,000' },
  weekly: { label: '每周', tone: 'steel', standingLabel: '4,500' },
  daily: { label: '每日', tone: 'amber', standingLabel: '1,000' },
}

const TIER_ORDER: readonly NightwaveChallengeTier[] = ['elite', 'weekly', 'daily']

export function NightwaveCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: NightwaveCardProps) {
  const rowRefs = useRef<Map<string, HTMLLabelElement>>(new Map())
  const { widthTier } = useCardLayout()
  const isWide = widthTier === 'wide'
  const isRegular = widthTier === 'regular'

  const setCardVisible = useLayoutStore((s) => s.setCardVisible)
  const checkedIds = useTodoStore((s) => s.nightwaveCheckedIds)
  const toggleNightwaveChecked = useTodoStore((s) => s.toggleNightwaveChecked)
  const pruneNightwaveChecked = useTodoStore((s) => s.pruneNightwaveChecked)
  const resetNightwaveChecks = useTodoStore((s) => s.resetNightwaveChecks)

  // 自动清理已过期的午夜电波挑战 ID
  useEffect(() => {
    if (data.isUnsupportedSource || data.challenges.length === 0) return
    pruneNightwaveChecked(data.challenges.map((c) => c.id))
  }, [data.isUnsupportedSource, data.challenges, pruneNightwaveChecked])

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds])

  const grouped = useMemo(() => {
    const map: Record<NightwaveChallengeTier, NightwaveChallengeItem[]> = {
      elite: [],
      weekly: [],
      daily: [],
    }
    for (const c of data.challenges) {
      map[c.tier].push(c)
    }
    return map
  }, [data.challenges])

  const totalCount = data.challenges.length
  const completedCount = useMemo(
    () =>
      data.challenges.reduce(
        (acc, c) => (checkedSet.has(c.id) ? acc + 1 : acc),
        0,
      ),
    [data.challenges, checkedSet],
  )

  const weeklyResetTargetMs =
    data.weeklyResetMs ?? getNextBeijingMonday8amMs(nowMs)
  const weeklyCountdown = formatCountdown(weeklyResetTargetMs, nowMs, {
    padHours: true,
  })

  const handleToggle = (id: string) => {
    toggleNightwaveChecked(id)
    triggerElasticRowNudge(rowRefs.current.get(id) ?? null)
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
            ? 'border-[var(--border-hairline)] bg-[var(--bg-item)]/45'
            : 'border-[var(--border-hairline)] bg-[var(--bg-item)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
        }`}
      >
        <div className="pt-0.5">
          <ElasticCheckboxIndicator
            checked={isChecked}
            onChange={() => handleToggle(item.id)}
            ariaLabel={`${item.title} (${item.standing} 声望)`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className="wf-elastic-strike wf-body truncate font-semibold text-[var(--text-primary)]"
              data-checked={isChecked ? 'true' : 'false'}
            >
              {item.title}
            </span>
            <span
              className={`wf-micro shrink-0 rounded-[var(--radius-chip)] px-1.5 py-0.5 tabular-nums ${
                isChecked
                  ? 'bg-[var(--bg-panel)] text-[var(--text-muted)]'
                  : 'wf-sem-badge'
              }`}
              data-sem-tone={isChecked ? undefined : meta.tone}
            >
              +{item.standing.toLocaleString('zh-CN')}
            </span>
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
          {item.isDaily && item.expiryMs !== null && (
            <p className="wf-micro mt-1 inline-flex items-center gap-1 text-[var(--text-muted)]">
              <Clock className="h-3 w-3 opacity-75" aria-hidden="true" />
              <span>
                剩余{' '}
                {formatCountdown(item.expiryMs, nowMs, { padHours: true })}
              </span>
            </p>
          )}
        </div>
      </label>
    )
  }

  return (
    <CardShell
      title="午夜电波任务"
      titleExtra={
        !data.isUnsupportedSource ? (
          <span className="wf-meta hidden font-normal text-[var(--text-secondary)] sm:inline">
            {data.seasonLabel}
            {totalCount > 0 ? ` · ${completedCount}/${totalCount}` : ''}
          </span>
        ) : undefined
      }
      headerRight={
        !data.isUnsupportedSource ? (
          <span
            title="午夜电波周常重置倒计时（北京时间）"
            className="wf-header-timer"
          >
            <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
            <span>{weeklyCountdown}</span>
          </span>
        ) : undefined
      }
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
                已完成打卡：{completedCount}/{totalCount}
              </span>
              {completedCount > 0 && (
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
        <div
          className={`grid gap-3 ${
            isWide
              ? 'grid-cols-3'
              : isRegular
                ? 'grid-cols-2'
                : 'grid-cols-1'
          }`}
        >
          {TIER_ORDER.map((tier) => {
            const list = grouped[tier]
            const meta = TIER_META[tier]
            const tierDone = list.filter((c) => checkedSet.has(c.id)).length
            return (
              <div
                key={tier}
                className="flex flex-col rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="wf-badge wf-sem-badge"
                      data-sem-tone={meta.tone}
                    >
                      {meta.label}
                    </span>
                    <span className="wf-meta-tag tabular-nums">
                      {meta.standingLabel} 声望
                    </span>
                  </div>
                  <span className="wf-meta-tag tabular-nums">
                    {tierDone}/{list.length}
                  </span>
                </div>

                {list.length === 0 ? (
                  <p className="wf-meta py-3 text-center text-[var(--text-muted)]">
                    暂无该档位任务
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {list.map(renderChallengeItem)}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </CardShell>
  )
}
