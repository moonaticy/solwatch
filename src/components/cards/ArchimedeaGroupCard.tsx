import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Clock, RefreshCw, SlidersHorizontal } from 'lucide-react'
import {
  formatConciseModifierDesc,
  isHighRiskModifierEntry,
} from '../../data/archimedeaModifiers'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import { useWeeklyCheck } from '../../hooks/useWeeklyCheck'
import {
  COLLAPSED_STRIP_MAX_H,
  resolveAggregateSubGrid,
  type ArchimedeaSubId,
} from '../../store/defaultLayouts'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import type {
  ArchimedeaData,
  ArchimedeaMission,
  ArchimedeaModifier,
} from '../../types/endgame'
import { formatCountdown } from '../../utils/time'
import { GameIcon } from '../icons/GameIcon'
import { ModuleIconBox } from '../icons/ModuleIconBox'
import { DragGripHandle, DragReorderList } from '../ui/DragReorderList'
import { FlipSwitch } from '../ui/FlipSwitch'
import { FloatingTooltip } from '../ui/ModifierTooltip'
import { StripEditPopover } from '../ui/StripEditPopover'
import {
  CardResetSizeButton,
  ElasticCheckboxIndicator,
  HideModuleButton,
  QuickAddAlertButton,
  triggerElasticRowNudge,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface ArchimedeaGroupCardProps {
  nowMs: number
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

const WEEKLY_CHECK_ITEM_ID = 'completed'

interface ArchimedeaSubMeta {
  id: ArchimedeaSubId
  title: string
  locationLabel: string
  renderIcon: (size?: number) => ReactNode
}

const ARCHIMEDEA_SUB_META: Record<ArchimedeaSubId, ArchimedeaSubMeta> = {
  deep: {
    id: 'deep',
    title: '深层科研',
    locationLabel: '解剖圣所',
    renderIcon: (size = 15) => <GameIcon id="deep-archimedea" size={size} />,
  },
  temporal: {
    id: 'temporal',
    title: '时光科研',
    locationLabel: '霍瓦尼亚 1999',
    renderIcon: (size = 15) => (
      <GameIcon id="temporal-archimedea" size={size} />
    ),
  },
}

interface ClassifiedRisk {
  modifier: ArchimedeaModifier
  isEliteExclusive: boolean
}

function getModifierFullDescription(mod: ArchimedeaModifier): string {
  const desc = mod.description.trim()
  if (mod.isUnmapped) {
    return `词条暂未收录官中译名（原始 Key：${mod.id}）`
  }
  return desc.length > 0 ? desc : '暂无补充中文效果说明'
}

function countUnmappedModifiers(data: ArchimedeaData | null): number {
  if (!data) return 0
  let count = 0
  for (const mission of data.missions) {
    if (mission.deviation.isUnmapped) count += 1
    for (const risk of mission.eliteRisks) {
      if (risk.isUnmapped) count += 1
    }
  }
  for (const mod of data.personalModifiers) {
    if (mod.isUnmapped) count += 1
  }
  return count
}

/** 窄列标题栏精简周重置倒计时：超过 1 天显示 "X天HH时"，不足 1 天显示完整 HH:MM:SS */
function formatNarrowWeeklyCountdown(targetMs: number, nowMs: number): string {
  const totalSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000))
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  if (days > 0) {
    return `${days}天${String(hours).padStart(2, '0')}时`
  }
  return formatCountdown(targetMs, nowMs, { padHours: true })
}

/**
 * 固定展示完整精英视图，显式切分「普通风险」与「精英专属风险」：
 * 比对 normalRisks 集合精准标注精英专属风险（通常第 2 条），
 * 若二者数组重合且多于 1 条则安全回退为 idx > 0 判定。
 */
function classifyMissionRisks(mission: ArchimedeaMission): ClassifiedRisk[] {
  const normalIds = new Set(mission.normalRisks.map((r) => r.id))
  const hasDistinctNormal =
    normalIds.size > 0 &&
    mission.eliteRisks.some((r) => !normalIds.has(r.id))

  return mission.eliteRisks.map((modifier, idx) => ({
    modifier,
    isEliteExclusive: hasDistinctNormal ? !normalIds.has(modifier.id) : idx > 0,
  }))
}

/** 阶段风险变量胶囊（显式区分精英专属风险与高危拆配装词条） */
function RiskModifierChip({
  risk,
  compact = false,
  disabled = false,
}: {
  risk: ClassifiedRisk
  compact?: boolean
  disabled?: boolean
}) {
  const { modifier, isEliteExclusive } = risk
  const isHighRisk = isHighRiskModifierEntry(modifier)

  const badgeLabel = isEliteExclusive
    ? isHighRisk
      ? '精英风险 · 高危'
      : '精英风险'
    : isHighRisk
      ? '普通风险 · 高危'
      : '普通风险'

  const chipClass = isHighRisk
    ? 'wf-chip wf-chip-highlight hover:brightness-95 dark:hover:brightness-110'
    : 'wf-chip bg-[var(--bg-panel)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'

  return (
    <FloatingTooltip
      title={modifier.name}
      badge={badgeLabel}
      content={getModifierFullDescription(modifier)}
      disabled={disabled}
      openDelayMs={60}
      closeOnScroll
      ariaLabel={
        isEliteExclusive
          ? `精英 ${modifier.name}（${badgeLabel}）`
          : `${modifier.name}（${badgeLabel}）`
      }
      triggerClassName={`max-w-full cursor-pointer gap-1.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
        compact ? 'px-1.5' : ''
      } ${chipClass}`}
    >
      {isEliteExclusive ? (
        <span
          className={`wf-badge h-[16px] shrink-0 px-1.5 text-[10.5px] leading-none ${
            isHighRisk
              ? 'bg-[var(--highlight)]/20 text-[var(--highlight-text)]'
              : 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
          }`}
        >
          精英
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            isHighRisk ? 'bg-[var(--highlight)]' : 'bg-[var(--text-muted)]'
          }`}
        />
      )}
      <span className="truncate">{modifier.name}</span>
    </FloatingTooltip>
  )
}

/** 独立子科研面板（深层科研 · 解剖圣所 / 时光科研 · 霍瓦尼亚 1999） */
function ArchimedeaSubPanel({
  meta,
  data,
  isCompleted,
  toggleCompleted,
  isSingleRow,
  isSpaciousPanel,
  isShortH,
  isFullH,
  showMissionModifiers,
  showModifierSummary,
  showEditAffordance,
  effectiveEditMode,
}: {
  meta: ArchimedeaSubMeta
  data: ArchimedeaData | null
  isCompleted: boolean
  toggleCompleted: () => void
  isSingleRow: boolean
  isSpaciousPanel: boolean
  isShortH: boolean
  isFullH: boolean
  showMissionModifiers: boolean
  showModifierSummary: boolean
  showEditAffordance: boolean
  effectiveEditMode: boolean
}) {
  const scrollFadeRef = useScrollEdgeFade<HTMLDivElement>(isSingleRow)
  const completeBtnRef = useRef<HTMLButtonElement | null>(null)
  const missions = data?.missions ?? []
  const personalModifiers = data?.personalModifiers ?? []
  const showPersonalModifiers = !isShortH && personalModifiers.length > 0
  const showSummary = showModifierSummary && !isShortH
  // 展开态且开启直显说明时，个人负面效果采用紧凑单列让说明充分展读；收起说明或中矮态切换 2×2 省高
  const useSingleColumnPersonal = isFullH && showSummary

  const handleToggleCompleted = () => {
    toggleCompleted()
    triggerElasticRowNudge(completeBtnRef.current)
  }

  return (
    <div
      className={`flex min-w-0 flex-col rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5 ${
        isSingleRow ? 'h-full min-h-0 overflow-hidden' : ''
      }`}
    >
      {/* 精简子栏顶栏：左侧「图标 + 标题」，右侧「打卡弹性勾选框」 */}
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2 overflow-x-hidden">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-chip)] bg-[var(--bg-card)] text-[var(--accent)]">
            {meta.renderIcon(15)}
          </span>
          <h3
            title={`${meta.title} · ${meta.locationLabel}`}
            className="wf-title-sub shrink-0 whitespace-nowrap text-[var(--text-primary)]"
          >
            {meta.title}
          </h3>
        </div>

        <div
          className="flex shrink-0 items-center"
          data-no-drag={showEditAffordance ? undefined : 'true'}
        >
          <button
            ref={completeBtnRef}
            type="button"
            disabled={showEditAffordance}
            aria-pressed={isCompleted}
            aria-label={
              isCompleted
                ? `已完成（取消${meta.title}本周完成标记）`
                : `打卡（标记${meta.title}本周已完成）`
            }
            title={
              isCompleted ? '本周已完成（点击取消）' : '点击标记本周已完成'
            }
            onClick={handleToggleCompleted}
            className={`inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
              isCompleted
                ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ElasticCheckboxIndicator checked={isCompleted} decorative />
            {isSpaciousPanel && (
              <span className="wf-meta pr-0.5 font-semibold">
                {isCompleted ? '已完成' : '打卡'}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 子模块内容区（justify-start 紧排，消除底部大片留白并保持双栏自然齐平） */}
      {!data || missions.length === 0 ? (
        <div className="wf-body flex flex-1 items-center justify-center rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]/60 py-6 text-center text-[var(--text-secondary)]">
          暂无本周{meta.title}数据
        </div>
      ) : (
        <div
          ref={scrollFadeRef}
          className={`flex flex-col justify-start overflow-x-hidden transition-opacity duration-200 ${
            isCompleted ? 'opacity-60' : 'opacity-100'
          } ${
            isSingleRow
              ? 'wf-scroll-area wf-scroll-fade min-h-0 flex-1 overflow-y-auto pr-0.5'
              : ''
          } ${isShortH ? 'gap-1.5' : 'gap-2.5'}`}
        >
          {/* 3 阶段任务列表（rounded-[var(--radius-item)] + --border-hairline） */}
          <div className={isShortH ? 'space-y-1.5' : 'space-y-2'}>
            {missions.map((mission) => {
              const risks = classifyMissionRisks(mission)
              const isDeviationHighRisk = isHighRiskModifierEntry(
                mission.deviation,
              )
              const conciseDeviation = formatConciseModifierDesc(
                mission.deviation.description,
              )

              return (
                <div
                  key={mission.stageIndex}
                  className={`overflow-x-hidden rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-item)] transition-colors hover:border-[var(--accent-border)] ${
                    isShortH ? 'px-2.5 py-1.5' : 'px-2.5 py-2'
                  }`}
                >
                  {/* 顶部行：阶段标 + 任务类型 + 任务偏差（左附克制 2.5px --highlight 细竖线） + 派系弱标 */}
                  <div className="flex min-w-0 items-center justify-between gap-2 overflow-x-hidden">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-hidden">
                      <span className="wf-micro inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
                        {mission.stageIndex}
                      </span>
                      <span className="wf-title-item shrink-0 whitespace-nowrap text-[var(--text-primary)]">
                        {mission.missionType}
                      </span>

                      {showMissionModifiers && (
                        <div className="ml-0.5 flex min-w-0 items-center border-l-[2.5px] border-l-[var(--highlight)] pl-2">
                          <FloatingTooltip
                            title={mission.deviation.name}
                            badge={
                              isDeviationHighRisk
                                ? '任务偏差 · 高危'
                                : '任务偏差'
                            }
                            content={getModifierFullDescription(
                              mission.deviation,
                            )}
                            disabled={effectiveEditMode}
                            openDelayMs={60}
                            closeOnScroll
                            ariaLabel={`任务偏差：${mission.deviation.name}`}
                            triggerClassName={`max-w-full cursor-pointer gap-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                              isDeviationHighRisk
                                ? 'wf-chip wf-chip-highlight hover:brightness-95 dark:hover:brightness-110'
                                : 'wf-chip bg-[var(--bg-panel)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
                            }`}
                          >
                            <span className="truncate font-semibold">
                              {mission.deviation.name}
                            </span>
                          </FloatingTooltip>
                        </div>
                      )}
                    </div>

                    <span className="wf-meta-tag shrink-0 rounded-[var(--radius-chip)] bg-[var(--bg-panel)] px-1.5 py-0.5">
                      {mission.faction}
                    </span>
                  </div>

                  {/* 偏差直显完整精简说明 */}
                  {showMissionModifiers && showSummary && conciseDeviation && (
                    <p
                      title={conciseDeviation}
                      className="mt-1 pl-[26px] text-[12px] leading-[1.35] text-[var(--text-secondary)]"
                    >
                      {conciseDeviation}
                    </p>
                  )}

                  {/* 风险变量行（显式区分普通风险与精英专属风险，高危项温和提亮） */}
                  {showMissionModifiers && risks.length > 0 && (
                    <div
                      className={`flex flex-wrap items-center gap-1.5 overflow-x-hidden ${
                        isShortH ? 'mt-1' : 'mt-1.5'
                      }`}
                    >
                      {risks.map((risk) => (
                        <RiskModifierChip
                          key={`${risk.modifier.id}-${risk.isEliteExclusive ? 'e' : 'n'}`}
                          risk={risk}
                          compact={isShortH}
                          disabled={effectiveEditMode}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* 底部 4 条个人负面效果（纯净静态展示，无悬停浮层与点击豁免） */}
          {showPersonalModifiers && (
            <div className="shrink-0 overflow-x-hidden border-t border-[var(--border-hairline)] pt-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2 overflow-x-hidden">
                <span className="wf-body font-bold text-[var(--text-primary)]">
                  个人负面效果
                </span>
              </div>

              <div
                className={
                  useSingleColumnPersonal
                    ? 'space-y-1.5 overflow-x-hidden'
                    : 'grid grid-cols-2 gap-1.5 overflow-x-hidden'
                }
              >
                {personalModifiers.map((mod) => {
                  const isHighRisk = isHighRiskModifierEntry(mod)
                  const conciseDesc = formatConciseModifierDesc(mod.description)

                  return (
                    <div
                      key={mod.id}
                      title={
                        mod.isUnmapped
                          ? `词条暂未收录官中译名（原始 Key：${mod.id}）`
                          : undefined
                      }
                      className={`flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-item)] border px-2.5 py-1.5 ${
                        isHighRisk
                          ? 'border-[var(--border-hairline)] bg-[color-mix(in_srgb,var(--highlight)_6%,var(--bg-item))]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-item)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center justify-between gap-1.5">
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              isHighRisk
                                ? 'bg-[var(--highlight)]'
                                : 'bg-[var(--text-secondary)]'
                            }`}
                          />
                          <span
                            className={`truncate text-[13px] font-semibold leading-[1.35] ${
                              isHighRisk
                                ? 'text-[var(--highlight-text)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {mod.name}
                          </span>
                        </div>

                        {isHighRisk && (
                          <span className="wf-chip wf-chip-highlight min-h-[18px] shrink-0 px-1.5 py-0 text-[11px] font-semibold">
                            高危
                          </span>
                        )}
                      </div>

                      {showSummary && conciseDesc && (
                        <p className="mt-0.5 text-[12px] leading-[1.35] text-[var(--text-secondary)]">
                          {conciseDesc}
                        </p>
                      )}

                      {showSummary && !conciseDesc && mod.isUnmapped && (
                        <p className="mt-0.5 text-[12px] leading-[1.35] text-[var(--text-muted)]">
                          暂未收录官中译名（原始 Key：{mod.id}）
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function ArchimedeaGroupCard({
  nowMs,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: ArchimedeaGroupCardProps) {
  const {
    gridW,
    gridH,
    pixelHeight,
    widthTier,
    heightTier,
    isRowAlignBrowse,
    hasPinnedRowHeight,
    isFixedGridHeight,
    isSizeModified,
    onResetSize,
  } = useCardLayout()

  const archimedeaData = useEndgameDataStore((s) => s.archimedea)
  const isLoading = useEndgameDataStore((s) => s.isInitialLoading)
  const error = useEndgameDataStore(
    (s) => s.worldStateError ?? s.parseErrors.archimedea,
  )

  const groupConfig = useLayoutStore((s) => s.archimedeaGroupConfig)
  const setArchimedeaOrder = useLayoutStore((s) => s.setArchimedeaOrder)
  const setArchimedeaSubVisible = useLayoutStore(
    (s) => s.setArchimedeaSubVisible,
  )

  const archimedeaConfig = useLayoutStore((s) => s.archimedeaConfig)
  const setArchimedeaShowModifierSummary = useLayoutStore(
    (s) => s.setArchimedeaShowModifierSummary,
  )
  const setArchimedeaAutoCollapseWhenDone = useLayoutStore(
    (s) => s.setArchimedeaAutoCollapseWhenDone,
  )
  const syncArchimedeaHeight = useLayoutStore((s) => s.syncArchimedeaHeight)

  const setCardVisible = useLayoutStore((s) => s.setCardVisible)
  const globalEditMode = useLayoutStore((s) => s.isEditMode)
  const hideCardEditButtons = useLayoutStore((s) => s.hideCardEditButtons)
  const isSettingsOpen = useLayoutStore((s) => s.isSettingsOpen)

  // 严格沿用原 useWeeklyCheck 命名空间键名，与「周常催办」100% 同步且平滑保留既有打卡记录
  const deepCheck = useWeeklyCheck({
    namespace: 'deep-archimedea',
    nowMs,
  })
  const temporalCheck = useWeeklyCheck({
    namespace: 'temporal-archimedea',
    nowMs,
  })

  const isDeepDone = deepCheck.isChecked(WEEKLY_CHECK_ITEM_ID)
  const isTemporalDone = temporalCheck.isChecked(WEEKLY_CHECK_ITEM_ID)
  const allDone = isDeepDone && isTemporalDone

  // 严格锁定北京时间每周一 08:00 (UTC+8) 统一重置倒计时
  const resetTargetMs = deepCheck.nextResetMs
  const countdownText = formatCountdown(resetTargetMs, nowMs, {
    padHours: true,
  })
  const compactCountdown = formatNarrowWeeklyCountdown(resetTargetMs, nowMs)

  const effectiveEditMode = isEditMode || globalEditMode
  const showEditAffordance = isEditMode && isGridMode
  const canShowStripEdit = !effectiveEditMode && !hideCardEditButtons

  // M12.5 周常全清「三拍静谧收口」：对勾弹起 -> 删除线划过 -> 约 190ms 静停确认 -> 柔和收口；中途取消勾选立即中止
  const [settledAllDone, setSettledAllDone] = useState<boolean>(allDone)
  const collapseDelayTimerRef = useRef<number | null>(null)
  const prevRawAllDoneRef = useRef<boolean>(allDone)

  useEffect(() => {
    if (collapseDelayTimerRef.current !== null) {
      window.clearTimeout(collapseDelayTimerRef.current)
      collapseDelayTimerRef.current = null
    }

    const wasDone = prevRawAllDoneRef.current
    prevRawAllDoneRef.current = allDone

    // 未全清时立即解除收缩态（可中断护栏）
    if (!allDone) {
      setSettledAllDone(false)
      return
    }

    // 仅在「未全清 -> 全清」且开启自动收缩的交互瞬间插入三拍确认窗口
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (
      !wasDone &&
      archimedeaConfig.autoCollapseWhenDone &&
      !effectiveEditMode &&
      !reducedMotion
    ) {
      collapseDelayTimerRef.current = window.setTimeout(() => {
        collapseDelayTimerRef.current = null
        setSettledAllDone(true)
      }, 480)
    } else {
      setSettledAllDone(true)
    }

    return () => {
      if (collapseDelayTimerRef.current !== null) {
        window.clearTimeout(collapseDelayTimerRef.current)
        collapseDelayTimerRef.current = null
      }
    }
  }, [allDone, archimedeaConfig.autoCollapseWhenDone, effectiveEditMode])

  // 全清自动收缩联动（仅在完成态变更、开关开启或首屏已全清时同步，绝不与用户编辑态手调高度打架）
  const prevSyncStateRef = useRef<{
    allDone: boolean
    autoCollapse: boolean
    initialized: boolean
  }>({
    allDone: settledAllDone,
    autoCollapse: archimedeaConfig.autoCollapseWhenDone,
    initialized: false,
  })

  useEffect(() => {
    if (effectiveEditMode) return
    const prev = prevSyncStateRef.current
    const autoCollapse = archimedeaConfig.autoCollapseWhenDone

    if (!prev.initialized) {
      prevSyncStateRef.current = {
        allDone: settledAllDone,
        autoCollapse,
        initialized: true,
      }
      if (autoCollapse && settledAllDone) {
        syncArchimedeaHeight(true)
      }
      return
    }

    const allDoneChanged = prev.allDone !== settledAllDone
    const autoCollapseTurnedOn = !prev.autoCollapse && autoCollapse

    prevSyncStateRef.current = {
      allDone: settledAllDone,
      autoCollapse,
      initialized: true,
    }

    if (autoCollapse && (allDoneChanged || autoCollapseTurnedOn)) {
      syncArchimedeaHeight(settledAllDone)
    }
  }, [
    settledAllDone,
    archimedeaConfig.autoCollapseWhenDone,
    effectiveEditMode,
    syncArchimedeaHeight,
  ])

  const hiddenSet = useMemo(
    () => new Set(groupConfig.hidden),
    [groupConfig.hidden],
  )
  const visibleSubs = useMemo(
    () => groupConfig.order.filter((id) => !hiddenSet.has(id)),
    [groupConfig.order, hiddenSet],
  )

  const { cols, subSpan } = resolveAggregateSubGrid(
    'two',
    gridW,
    visibleSubs.length,
    isGridMode,
  )

  const isSingleRow = isFixedGridHeight && visibleSubs.length <= cols

  // 基于真实 gridH / pixelHeight 的精细形态梯度（同行对齐浏览态经三拍静谧收口后自动收矮为极简条；定高行/自由拼图态 <= COLLAPSED_STRIP_MAX_H 或 pixelHeight <= 150px 切入极简收缩条）
  const isStripMode =
    isRowAlignBrowse && !hasPinnedRowHeight
      ? archimedeaConfig.autoCollapseWhenDone && settledAllDone
      : isGridMode && (gridH <= COLLAPSED_STRIP_MAX_H || heightTier === 's')
  const isShortH = isFixedGridHeight && !isStripMode && pixelHeight <= 320
  const isMediumH =
    isFixedGridHeight && pixelHeight > 320 && pixelHeight < 560
  const isFullH = !isFixedGridHeight || pixelHeight >= 560

  const stripEditBtnRef = useRef<HTMLButtonElement | null>(null)
  const [stripEditOpen, setStripEditOpen] = useState<boolean>(false)

  useEffect(() => {
    if (!canShowStripEdit || isSettingsOpen || !isStripMode) {
      setStripEditOpen(false)
    }
  }, [canShowStripEdit, isSettingsOpen, isStripMode])

  const getSubState = (subId: ArchimedeaSubId) => {
    const isDeep = subId === 'deep'
    const check = isDeep ? deepCheck : temporalCheck
    const data: ArchimedeaData | null = isDeep
      ? archimedeaData.deep
      : archimedeaData.temporal

    return {
      meta: ARCHIMEDEA_SUB_META[subId],
      data,
      isCompleted: check.isChecked(WEEKLY_CHECK_ITEM_ID),
      toggleCompleted: () => check.toggle(WEEKLY_CHECK_ITEM_ID),
      setCompleted: (checked: boolean) =>
        check.setChecked(WEEKLY_CHECK_ITEM_ID, checked),
    }
  }

  const renderEditPopoverBody = (close: () => void) => (
    <div className="space-y-3">
      {/* 展示与自动收缩核心开关 */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
          <span className="wf-body font-semibold text-[var(--text-primary)]">
            直显词条说明
          </span>
          <FlipSwitch
            size="sm"
            checked={archimedeaConfig.showModifierSummary}
            onChange={setArchimedeaShowModifierSummary}
            ariaLabel="切换在任务偏差与个人负面效果下方直显精简说明"
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
          <span className="wf-body font-semibold text-[var(--text-primary)]">
            完成后自动收缩
          </span>
          <FlipSwitch
            size="sm"
            checked={archimedeaConfig.autoCollapseWhenDone}
            onChange={setArchimedeaAutoCollapseWhenDone}
            ariaLabel="切换深层与时光科研全部完成后自动收缩卡片高度"
          />
        </div>
      </div>

      {/* 子模块排序与显隐（保护至少保留 1 个开启） */}
      <div className="border-t border-[var(--border-hairline)] pt-2.5">
        <DragReorderList<ArchimedeaSubId>
          items={groupConfig.order}
          getItemKey={(id) => id}
          onReorder={setArchimedeaOrder}
          className="space-y-1.5"
          itemClassName="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1.5"
          renderItem={(subId, { isDragging, dragHandleProps }) => {
            const meta = ARCHIMEDEA_SUB_META[subId]
            const isVisible = !hiddenSet.has(subId)
            const isLastVisible = isVisible && visibleSubs.length <= 1

            return (
              <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <DragGripHandle
                    dragHandleProps={dragHandleProps}
                    isDragging={isDragging}
                  />
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[var(--radius-chip)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    {meta.renderIcon(13)}
                  </span>
                  <span
                    className={`wf-body shrink-0 whitespace-nowrap font-semibold ${
                      isVisible
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {meta.title}
                  </span>
                </div>

                <FlipSwitch
                  size="sm"
                  checked={isVisible}
                  disabled={isLastVisible}
                  onChange={(checked) =>
                    setArchimedeaSubVisible(subId, checked)
                  }
                  ariaLabel={`切换${meta.title}显示状态`}
                />
              </div>
            )
          }}
        />
      </div>

      {/* 两个科研的本周完成状态快捷开关 */}
      <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5">
        {groupConfig.order.map((subId) => {
          const sub = getSubState(subId)
          return (
            <div
              key={subId}
              className="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="text-[var(--accent)]">
                  {sub.meta.renderIcon(14)}
                </span>
                <span className="wf-body shrink-0 whitespace-nowrap font-semibold text-[var(--text-primary)]">
                  {sub.meta.title}已完成
                </span>
              </div>

              <FlipSwitch
                size="sm"
                checked={sub.isCompleted}
                onChange={sub.setCompleted}
                ariaLabel={`切换${sub.meta.title}本周完成状态`}
              />
            </div>
          )
        })}
      </div>

      <QuickAddAlertButton
        preset={{
          category: 'weeklyTodo',
          weeklyTargets: ['deepArchimedea', 'temporalArchimedea'],
        }}
        onBeforeOpen={close}
      />

      <HideModuleButton
        onHide={() => {
          close()
          setCardVisible('archimedea', false)
        }}
      />
    </div>
  )

  const hasAnyData = Boolean(archimedeaData.deep || archimedeaData.temporal)
  const unmappedCount = useMemo(
    () =>
      countUnmappedModifiers(archimedeaData.deep) +
      countUnmappedModifiers(archimedeaData.temporal),
    [archimedeaData.deep, archimedeaData.temporal],
  )

  // ==================== 极简已清收缩态（h <= 5，如全清自动收缩 h = 4 即 112px） ====================
  if (isStripMode) {
    const allVisibleCompleted = visibleSubs.every(
      (subId) => getSubState(subId).isCompleted,
    )
    const showButtonLabel = gridW >= 8 || visibleSubs.length === 1

    return (
      <section
        className={`relative flex h-full min-h-0 flex-col justify-between overflow-clip rounded-[var(--radius-card)] px-4 py-3 transition-colors ${
          allVisibleCompleted
            ? 'bg-[color-mix(in_srgb,var(--accent)_4%,var(--bg-card))]'
            : 'bg-[var(--bg-card)]'
        } ${
          showEditAffordance
            ? 'wf-card-editable cursor-grab select-none border border-[var(--border-strong)] shadow-[var(--shadow-card)] active:cursor-grabbing'
            : allVisibleCompleted
              ? 'border border-[var(--accent-border)] shadow-[var(--shadow-card)]'
              : 'border border-[var(--border-subtle)] shadow-[var(--shadow-card)]'
        }`}
      >
        <div className="relative z-10 flex shrink-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <ModuleIconBox iconId="module-archimedea" size="strip" />
            <h2
              title="科研"
              className="wf-title-card shrink-0 whitespace-nowrap text-[var(--text-primary)]"
            >
              科研
            </h2>
            {showEditAffordance && isSizeModified && onResetSize && (
              <CardResetSizeButton
                widthTier={widthTier}
                onReset={onResetSize}
                className="wf-edit-pill-in"
              />
            )}
            {allVisibleCompleted && gridW >= 8 && (
              <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)]">
                本周全清
              </span>
            )}
          </div>

          <div
            className={`flex shrink-0 items-center gap-1.5 ${
              showEditAffordance ? 'pointer-events-none select-none' : ''
            }`}
            data-no-drag={showEditAffordance ? undefined : 'true'}
          >
            <span
              title={`每周北京时间周一 08:00 重置（剩余 ${countdownText}）`}
              className="wf-header-timer"
            >
              <Clock
                className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                aria-hidden="true"
              />
              <span>{gridW <= 4 ? compactCountdown : countdownText}</span>
            </span>

            {canShowStripEdit ? (
              <button
                ref={stripEditBtnRef}
                type="button"
                onClick={() => setStripEditOpen((prev) => !prev)}
                aria-expanded={stripEditOpen}
                aria-label="科研卡片设置"
                title="科研设置"
                className={`inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-item)] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                  stripEditOpen
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent-ring)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>
            ) : (
              !hideCardEditButtons && (
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] opacity-45"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </span>
              )
            )}
          </div>
        </div>

        <div
          className={`relative z-10 mt-1.5 grid min-h-0 flex-1 gap-2 ${
            visibleSubs.length === 2 ? 'grid-cols-2' : 'grid-cols-1'
          } ${showEditAffordance ? 'pointer-events-none select-none' : ''}`}
          data-no-drag={showEditAffordance ? undefined : 'true'}
        >
          {visibleSubs.map((subId) => {
            const sub = getSubState(subId)
            return (
              <button
                key={subId}
                type="button"
                disabled={showEditAffordance}
                aria-pressed={sub.isCompleted}
                aria-label={`${sub.meta.title}本周打卡，当前${sub.isCompleted ? '已完成' : '未完成'}`}
                onClick={sub.toggleCompleted}
                className={`flex min-w-0 cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-[var(--radius-panel)] border px-3 py-1.5 text-left transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                  sub.isCompleted
                    ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_7%,var(--bg-panel))]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-hover)]'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-chip)] transition-colors ${
                      sub.isCompleted
                        ? 'bg-[var(--accent-soft-hover)] text-[var(--accent)]'
                        : 'bg-[var(--bg-card)] text-[var(--accent)]'
                    }`}
                  >
                    {sub.meta.renderIcon(15)}
                  </span>
                  <span className="wf-title-sub shrink-0 whitespace-nowrap text-[var(--text-primary)]">
                    {sub.meta.title}
                  </span>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1.5">
                  <ElasticCheckboxIndicator
                    checked={sub.isCompleted}
                    decorative
                  />
                  {showButtonLabel && (
                    <span
                      className={`wf-meta font-semibold ${
                        sub.isCompleted
                          ? 'text-[var(--accent-text)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {sub.isCompleted ? '已完成' : '本周打卡'}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>

        {canShowStripEdit && stripEditOpen && (
          <StripEditPopover
            anchorEl={stripEditBtnRef.current}
            title="科研设置"
            widthClassName="w-[min(19rem,calc(100vw-24px))]"
            fallbackWidth={288}
            fallbackHeight={260}
            onClose={() => setStripEditOpen(false)}
          >
            {renderEditPopoverBody(() => setStripEditOpen(false))}
          </StripEditPopover>
        )}
      </section>
    )
  }

  // ==================== 标准 / 展开聚合科研卡片 ====================
  // 当所有当期词条均已 100% 命中官中（缺 0 词条）时保持顶栏静默，仅在出现未收录词条时高亮提示重试
  const showOracleHint = hasAnyData && unmappedCount > 0

  const headerRight = (
    <div className="flex items-center gap-1.5">
      {showOracleHint && (
        <button
          type="button"
          data-no-drag="true"
          onClick={onRetry}
          title={`远端科研词典暂未补全，${unmappedCount} 项未收录词条展示原始 Key，点击重试`}
          className="wf-status-warning-pill wf-micro inline-flex h-[22px] shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 font-semibold transition"
        >
          <RefreshCw className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          <span>{`缺 ${unmappedCount} 词条`}</span>
        </button>
      )}
      <span
        title={`每周北京时间周一 08:00 重置（剩余 ${countdownText}）`}
        className="wf-header-timer"
      >
        <Clock
          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
          aria-hidden="true"
        />
        <span>{gridW <= 4 ? compactCountdown : countdownText}</span>
      </span>
    </div>
  )

  const isSpaciousPanel = !isGridMode || subSpan >= 5
  const showMissionModifiers =
    isFullH || isMediumH || (isShortH && isSpaciousPanel)

  return (
    <CardShell
      title="科研"
      iconId="module-archimedea"
      headerRight={headerRight}
      bodyClassName={
        isSingleRow
          ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
          : undefined
      }
      editConfig={{
        label: '科研子模块、词条说明与自动收缩设置',
        popoverTitle: '科研设置',
        renderPopover: ({ close }) => renderEditPopoverBody(close),
      }}
      isLoading={isLoading && !hasAnyData}
      error={!hasAnyData ? error : null}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
    >
      <div
        className={`grid gap-3 ${cols === 2 ? 'grid-cols-2' : 'grid-cols-1'} ${
          isSingleRow ? 'min-h-0 flex-1 grid-rows-[minmax(0,1fr)]' : ''
        }`}
      >
        {visibleSubs.map((subId) => {
          const sub = getSubState(subId)
          return (
            <ArchimedeaSubPanel
              key={subId}
              meta={sub.meta}
              data={sub.data}
              isCompleted={sub.isCompleted}
              toggleCompleted={sub.toggleCompleted}
              isSingleRow={isSingleRow}
              isSpaciousPanel={isSpaciousPanel}
              isShortH={isShortH}
              isFullH={isFullH}
              showMissionModifiers={showMissionModifiers}
              showModifierSummary={archimedeaConfig.showModifierSummary}
              showEditAffordance={showEditAffordance}
              effectiveEditMode={effectiveEditMode}
            />
          )
        })}
      </div>
    </CardShell>
  )
}
