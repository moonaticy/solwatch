import { useRef, useState } from 'react'
import { CalendarDays, Clock } from 'lucide-react'
import { useWeeklyCheck } from '../../hooks/useWeeklyCheck'
import type { SteelPathShopData } from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import { formatBeijingMonthDay, formatCountdown } from '../../utils/time'
import {
  ElasticCheckboxIndicator,
  HideModuleButton,
  triggerElasticRowNudge,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface SteelPathShopCardProps {
  data: SteelPathShopData
  nowMs: number
  isEditMode?: boolean
  isGridMode?: boolean
}

interface WeeklyCapItem {
  id: string
  name: string
  cost: number
  limit: number
}

const STEEL_PATH_WEEKLY_CAP_ITEMS: readonly WeeklyCapItem[] = [
  { id: 'cap:riven-cipher', name: '裂罅破解器', cost: 20, limit: 1 },
  { id: 'cap:kuva-pack', name: '10,000 赤毒', cost: 15, limit: 25 },
  { id: 'cap:relic-pack', name: '遗物组合包', cost: 15, limit: 25 },
]

const MS_PER_WEEK = 7 * 86_400_000

export function SteelPathShopCard({
  data,
  nowMs,
  isEditMode = false,
  isGridMode = false,
}: SteelPathShopCardProps) {
  const [showSchedule, setShowSchedule] = useState<boolean>(false)
  const currentRowRef = useRef<HTMLLabelElement | null>(null)
  const capRowRefs = useRef<Map<string, HTMLLabelElement>>(new Map())
  const { widthTier } = useCardLayout()
  const isQuarterWidth = widthTier === 'micro' || widthTier === 'quarter'
  const isCompactWidth = isQuarterWidth || widthTier === 'compact'

  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  // 按北京时间每周一 08:00 自动重置的「本周已兑换」打卡状态（特供 + 3 项每周固定限购）
  const weeklyCheck = useWeeklyCheck({
    namespace: 'steelPath',
    nowMs,
  })
  const isRedeemed = weeklyCheck.isChecked('weekly-offer')

  const countdownText = formatCountdown(data.nextResetMs, nowMs, {
    padHours: true,
  })

  const handleToggleRedeemed = () => {
    weeklyCheck.toggle('weekly-offer')
    triggerElasticRowNudge(currentRowRef.current)
  }

  const handleToggleCapItem = (itemId: string) => {
    weeklyCheck.toggle(itemId)
    triggerElasticRowNudge(capRowRefs.current.get(itemId) ?? null)
  }

  return (
    <CardShell
      title="钢铁精华兑换（Teshin）"
      headerRight={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSchedule((prev) => !prev)}
            aria-expanded={showSchedule}
            aria-label={showSchedule ? '收起 8 周排期' : '查看 8 周排期'}
            className={`wf-meta inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border px-2.5 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
              showSchedule
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!isQuarterWidth && (
              <span>{showSchedule ? '返回本周' : '8 周排期'}</span>
            )}
          </button>

          <span
            title="下周一北京时间 08:00 刷新"
            className={`wf-header-timer ${isQuarterWidth ? '!text-[12px]' : ''}`}
          >
            {!isQuarterWidth && (
              <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
            )}
            <span>{countdownText}</span>
          </span>
        </div>
      }
      isEditMode={isEditMode}
      isGridMode={isGridMode}
      editConfig={{
        label: '钢铁精华兑换（Teshin）设置',
        popoverTitle: '钢铁精华兑换设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <p className="wf-meta text-[var(--text-secondary)]">
              本地确定性 8 周轮换推算与每周固定限购清单（北京时间每周一 08:00 自动刷新并重置打卡）。
            </p>
            <div className="border-t border-[var(--border-hairline)] pt-2">
              <HideModuleButton
                onHide={() => {
                  close()
                  setCardVisible('steelPath', false)
                }}
              />
            </div>
          </div>
        ),
      }}
    >
      {showSchedule ? (
        <div
          className={`grid gap-1.5 ${
            isCompactWidth ? 'grid-cols-1' : 'grid-cols-2'
          }`}
        >
          {data.schedule.map((item, idx) => {
            const offsetWeeks =
              (idx - data.currentIndex + data.schedule.length) %
              data.schedule.length
            const isCurrent = offsetWeeks === 0
            const isNext = offsetWeeks === 1
            const startMs = data.weekStartMs + offsetWeeks * MS_PER_WEEK

            return (
              <div
                key={item.index}
                className={`flex items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-2 ${
                  isCurrent
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`wf-body truncate font-semibold ${
                        isCurrent
                          ? 'text-[var(--accent-text)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.name}
                    </span>
                    {isCurrent && (
                      <span className="wf-micro shrink-0 rounded-full bg-[var(--bg-card)] px-1.5 py-0.5 text-[var(--accent-text)]">
                        本周
                      </span>
                    )}
                    {isNext && (
                      <span className="wf-micro shrink-0 rounded-full bg-[var(--bg-card)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                        下周
                      </span>
                    )}
                  </div>
                  <p className="wf-meta-tag mt-0.5">
                    {isCurrent
                      ? '当前在售'
                      : `${formatBeijingMonthDay(startMs)} 起`}
                  </p>
                </div>

                <span className="wf-chip bg-[var(--bg-card)] shrink-0 font-semibold text-[var(--text-secondary)] tabular-nums">
                  {item.cost} 精华
                </span>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {/* 本周在售主卡 + 兑换打卡 */}
          <label
            ref={currentRowRef}
            className={`flex cursor-pointer select-none items-center justify-between gap-3 rounded-[var(--radius-panel)] border px-3 py-2.5 transition-colors ${
              isRedeemed
                ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)]/50'
                : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <ElasticCheckboxIndicator
                checked={isRedeemed}
                onChange={handleToggleRedeemed}
                ariaLabel={`标记本周已兑换 ${data.current.name}`}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="wf-badge wf-sem-badge shrink-0" data-sem-tone="amber">
                    本周特供
                  </span>
                  {isRedeemed && (
                    <span className="wf-meta-tag text-[var(--text-muted)]">
                      已兑换
                    </span>
                  )}
                </div>
                <p
                  className="wf-elastic-strike wf-title-sub mt-0.5 truncate text-[var(--text-primary)]"
                  data-checked={isRedeemed ? 'true' : 'false'}
                >
                  {data.current.name}
                </p>
              </div>
            </div>

            <div className="shrink-0 text-right">
              <span
                className={`wf-chip tabular-nums ${
                  isRedeemed
                    ? 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                    : 'wf-chip-highlight'
                }`}
              >
                {data.current.cost} 钢铁精华
              </span>
            </div>
          </label>

          {/* 下周预告 */}
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="wf-meta shrink-0 font-semibold text-[var(--text-secondary)]">
                下周预告
              </span>
              <span className="wf-body truncate font-semibold text-[var(--text-primary)]">
                {data.next.name}
              </span>
            </div>
            <span className="wf-meta-tag shrink-0 tabular-nums">
              {data.next.cost} 精华
            </span>
          </div>

          {/* 每周固定限购（横向三列轻量区） */}
          <div className="space-y-1">
            <div className="flex items-center justify-between px-0.5">
              <span className="wf-meta font-semibold text-[var(--text-secondary)]">
                每周固定限购
              </span>
              <span className="wf-meta-tag">周一 08:00 重置</span>
            </div>
            <div
              className={`grid gap-1.5 ${
                isQuarterWidth ? 'grid-cols-1' : 'grid-cols-3'
              }`}
            >
              {STEEL_PATH_WEEKLY_CAP_ITEMS.map((item) => {
                const checked = weeklyCheck.isChecked(item.id)
                return (
                  <label
                    key={item.id}
                    ref={(el) => {
                      if (el) capRowRefs.current.set(item.id, el)
                      else capRowRefs.current.delete(item.id)
                    }}
                    className={`flex cursor-pointer select-none items-center gap-2 rounded-[var(--radius-item)] border px-2.5 py-1.5 transition-colors ${
                      checked
                        ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)]/45'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
                    }`}
                  >
                    <ElasticCheckboxIndicator
                      checked={checked}
                      onChange={() => handleToggleCapItem(item.id)}
                      ariaLabel={`标记本周已换 ${item.name}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className="wf-elastic-strike wf-body truncate font-semibold text-[var(--text-primary)]"
                        data-checked={checked ? 'true' : 'false'}
                      >
                        {item.name}
                      </p>
                      <p
                        className={`wf-meta-tag truncate tabular-nums ${
                          checked ? 'text-[var(--text-muted)]' : ''
                        }`}
                      >
                        {item.cost} 精华 · 限 {item.limit}
                      </p>
                    </div>
                  </label>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </CardShell>
  )
}
