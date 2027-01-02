import { useMemo } from 'react'
import { CalendarClock, Check, Clock, X } from 'lucide-react'
import { buildDuviriMoodSchedule } from '../../data/worldCycleEcology'
import {
  formatBeijingHourMinute,
  formatBeijingMonthDay,
  formatCountdown,
} from '../../utils/time'
import { ModalShell } from './ModalShell'

export interface DuviriMoodsModalProps {
  open: boolean
  onClose: () => void
  currentMoodLabel: string
  currentExpiryMs: number | null
  nowMs: number
}

/* 双衍情绪徽章统一消费编辑级语义色（.wf-sem-badge[data-sem-tone]） */

function formatBeijingWindow(
  startMs: number | null,
  endMs: number | null,
  nowMs: number,
): string {
  if (startMs === null || endMs === null) return '--:-- - --:--'
  const todayStr = formatBeijingMonthDay(nowMs)
  const startDay = formatBeijingMonthDay(startMs)
  const startTime = formatBeijingHourMinute(startMs)
  const endTime = formatBeijingHourMinute(endMs)
  const prefix = startDay !== todayStr ? `${startDay} ` : ''
  return `${prefix}${startTime} - ${endTime}`
}

/**
 * 双衍王境全部情绪预览原生居中模态框（.wf-center-dialog）：
 * - 原生 showModal() + closedby="any" + Safari 点击外部兜底 + Esc 关闭；
 * - 按 5 情绪 10 小时固定循环列出各情绪起止北京时间（UTC+8）、双浮岛开放状态与元素特征。
 */
export function DuviriMoodsModal({
  open,
  onClose,
  currentMoodLabel,
  currentExpiryMs,
  nowMs,
}: DuviriMoodsModalProps) {
  const schedule = useMemo(
    () => buildDuviriMoodSchedule(currentMoodLabel, currentExpiryMs),
    [currentMoodLabel, currentExpiryMs],
  )

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="双衍王境 · 所有情绪预览"
      icon={<CalendarClock className="h-4 w-4" />}
      closeLabel="关闭双衍王境所有情绪预览"
      dialogClassName="!w-[min(640px,calc(100vw-2rem))] !max-w-[min(640px,calc(100vw-2rem))]"
      panelClassName="max-h-[min(84vh,760px)]"
      headerBadge={
        <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)]">
          当前 · {currentMoodLabel}
        </span>
      }
      subtitle={
        <p className="wf-meta mt-0.5 truncate text-[var(--text-secondary)]">
          5 情绪 10 小时固定循环（每段 2 小时 · 北京时间 UTC+8）
        </p>
      }
    >
      {/* 5 情绪循环列表 */}
        <div className="wf-scroll-area min-h-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto p-4 sm:p-5">
          {schedule.map((entry) => {
            const { mood, isCurrent, isNext, startMs, endMs } = entry
            const windowText = formatBeijingWindow(startMs, endMs, nowMs)

            return (
              <div
                key={mood.key}
                className={`rounded-[var(--radius-panel)] border px-3.5 py-3 transition-colors ${
                  isCurrent
                    ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_6%,var(--bg-panel))]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
                }`}
              >
                {/* 第一行：情绪名 + 元素倾向 + 当前/下轮状态 + 起止北京时间 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span
                      data-sem-tone={mood.tone}
                      className="wf-badge wf-sem-badge"
                    >
                      {mood.label} · {mood.englishLabel}
                    </span>
                    <span className="wf-chip bg-[var(--bg-card)] text-[var(--text-secondary)]">
                      {mood.elementLabel}倾向
                    </span>
                    {isCurrent ? (
                      <span className="wf-badge bg-[var(--accent-solid)] text-[var(--accent-on-solid)]">
                        当前进行中
                      </span>
                    ) : isNext ? (
                      <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)]">
                        下一情绪
                      </span>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className="wf-meta font-semibold text-[var(--text-primary)]">
                      {windowText}
                    </span>
                    {isCurrent && endMs !== null ? (
                      <span className="wf-meta inline-flex items-center gap-1 text-[var(--accent-text)]">
                        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>
                          剩 {formatCountdown(endMs, nowMs, { padHours: false })}
                        </span>
                      </span>
                    ) : startMs !== null ? (
                      <span className="wf-meta text-[var(--text-muted)]">
                        {formatCountdown(startMs, nowMs, { padHours: false })} 后
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* 第二行：双浮岛开放状态微标 */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`wf-chip gap-1 ${
                      mood.hasKullervoHold
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                        : 'bg-[var(--bg-card)]/75 text-[var(--text-muted)]'
                    }`}
                  >
                    {mood.hasKullervoHold ? (
                      <Check className="h-3 w-3 shrink-0 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      <X className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
                    )}
                    <span>Kullervo 牢狱</span>
                  </span>

                  <span
                    className={`wf-chip gap-1 ${
                      mood.hasArcharbor
                        ? 'bg-[var(--highlight-soft)] font-semibold text-[var(--highlight-text)]'
                        : 'bg-[var(--bg-card)]/75 text-[var(--text-muted)]'
                    }`}
                  >
                    {mood.hasArcharbor ? (
                      <Check className="h-3 w-3 shrink-0 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      <X className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
                    )}
                    <span>言路书院</span>
                  </span>

                  {mood.hasKullervoHold && mood.hasArcharbor && (
                    <span className="wf-badge bg-[var(--highlight-soft)] text-[var(--highlight-text)]">
                      双岛齐开
                    </span>
                  )}
                </div>

                {/* 第三行：精简一句话核心特征 */}
                <p className="wf-body mt-1.5 text-[var(--text-secondary)]">
                  {mood.summary}
                </p>
              </div>
            )
          })}
      </div>
    </ModalShell>
  )
}
