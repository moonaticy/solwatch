import { useRef } from 'react'
import { Clock } from 'lucide-react'
import { useShortCardBalance } from '../../hooks/useShortCardBalance'
import { useWeeklyCheck } from '../../hooks/useWeeklyCheck'
import { getNextArchonBoss } from '../../services/parsers/archonHuntParser'
import { COLLAPSED_STRIP_MAX_H } from '../../store/defaultLayouts'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import type { ArchonShardColor } from '../../types/endgame'
import { formatCountdown } from '../../utils/time'
import { PlanetIcon } from '../icons/PlanetIcon'
import { FlipSwitch } from '../ui/FlipSwitch'
import {
  ElasticCheckboxIndicator,
  HideModuleButton,
  QuickAddAlertButton,
  triggerElasticRowNudge,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface ArchonHuntCardProps {
  nowMs: number
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

const SHARD_SEMANTIC_TONE: Record<ArchonShardColor, string> = {
  crimson: 'crimson',
  amber: 'amber',
  azure: 'sky',
}

/** 四分之一窄卡精简周重置倒计时：超过 1 天显示 "X天HH时"，不足 1 天显示完整 HH:MM:SS */
function formatNarrowWeeklyCountdown(targetMs: number, nowMs: number): string {
  const totalSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000))
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  if (days > 0) {
    return `${days}天${String(hours).padStart(2, '0')}时`
  }
  return formatCountdown(targetMs, nowMs, { padHours: true })
}

export function ArchonHuntCard({
  nowMs,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: ArchonHuntCardProps) {
  const {
    widthTier,
    gridH,
    heightTier,
    isRowAlignBrowse,
    hasPinnedRowHeight,
    allowShortCardBalance,
    shortCardBalanceMaxSurplusPx,
  } = useCardLayout()
  const bannerRef = useRef<HTMLDivElement | null>(null)

  const data = useEndgameDataStore((s) => s.archonHunt)
  const isLoading = useEndgameDataStore((s) => s.isInitialLoading)
  const error = useEndgameDataStore(
    (s) => s.worldStateError ?? s.parseErrors.archonHunt,
  )
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  // 严格按北京时间周一 08:00 (Asia/Shanghai) 自动重置，与「周常催办」联动
  const weeklyCheck = useWeeklyCheck({
    namespace: 'archonHunt',
    nowMs,
  })
  const isDone = weeklyCheck.isChecked('completed')

  const handleToggleDone = () => {
    weeklyCheck.toggle('completed')
    triggerElasticRowNudge(bannerRef.current)
  }

  const resetTargetMs =
    data?.expiryMs && data.expiryMs > 0
      ? data.expiryMs
      : weeklyCheck.nextResetMs

  const countdownText = formatCountdown(resetTargetMs, nowMs, {
    padHours: true,
  })
  const compactCountdownText = formatNarrowWeeklyCountdown(resetTargetMs, nowMs)

  const isUltraCompact =
    isGridMode &&
    (!isRowAlignBrowse || hasPinnedRowHeight) &&
    (gridH <= COLLAPSED_STRIP_MAX_H || heightTier === 's')
  const isQuarterWidth =
    isGridMode && (widthTier === 'micro' || widthTier === 'quarter')
  const isNarrowWidth =
    isGridMode && (isQuarterWidth || widthTier === 'compact')

  const shardTone = data
    ? SHARD_SEMANTIC_TONE[data.shardColor]
    : SHARD_SEMANTIC_TONE.crimson
  const nextBoss = data ? getNextArchonBoss(data.bossKey) : null
  const nextShardTone = nextBoss
    ? SHARD_SEMANTIC_TONE[nextBoss.shardColor]
    : SHARD_SEMANTIC_TONE.crimson

  const balance = useShortCardBalance({
    enabled:
      allowShortCardBalance &&
      !isUltraCompact &&
      Boolean(data) &&
      (data?.missions.length ?? 0) > 0,
    itemCount: data?.missions.length ?? 0,
    baseGapPx: 8,
    maxGapPx: 16,
    maxItemPadYDeltaPx: 3,
    maxSurplusPx: shortCardBalanceMaxSurplusPx,
    maxChromeDeltaPx: 16,
    resetKey: nextBoss ? 'with-next' : 'solo',
  })
  const panelPadYExtra = Math.floor(balance.chromeDeltaPx / 3)
  const outerGapExtra = nextBoss
    ? Math.min(panelPadYExtra, balance.chromeDeltaPx - panelPadYExtra * 2)
    : 0
  const baseOuterGap = isNarrowWidth ? 8 : 10
  const basePanelPadY = isNarrowWidth ? 8 : 10
  const baseItemPadY = isNarrowWidth ? 6 : 8

  const headerRight = (
    <span
      title={`每周北京时间周一 08:00 重置（剩余 ${countdownText}）`}
      className={`wf-header-timer ${
        isNarrowWidth ? '!gap-1 !px-2 !text-[12px]' : ''
      }`}
    >
      {!isQuarterWidth && (
        <Clock
          className={`shrink-0 text-[var(--accent)] ${
            isNarrowWidth ? 'h-3 w-3' : 'h-3.5 w-3.5'
          }`}
          aria-hidden="true"
        />
      )}
      <span>{isQuarterWidth ? compactCountdownText : countdownText}</span>
    </span>
  )

  return (
    <CardShell
      title="执刑官猎杀"
      iconId="module-archon"
      headerRight={headerRight}
      bodyFlexColumn={!isUltraCompact && (allowShortCardBalance || isRowAlignBrowse)}
      bodyClassName={
        isUltraCompact
          ? 'flex min-h-0 flex-col overflow-clip'
          : undefined
      }
      editConfig={{
        label: '执刑官猎杀设置',
        popoverTitle: '执刑官猎杀设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
              <span className="wf-body font-semibold text-[var(--text-primary)]">
                本周已完成
              </span>
              <FlipSwitch
                size="sm"
                checked={isDone}
                onChange={(checked) =>
                  weeklyCheck.setChecked('completed', checked)
                }
                ariaLabel="切换执刑官猎杀本周完成状态"
              />
            </div>

            <QuickAddAlertButton
              preset={{
                category: 'weeklyTodo',
                weeklyTargets: ['archonHunt'],
              }}
              onBeforeOpen={close}
            />

            <HideModuleButton
              onHide={() => {
                close()
                setCardVisible('archonHunt', false)
              }}
            />
          </div>
        ),
      }}
      isLoading={isLoading && !data}
      error={!data ? error : null}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
    >
      {!data ? (
        <div className="wf-body flex flex-1 items-center justify-center rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 px-4 py-6 text-center text-[var(--text-secondary)]">
          暂无本周执刑官猎杀数据
        </div>
      ) : isUltraCompact ? (
        /* 极简收缩态（h <= 5）：仅展示 Boss + 源力石徽章 + 完成勾选 */
        <div
          ref={bannerRef}
          className={`flex min-h-0 flex-1 items-center justify-between gap-2.5 rounded-[var(--radius-panel)] border px-3 py-1.5 transition-colors duration-150 ${
            isDone
              ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_5%,var(--bg-panel))]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
          }`}
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <span
              className="wf-elastic-strike wf-title-sub"
              data-checked={isDone ? 'true' : 'false'}
            >
              {data.bossName}
            </span>
            <span
              data-sem-tone={shardTone}
              data-has-dot="true"
              className="wf-badge wf-sem-badge gap-1.5"
            >
              <span
                aria-hidden="true"
                className="wf-sem-dot h-1.5 w-1.5 shrink-0 rounded-full"
              />
              <span>{data.shardName}</span>
            </span>
          </div>

          <label
            data-no-drag="true"
            onMouseDown={(e) => e.preventDefault()}
            className="inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-full px-1 py-0.5"
          >
            <ElasticCheckboxIndicator
              checked={isDone}
              onChange={handleToggleDone}
              ariaLabel={
                isDone
                  ? '取消执刑官猎杀本周已完成标记'
                  : '标记执刑官猎杀本周已完成'
              }
            />
            {!isNarrowWidth && (
              <span
                className={`wf-meta font-semibold transition-colors ${
                  isDone
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {isDone ? '已完成' : '本周打卡'}
              </span>
            )}
          </label>
        </div>
      ) : (
        /* 标准舒展态：有上限多维温和弹性呼吸，杜绝高行或自由拼图下无上限拉变形 */
        <div
          ref={balance.containerRef}
          className={
            allowShortCardBalance || isRowAlignBrowse
              ? 'flex flex-1 flex-col'
              : undefined
          }
        >
          <div
            ref={balance.contentRef}
            style={{ gap: `${baseOuterGap + outerGapExtra}px` }}
            className="flex flex-col overflow-x-hidden"
          >
            {/* 本周 Boss 奖励与 3 阶段任务合并为单一整框 L2 面板 */}
            <div
              ref={bannerRef}
              style={{
                paddingBlock: `${basePanelPadY + panelPadYExtra}px`,
              }}
              className={`flex flex-col gap-2 rounded-[var(--radius-panel)] border transition-colors duration-150 ${
                isNarrowWidth ? 'px-2' : 'px-2.5'
              } ${
                isDone
                  ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_5%,var(--bg-panel))]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
              }`}
            >
              {/* 顶部本周 Boss 与源力石横幅 */}
              <div
                className={`shrink-0 border-b border-[var(--border-hairline)] pb-2 ${
                  isQuarterWidth
                    ? 'flex items-center justify-between gap-2 px-0.5'
                    : 'flex flex-wrap items-center justify-between gap-2 px-1'
                }`}
              >
                {isQuarterWidth ? (
                  <>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex min-w-0 items-center">
                        <span
                          data-sem-tone={shardTone}
                          data-has-dot="true"
                          className="wf-badge wf-sem-badge max-w-full gap-1.5"
                        >
                          <span
                            aria-hidden="true"
                            className="wf-sem-dot h-1.5 w-1.5 shrink-0 rounded-full"
                          />
                          <span className="truncate">{data.shardName}</span>
                        </span>
                      </div>

                      <span
                        title={data.bossName}
                        className="wf-elastic-strike wf-title-sub min-w-0 truncate"
                        data-checked={isDone ? 'true' : 'false'}
                      >
                        {data.bossName}
                      </span>
                    </div>

                    <label
                      data-no-drag="true"
                      onMouseDown={(e) => e.preventDefault()}
                      title={
                        isDone ? '取消本周已完成标记' : '标记本周执刑官猎杀已完成'
                      }
                      className="inline-flex shrink-0 cursor-pointer select-none items-center gap-1 rounded-full py-0.5 transition-colors hover:text-[var(--text-primary)]"
                    >
                      <ElasticCheckboxIndicator
                        checked={isDone}
                        onChange={handleToggleDone}
                        ariaLabel={
                          isDone
                            ? '取消执刑官猎杀本周已完成标记'
                            : '标记执刑官猎杀本周已完成'
                        }
                      />
                      <span
                        className={`wf-meta font-semibold transition-colors ${
                          isDone
                            ? 'text-[var(--accent-text)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {isDone ? '已完成' : '打卡'}
                      </span>
                    </label>
                  </>
                ) : (
                  <>
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span
                        className="wf-elastic-strike wf-title-sub"
                        data-checked={isDone ? 'true' : 'false'}
                      >
                        {data.bossName}
                      </span>
                      <span
                        data-sem-tone={shardTone}
                        data-has-dot="true"
                        className="wf-badge wf-sem-badge gap-1.5"
                      >
                        <span
                          aria-hidden="true"
                          className="wf-sem-dot h-1.5 w-1.5 shrink-0 rounded-full"
                        />
                        <span>{data.shardName}</span>
                      </span>
                    </div>

                    <label
                      data-no-drag="true"
                      onMouseDown={(e) => e.preventDefault()}
                      title={
                        isDone ? '取消本周已完成标记' : '标记本周执刑官猎杀已完成'
                      }
                      className="inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-full px-1 py-0.5 transition-colors hover:text-[var(--text-primary)]"
                    >
                      <ElasticCheckboxIndicator
                        checked={isDone}
                        onChange={handleToggleDone}
                        ariaLabel={
                          isDone
                            ? '取消执刑官猎杀本周已完成标记'
                            : '标记执刑官猎杀本周已完成'
                        }
                      />
                      <span
                        className={`wf-meta font-semibold transition-colors ${
                          isDone
                            ? 'text-[var(--accent-text)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {isNarrowWidth
                          ? isDone
                            ? '已完成'
                            : '打卡'
                          : isDone
                            ? '本周已完成'
                            : '标记完成'}
                      </span>
                    </label>
                  </>
                )}
              </div>

              {/* 3 阶段任务列表 */}
              <div
                style={{ gap: `${balance.gapPx}px` }}
                className={`flex flex-col transition-opacity duration-200 ${
                  isDone ? 'opacity-65' : 'opacity-100'
                }`}
              >
                {data.missions.length === 0 ? (
                  <div className="wf-body flex items-center justify-center py-4 text-[var(--text-secondary)]">
                    暂无阶段任务信息
                  </div>
                ) : (
                  data.missions.map((mission) => (
                    <div
                      key={mission.order}
                      style={
                        balance.isBalanced
                          ? {
                              paddingBlock: `${baseItemPadY + balance.itemPadYDeltaPx}px`,
                            }
                          : undefined
                      }
                      className={`flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-item)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)] ${
                        isNarrowWidth
                          ? 'max-h-[70px] px-2.5 py-1.5'
                          : 'max-h-[74px] px-3 py-2'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className={`wf-micro inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                            mission.isShowdown
                              ? 'bg-[var(--highlight-soft)] text-[var(--highlight-text)]'
                              : 'bg-[var(--bg-panel)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {mission.order}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="wf-elastic-strike wf-title-item"
                              data-checked={isDone ? 'true' : 'false'}
                            >
                              {mission.missionType}
                            </span>
                            {mission.isShowdown && (
                              <span className="wf-chip wf-chip-highlight min-h-[20px] px-1.5 py-0 text-[11px]">
                                最终刺杀
                              </span>
                            )}
                          </div>

                          <p className="wf-body mt-0.5 flex items-center gap-1 truncate text-[var(--text-secondary)]">
                            <PlanetIcon name={mission.planet} />
                            <span className="truncate">
                              {mission.planet} · {mission.node}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* 下周预告（与本周 Boss 栏位完全同款样式：源力石在上、Boss 名在下，右侧垂直居中展示「下周」） */}
            {nextBoss && (
              <div
                title={`下周执刑官：${nextBoss.bossName}（${nextBoss.shardName}）`}
                className={`shrink-0 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] ${
                  isQuarterWidth
                    ? 'flex items-center justify-between gap-2 px-2.5 py-2'
                    : isNarrowWidth
                      ? 'flex flex-wrap items-center justify-between gap-2 px-3 py-2'
                      : 'flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5'
                }`}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex min-w-0 items-center">
                    <span
                      data-sem-tone={nextShardTone}
                      data-has-dot="true"
                      className="wf-badge wf-sem-badge max-w-full gap-1.5"
                    >
                      <span
                        aria-hidden="true"
                        className="wf-sem-dot h-1.5 w-1.5 shrink-0 rounded-full"
                      />
                      <span className="truncate">{nextBoss.shardName}</span>
                    </span>
                  </div>

                  <span
                    title={nextBoss.bossName}
                    className="wf-title-sub min-w-0 truncate text-[var(--text-primary)]"
                  >
                    {nextBoss.bossName}
                  </span>
                </div>

                <span className="wf-meta shrink-0 py-0.5 font-semibold text-[var(--text-secondary)]">
                  下周
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </CardShell>
  )
}
