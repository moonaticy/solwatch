import { useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, Clock } from 'lucide-react'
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

interface PermanentItem {
  id: string
  name: string
  cost: number
}

const STEEL_PATH_WEEKLY_CAP_ITEMS: readonly WeeklyCapItem[] = [
  { id: 'cap:riven-cipher', name: '裂罅破解器', cost: 20, limit: 1 },
  { id: 'cap:kuva-pack', name: '10,000 赤毒', cost: 15, limit: 25 },
  { id: 'cap:relic-pack', name: '遗物组合包', cost: 15, limit: 25 },
]

const STEEL_PATH_PERMANENT_ITEMS: readonly PermanentItem[] = [
  { id: 'perm:primary-arcane', name: '主要武器赋能槽连接器', cost: 15 },
  { id: 'perm:secondary-arcane', name: '次要武器赋能槽连接器', cost: 15 },
  { id: 'perm:stance-forma', name: '架式 Forma 蓝图', cost: 10 },
  { id: 'perm:trio-ephemera', name: '三轨幻纹', cost: 3 },
  { id: 'perm:crania-ephemera', name: '颅骨幻纹', cost: 85 },
  { id: 'perm:bishamo-armor', name: '禁卫护甲蓝图（4件）', cost: 85 },
]

const MS_PER_WEEK = 7 * 86_400_000

/** 四分之一窄卡精简周重置倒计时：超过 1 天显示 "X天HH时"，不足 1 天显示完整 HH:MM:SS（对齐执刑官猎杀） */
function formatNarrowWeeklyCountdown(targetMs: number, nowMs: number): string {
  const totalSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000))
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  if (days > 0) {
    return `${days}天${String(hours).padStart(2, '0')}时`
  }
  return formatCountdown(targetMs, nowMs, { padHours: true })
}

export function SteelPathShopCard({
  data,
  nowMs,
  isEditMode = false,
  isGridMode = false,
}: SteelPathShopCardProps) {
  const [showSchedule, setShowSchedule] = useState<boolean>(false)
  const currentRowRef = useRef<HTMLLabelElement | null>(null)
  const capRowRefs = useRef<Map<string, HTMLLabelElement>>(new Map())
  const { widthTier, soloScrollMaxHeightPx } = useCardLayout()
  const isQuarterWidth = widthTier === 'micro' || widthTier === 'quarter'
  const isCompactWidth = isQuarterWidth || widthTier === 'compact'

  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  // 按北京时间每周一 08:00 自动重置的「本周已兑换」打卡状态（每周轮换 + 3 项每周限购）
  const weeklyCheck = useWeeklyCheck({
    namespace: 'steelPath',
    nowMs,
  })
  const isRedeemed = weeklyCheck.isChecked('weekly-offer')
  const capDoneCount = STEEL_PATH_WEEKLY_CAP_ITEMS.reduce(
    (acc, item) => (weeklyCheck.isChecked(item.id) ? acc + 1 : acc),
    0,
  )

  const countdownText = formatCountdown(data.nextResetMs, nowMs, {
    padHours: true,
  })
  const compactCountdownText = formatNarrowWeeklyCountdown(
    data.nextResetMs,
    nowMs,
  )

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
      title="钢铁精华兑换"
      headerRight={
        <span
          title={`每周北京时间周一 08:00 刷新（剩余 ${countdownText}）`}
          className={`wf-header-timer ${
            isCompactWidth ? '!gap-1 !px-2 !text-[12px]' : ''
          }`}
        >
          {!isQuarterWidth && (
            <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
          )}
          <span>{isQuarterWidth ? compactCountdownText : countdownText}</span>
        </span>
      }
      isEditMode={isEditMode}
      isGridMode={isGridMode}
      editConfig={{
        label: '钢铁精华兑换设置',
        popoverTitle: '钢铁精华兑换设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <p className="wf-meta text-[var(--text-secondary)]">
              本地确定性 8 周轮换、每周限购与常驻商品清单（北京时间每周一 08:00 自动刷新并重置打卡）。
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
      <div
        style={
          soloScrollMaxHeightPx
            ? { maxHeight: `${Math.max(240, soloScrollMaxHeightPx - 76)}px` }
            : undefined
        }
        className={
          soloScrollMaxHeightPx
            ? 'wf-scroll-area wf-scroll-fade overflow-y-auto pr-1'
            : undefined
        }
      >
        {showSchedule ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="wf-meta font-semibold text-[var(--text-secondary)]">
                8 周轮换周历
              </span>
              <button
                type="button"
                onClick={() => setShowSchedule(false)}
                className="wf-meta inline-flex h-6 cursor-pointer items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
              >
                <ChevronLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>返回</span>
              </button>
            </div>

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
                    className={`flex items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-1.5 ${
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

                    <span className="wf-chip shrink-0 bg-[var(--bg-card)] font-semibold text-[var(--text-secondary)] tabular-nums">
                      {item.cost} 精华
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* 一、每周轮换（独立小标题 + 旁侧周历按钮 + 单行打卡条） */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="wf-meta font-semibold text-[var(--text-secondary)]">
                  每周轮换
                </span>
                <button
                  type="button"
                  onClick={() => setShowSchedule(true)}
                  aria-label="查看 8 周轮换周历"
                  className="wf-meta inline-flex h-5 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
                >
                  <CalendarDays className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>周历</span>
                </button>
              </div>

              <label
                ref={currentRowRef}
                className={`flex cursor-pointer select-none items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-2 transition-colors ${
                  isRedeemed
                    ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)]/45'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <ElasticCheckboxIndicator
                    checked={isRedeemed}
                    onChange={handleToggleRedeemed}
                    ariaLabel={`标记本周已兑换 ${data.current.name}`}
                  />
                  <span
                    title={data.current.name}
                    className="wf-elastic-strike wf-body font-semibold text-[var(--text-primary)]"
                    data-checked={isRedeemed ? 'true' : 'false'}
                  >
                    {data.current.name}
                  </span>
                </div>
                <span
                  className={`wf-chip shrink-0 tabular-nums ${
                    isRedeemed
                      ? 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                      : 'wf-chip-highlight'
                  }`}
                >
                  {data.current.cost} 精华
                </span>
              </label>
            </div>

            {/* 二、每周限购 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="wf-meta font-semibold text-[var(--text-secondary)]">
                  每周限购
                </span>
                <span className="wf-meta-tag tabular-nums">
                  {capDoneCount}/{STEEL_PATH_WEEKLY_CAP_ITEMS.length}
                </span>
              </div>

              <div
                className={
                  isCompactWidth ? 'space-y-1.5' : 'grid grid-cols-3 gap-1.5'
                }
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
                      className={`flex cursor-pointer select-none items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-2 transition-colors ${
                        checked
                          ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)]/45'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <ElasticCheckboxIndicator
                          checked={checked}
                          onChange={() => handleToggleCapItem(item.id)}
                          ariaLabel={`标记本周已换 ${item.name}`}
                        />
                        <span
                          className="wf-elastic-strike wf-body font-semibold text-[var(--text-primary)]"
                          data-checked={checked ? 'true' : 'false'}
                        >
                          {item.name}
                        </span>
                      </div>

                      <span
                        className={`wf-meta-tag shrink-0 tabular-nums ${
                          checked ? 'text-[var(--text-muted)]' : ''
                        }`}
                      >
                        {item.cost}精华 · 限{item.limit}
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>

            {/* 三、常驻商品（同行锚定高度下自动接管滚动条浏览，绝不撑高同行四卡） */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="wf-meta font-semibold text-[var(--text-secondary)]">
                  常驻商品
                </span>
                <span className="wf-meta-tag">不限量</span>
              </div>

              <div
                className={
                  isCompactWidth ? 'space-y-1.5' : 'grid grid-cols-2 gap-1.5'
                }
              >
                {STEEL_PATH_PERMANENT_ITEMS.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-1.5"
                  >
                    <span
                      title={item.name}
                      className="wf-body truncate text-[var(--text-primary)]"
                    >
                      {item.name}
                    </span>
                    <span className="wf-meta-tag shrink-0 tabular-nums">
                      {item.cost} 精华
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </CardShell>
  )
}
