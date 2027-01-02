import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  CalendarClock,
  Check,
  Fish,
  PawPrint,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react'
import {
  getDuviriMoodByLabel,
  getNextDuviriMood,
  getWorldCycleEcologyPhase,
  isEcologyWorldId,
  resolveCycleKeyFromStateLabel,
  resolveEcologyTerm,
  type DuviriMoodInfo,
  type EcologyCycleKey,
} from '../../data/worldCycleEcology'
import {
  getStoredZhDict,
  subscribeZhDictLoaded,
  type ZhDictMap,
} from '../../services/api/staticCache'
import type {
  CycleTone,
  OpenWorldCycleItem,
  OpenWorldId,
} from '../../services/parsers/types'
import {
  DEFAULT_OPEN_WORLD_ORDER,
  OPEN_WORLD_META_LIST,
} from '../../store/defaultLayouts'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import {
  MS_PER_MINUTE,
  formatBeijingHourMinute,
  formatCountdown,
} from '../../utils/time'
import { DragGripHandle, DragReorderList } from '../ui/DragReorderList'
import { FlipSwitch } from '../ui/FlipSwitch'
import { FloatingTooltip } from '../ui/ModifierTooltip'
import { WorldEcologyPopover } from '../ui/WorldEcologyPopover'

const LazyDuviriMoodsModal = lazy(() =>
  import('../ui/DuviriMoodsModal').then((m) => ({
    default: m.DuviriMoodsModal,
  })),
)
import { HideModuleButton, QuickAddAlertButton } from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface OpenWorldsCardProps {
  items: OpenWorldCycleItem[]
  nowMs: number
  isLoading: boolean
  error: string | null
  cetusSyncError: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

/* 开放世界周期语义色统一经由 data-sem-tone + .wf-sem-badge / .wf-sem-bar 驱动，与虚空裂缝 6 纪元同源 */

const ECOLOGY_CYCLE_TONE_MAP: Record<EcologyCycleKey, CycleTone> = {
  day: 'gold',
  night: 'steel',
  warm: 'gold',
  cold: 'steel',
  fass: 'crimson',
  vome: 'steel',
}

const WORLD_LABEL_MAP: Record<OpenWorldId, string> = OPEN_WORLD_META_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item.label
    return acc
  },
  {} as Record<OpenWorldId, string>,
)

const ZARIMAN_CYCLE_FALLBACK_MS = 150 * MS_PER_MINUTE
const URGENT_SWITCH_THRESHOLD_MS = 5 * MS_PER_MINUTE

function isUrgentSwitch(
  expiryMs: number | null,
  nowMs: number,
  isReady: boolean,
): boolean {
  if (!isReady || expiryMs === null) return false
  const remaining = expiryMs - nowMs
  return remaining > 0 && remaining < URGENT_SWITCH_THRESHOLD_MS
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

type InlineWorldGroup =
  | { kind: 'ecology'; item: OpenWorldCycleItem }
  | { kind: 'compactRun'; items: OpenWorldCycleItem[] }

/**
 * 将可见世界条目分组：
 * - 生态平原项（夜灵平野 / 奥布山谷 / 魔胎之境）各自独占整行；
 * - 连续轻量项（双衍王境 / 扎里曼）归入同一 2:1 横排容器（双衍王境占 2/3、扎里曼占 1/3；落单自动撑满）。
 */
function groupInlineWorldItems(
  items: readonly OpenWorldCycleItem[],
): InlineWorldGroup[] {
  const groups: InlineWorldGroup[] = []
  let i = 0
  while (i < items.length) {
    if (isEcologyWorldId(items[i].id)) {
      groups.push({ kind: 'ecology', item: items[i] })
      i += 1
      continue
    }
    const run: OpenWorldCycleItem[] = []
    while (i < items.length && !isEcologyWorldId(items[i].id)) {
      run.push(items[i])
      i += 1
    }
    groups.push({ kind: 'compactRun', items: run })
  }
  return groups
}

function renderDuviriIslandBadges(mood: DuviriMoodInfo) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className={`wf-chip gap-1 ${
          mood.hasKullervoHold
            ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
            : 'bg-[var(--bg-card)]/80 text-[var(--text-muted)]'
        }`}
      >
        {mood.hasKullervoHold ? (
          <Check className="h-3 w-3 shrink-0 stroke-[2.5]" aria-hidden="true" />
        ) : (
          <X className="h-3 w-3 shrink-0 opacity-65" aria-hidden="true" />
        )}
        <span>Kullervo 牢狱</span>
      </span>

      <span
        className={`wf-chip gap-1 ${
          mood.hasArcharbor
            ? 'bg-[var(--highlight-soft)] font-semibold text-[var(--highlight-text)]'
            : 'bg-[var(--bg-card)]/80 text-[var(--text-muted)]'
        }`}
      >
        {mood.hasArcharbor ? (
          <Check className="h-3 w-3 shrink-0 stroke-[2.5]" aria-hidden="true" />
        ) : (
          <X className="h-3 w-3 shrink-0 opacity-65" aria-hidden="true" />
        )}
        <span>言路书院</span>
      </span>
    </div>
  )
}

export function OpenWorldsCard({
  items,
  nowMs,
  isLoading,
  error,
  cetusSyncError,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: OpenWorldsCardProps) {
  const { widthTier, heightTier } = useCardLayout()
  const isNarrowWidth =
    isGridMode &&
    (widthTier === 'micro' ||
      widthTier === 'quarter' ||
      widthTier === 'compact')
  const isCompactHeight = isGridMode && (heightTier === 's' || heightTier === 'm')
  const isSpaciousHeight = !isGridMode || heightTier === 'l' || heightTier === 'xl'

  const zarimanData = useEndgameDataStore((s) => s.areaBounties.zariman)

  const openWorldVisibility = useLayoutStore((s) => s.openWorldVisibility)
  const openWorldOrder = useLayoutStore((s) => s.openWorldOrder)
  const openWorldShowEcology = useLayoutStore((s) => s.openWorldShowEcology)
  const toggleOpenWorldVisible = useLayoutStore(
    (s) => s.toggleOpenWorldVisible,
  )
  const setOpenWorldOrder = useLayoutStore((s) => s.setOpenWorldOrder)
  const setOpenWorldShowEcology = useLayoutStore(
    (s) => s.setOpenWorldShowEcology,
  )
  const showAllOpenWorlds = useLayoutStore((s) => s.showAllOpenWorlds)
  const resetOpenWorldPrefs = useLayoutStore((s) => s.resetOpenWorldPrefs)
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)
  const disablePopover = isEditMode && isGridMode

  const [zhDict, setZhDict] = useState<ZhDictMap | null>(() => getStoredZhDict())
  const [previewMap, setPreviewMap] = useState<
    Partial<Record<OpenWorldId, boolean>>
  >({})
  const [isDuviriModalOpen, setIsDuviriModalOpen] = useState<boolean>(false)
  const [hasOpenedDuviriModal, setHasOpenedDuviriModal] =
    useState<boolean>(false)

  // M12.5 周期换档「单拍呼吸环」：仅在实际周期跨点切换瞬间触发一次（首屏与预览切换不触发）
  const prevCycleLabelsRef = useRef<Partial<Record<OpenWorldId, string>>>({})
  const [shiftedWorlds, setShiftedWorlds] = useState<
    Partial<Record<OpenWorldId, number>>
  >({})

  useEffect(() => {
    const timers: number[] = []
    const nextShifted: Partial<Record<OpenWorldId, number>> = {}
    let hasAnyShift = false

    for (const item of items) {
      if (!item.isReady || !item.stateLabel) continue
      const prev = prevCycleLabelsRef.current[item.id]
      if (prev !== undefined && prev !== item.stateLabel) {
        nextShifted[item.id] = Date.now()
        hasAnyShift = true
      }
      prevCycleLabelsRef.current[item.id] = item.stateLabel
    }

    if (hasAnyShift) {
      setShiftedWorlds((cur) => ({ ...cur, ...nextShifted }))
      const shiftedIds = Object.keys(nextShifted) as OpenWorldId[]
      const timerId = window.setTimeout(() => {
        setShiftedWorlds((cur) => {
          const next = { ...cur }
          for (const id of shiftedIds) {
            delete next[id]
          }
          return next
        })
      }, 620)
      timers.push(timerId)
    }

    return () => {
      for (const id of timers) window.clearTimeout(id)
    }
  }, [items])

  useEffect(() => {
    if (isDuviriModalOpen && !hasOpenedDuviriModal) {
      setHasOpenedDuviriModal(true)
    }
  }, [isDuviriModalOpen, hasOpenedDuviriModal])

  useEffect(() => {
    return subscribeZhDictLoaded((dict) => {
      setZhDict(dict)
    })
  }, [])

  const toggleWorldPreview = (worldId: OpenWorldId) => {
    setPreviewMap((prev) => ({
      ...prev,
      [worldId]: !prev[worldId],
    }))
  }

  // 合成 5 项世界状态数据（4 个开放世界实时周期 + 扎里曼当前占领派系）
  const zarimanItem = useMemo<OpenWorldCycleItem>(() => {
    const activeFaction = zarimanData.activeFaction
    const expiryMs = zarimanData.expiryMs
    const activationMs = zarimanData.activationMs
    const isReady = Boolean(activeFaction && expiryMs !== null)

    let progressPercent = 0
    if (isReady && expiryMs !== null) {
      if (activationMs !== null && expiryMs > activationMs) {
        progressPercent = clampPercent(
          ((nowMs - activationMs) / (expiryMs - activationMs)) * 100,
        )
      } else {
        const remaining = Math.max(0, expiryMs - nowMs)
        progressPercent = clampPercent(
          ((ZARIMAN_CYCLE_FALLBACK_MS - remaining) / ZARIMAN_CYCLE_FALLBACK_MS) *
            100,
        )
      }
    }

    const tone: CycleTone =
      activeFaction === 'Grineer'
        ? 'crimson'
        : activeFaction === 'Corpus'
          ? 'steel'
          : 'slate'
    const nextStateLabel =
      activeFaction === 'Grineer'
        ? 'Corpus'
        : activeFaction === 'Corpus'
          ? 'Grineer'
          : '--'

    return {
      id: 'zariman',
      name: '扎里曼',
      regionLabel: '扎里曼',
      stateLabel: activeFaction ?? '等待同步',
      nextStateLabel,
      tone,
      expiryMs,
      progressPercent,
      isReady,
    }
  }, [zarimanData, nowMs])

  // 主页严格按 openWorldOrder 顺序渲染已勾选的 5 项世界状态
  const visibleItems = useMemo(() => {
    const itemMap = new Map<OpenWorldId, OpenWorldCycleItem>(
      items.map((item) => [item.id, item]),
    )
    itemMap.set('zariman', zarimanItem)
    return openWorldOrder
      .filter((id) => openWorldVisibility[id])
      .map((id) => itemMap.get(id))
      .filter((item): item is OpenWorldCycleItem => Boolean(item))
  }, [items, zarimanItem, openWorldOrder, openWorldVisibility])

  const useInlineEcologyStrips =
    openWorldShowEcology && !isNarrowWidth && !isCompactHeight

  const inlineGroups = useMemo(
    () => (useInlineEcologyStrips ? groupInlineWorldItems(visibleItems) : []),
    [useInlineEcologyStrips, visibleItems],
  )

  const duviriCycleItem = useMemo(
    () => items.find((item) => item.id === 'duviri') ?? null,
    [items],
  )

  const hasCustomPrefs = useMemo(() => {
    const hasHidden = OPEN_WORLD_META_LIST.some(
      (w) => !openWorldVisibility[w.id],
    )
    const hasReordered = DEFAULT_OPEN_WORLD_ORDER.some(
      (id, idx) => openWorldOrder[idx] !== id,
    )
    return hasHidden || hasReordered
  }, [openWorldVisibility, openWorldOrder])

  return (
    <>
    <CardShell
      title="世界状态"
      iconId="module-open-worlds"
      editConfig={{
        label: '世界状态显示与排序设置',
        popoverTitle: '世界状态设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <DragReorderList
              items={openWorldOrder}
              getItemKey={(worldId) => worldId}
              onReorder={setOpenWorldOrder}
              className="space-y-1.5"
              itemClassName="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1.5"
              renderItem={(worldId, { isDragging, dragHandleProps }) => {
                const checked = openWorldVisibility[worldId]
                const label = WORLD_LABEL_MAP[worldId] ?? worldId

                return (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <DragGripHandle
                        dragHandleProps={dragHandleProps}
                        isDragging={isDragging}
                      />
                      <span
                        className={`wf-body truncate font-semibold ${
                          checked
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {label}
                      </span>
                    </div>

                    <FlipSwitch
                      size="sm"
                      checked={checked}
                      onChange={() => toggleOpenWorldVisible(worldId)}
                      ariaLabel={`切换${label}显示状态`}
                    />
                  </div>
                )
              }}
            />

            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
              <span className="wf-body font-semibold text-[var(--text-primary)]">
                显示生态速览
              </span>
              <FlipSwitch
                size="sm"
                checked={openWorldShowEcology}
                onChange={setOpenWorldShowEcology}
                ariaLabel="切换显示周期生态速览"
              />
            </div>

            {hasCustomPrefs && (
              <button
                type="button"
                onClick={resetOpenWorldPrefs}
                className="wf-body flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-semibold text-[var(--accent-text)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>恢复默认显示与排序</span>
              </button>
            )}

            <QuickAddAlertButton
              preset={{ category: 'openWorld' }}
              onBeforeOpen={close}
            />

            <HideModuleButton
              onHide={() => {
                close()
                setCardVisible('openWorlds', false)
              }}
            />
          </div>
        ),
      }}
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
    >
      <div
        className={`flex flex-col gap-2 ${
          isGridMode && !cetusSyncError ? 'min-h-full' : ''
        }`}
      >
        {/* 若官方 worldState 失败，仅提示夜灵/魔胎未同步，不阻断奥布山谷与双衍王境 */}
        {cetusSyncError && (
          <div className="wf-status-warning-banner wf-body flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius-item)] border px-3 py-2">
            <span>夜灵平野 / 魔胎之境等待同步</span>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex cursor-pointer items-center gap-1 font-semibold underline hover:no-underline"
            >
              <RefreshCw className="h-3 w-3" />
              重试
            </button>
          </div>
        )}

        {visibleItems.length === 0 ? (
          <div className="wf-body flex flex-1 flex-col items-center justify-center rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 py-8 text-center text-[var(--text-secondary)]">
            <p>已隐藏全部世界状态条目</p>
            <button
              type="button"
              onClick={showAllOpenWorlds}
              className="mt-2 cursor-pointer font-semibold text-[var(--accent-text)] hover:underline"
            >
              恢复显示全部
            </button>
          </div>
        ) : isNarrowWidth ? (
          /* 窄卡（micro / compact）：5 行紧凑纵列，生态通过 WorldEcologyPopover 微角标按需查阅 */
          <div
            className={`flex flex-col ${
              isCompactHeight ? 'gap-1.5' : 'gap-2'
            } ${isGridMode ? 'flex-1 justify-between' : ''}`}
          >
            {visibleItems.map((item) => {
              const isDuviri = item.id === 'duviri'
              const currentDuviriMood = isDuviri
                ? getDuviriMoodByLabel(item.stateLabel)
                : null
              const nextDuviriMood = currentDuviriMood
                ? getNextDuviriMood(currentDuviriMood)
                : null
              const isDuviriPreviewing = Boolean(
                isDuviri && previewMap.duviri && nextDuviriMood,
              )
              const displayDuviriMood =
                isDuviriPreviewing && nextDuviriMood
                  ? nextDuviriMood
                  : currentDuviriMood
              const displayTone: CycleTone = displayDuviriMood
                ? displayDuviriMood.tone
                : item.tone
              const nextPrefix = item.id === 'zariman' ? '距 ' : '距'
              const isUrgent =
                !isDuviriPreviewing &&
                isUrgentSwitch(item.expiryMs, nowMs, item.isReady)
              const switchTime = item.isReady
                ? formatBeijingHourMinute(item.expiryMs)
                : null
              return (
                <div
                  key={item.id}
                  data-sem-tone={displayTone}
                  className={`relative overflow-hidden rounded-[var(--radius-panel)] border bg-[var(--bg-panel)] ${
                    isDuviriPreviewing
                      ? 'border-dashed border-[var(--accent-border)]'
                      : 'border-[var(--border-hairline)]'
                  } ${isCompactHeight ? 'px-3 py-1.5' : 'px-3 py-2'}`}
                >
                  <div className="relative z-10">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          data-sem-tone={displayTone}
                          className="wf-badge wf-sem-badge"
                        >
                          {isDuviriPreviewing && displayDuviriMood
                            ? `预览 · ${displayDuviriMood.label}`
                            : item.stateLabel}
                        </span>
                        <span className="wf-title-item truncate text-[var(--text-primary)]">
                          {item.name}
                        </span>
                        {openWorldShowEcology && (
                          <WorldEcologyPopover
                            worldId={item.id}
                            worldName={item.name}
                            stateLabel={item.stateLabel}
                            isReady={item.isReady}
                            disabled={disablePopover}
                            compact
                          />
                        )}
                      </div>

                      {isDuviri && !isCompactHeight ? (
                        <div className="flex shrink-0 items-center gap-1">
                          {nextDuviriMood && (
                            <button
                              type="button"
                              disabled={disablePopover}
                              data-no-drag={disablePopover ? undefined : 'true'}
                              aria-pressed={isDuviriPreviewing}
                              onClick={() => toggleWorldPreview('duviri')}
                              className={`wf-meta inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 font-semibold leading-none transition-colors disabled:cursor-default disabled:opacity-50 ${
                                isDuviriPreviewing
                                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--bg-card)]/90 text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]'
                              }`}
                            >
                              <ArrowLeftRight
                                className="h-2.5 w-2.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                {isDuviriPreviewing
                                  ? '返回当前'
                                  : `预览${nextDuviriMood.label}`}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={disablePopover}
                            data-no-drag={disablePopover ? undefined : 'true'}
                            onClick={() => setIsDuviriModalOpen(true)}
                            aria-label="预览双衍王境所有情绪"
                            className="wf-meta inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/90 px-2 font-semibold leading-none text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:cursor-default disabled:opacity-50"
                          >
                            <CalendarClock
                              className="h-2.5 w-2.5 shrink-0 text-[var(--accent)]"
                              aria-hidden="true"
                            />
                            <span>所有情绪</span>
                          </button>
                        </div>
                      ) : isCompactHeight ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          {isUrgent && (
                            <span
                              aria-hidden="true"
                              title="即将切换（剩余不足 5 分钟）"
                              className="wf-urgent-dot"
                            />
                          )}
                          <span
                            className={`wf-time-row shrink-0 ${
                              isUrgent
                                ? 'text-[var(--sem-warm-text)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {formatCountdown(item.expiryMs, nowMs, {
                              padHours: false,
                            })}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {!isCompactHeight && (
                      <div className="mt-1.5 space-y-1.5">
                        <div className="flex items-end justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {isDuviri && displayDuviriMood ? (
                              renderDuviriIslandBadges(displayDuviriMood)
                            ) : (
                              <span className="wf-meta block truncate text-[var(--text-secondary)] tabular-nums">
                                {item.isReady
                                  ? `${nextPrefix}${item.nextStateLabel}${switchTime ? ` · ${switchTime}` : ''}`
                                  : '同步中'}
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                            <div className="flex items-center gap-1.5">
                              {isUrgent && (
                                <span
                                  aria-hidden="true"
                                  title="即将切换（剩余不足 5 分钟）"
                                  className="wf-urgent-dot"
                                />
                              )}
                              <span
                                className={`wf-num-lg !text-[1.375rem] !font-bold leading-[1.05] ${
                                  isUrgent
                                    ? 'text-[var(--sem-warm-text)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {formatCountdown(item.expiryMs, nowMs, {
                                  padHours: false,
                                })}
                              </span>
                            </div>
                            {isDuviri && item.isReady && (
                              <span className="wf-meta whitespace-nowrap text-[var(--text-secondary)] tabular-nums">
                                {isDuviriPreviewing && switchTime
                                  ? `将于 ${switchTime} 开始`
                                  : `${nextPrefix}${item.nextStateLabel}${switchTime ? ` · ${switchTime}` : ''}`}
                              </span>
                            )}
                          </div>
                        </div>
                        <div
                          className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"
                          role="progressbar"
                          aria-label={`${item.name}当前周期进度`}
                          aria-valuenow={Math.round(item.progressPercent)}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className="wf-sem-bar h-full rounded-full transition-[width,background-color] duration-500"
                            style={{
                              width: `${item.progressPercent.toFixed(1)}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : useInlineEcologyStrips ? (
          /* M7.6 主形态：3 平原生态直显横条（全宽）+ 底部双衍王境（2/3）与扎里曼（1/3）并排 */
          <div className="flex flex-col gap-2">
            {inlineGroups.map((group) => {
              if (group.kind === 'ecology') {
                const item = group.item
                const currentCycleKey = item.isReady
                  ? resolveCycleKeyFromStateLabel(item.stateLabel)
                  : null
                const currentPhase = getWorldCycleEcologyPhase(
                  item.id,
                  currentCycleKey,
                )
                const nextPhase = currentPhase
                  ? getWorldCycleEcologyPhase(item.id, currentPhase.nextCycleKey)
                  : null
                const isPreviewing = Boolean(previewMap[item.id] && nextPhase)
                const displayPhase =
                  isPreviewing && nextPhase ? nextPhase : currentPhase
                const displayTone: CycleTone = displayPhase
                  ? ECOLOGY_CYCLE_TONE_MAP[displayPhase.cycleKey]
                  : item.tone
                const switchTime = item.isReady
                  ? formatBeijingHourMinute(item.expiryMs)
                  : null
                const isUrgent =
                  !isPreviewing &&
                  isUrgentSwitch(item.expiryMs, nowMs, item.isReady)

                return (
                  <div
                    key={item.id}
                    data-sem-tone={displayTone}
                    className={`relative overflow-hidden rounded-[var(--radius-panel)] border bg-[var(--bg-panel)] px-3.5 py-2.5 transition-colors ${
                      isPreviewing
                        ? 'border-dashed border-[var(--accent-border)]'
                        : 'border-[var(--border-hairline)]'
                    }`}
                  >
                    {/* 顶部单行状态带：左 [彩色状态胶囊 + 地名]，右 [预览下一状态] */}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          data-sem-tone={displayTone}
                          className="wf-badge wf-sem-badge min-w-[2.75rem]"
                        >
                          <span
                            key={
                              !isPreviewing && shiftedWorlds[item.id]
                                ? `shift-${shiftedWorlds[item.id]}`
                                : 'static'
                            }
                            className={
                              !isPreviewing && shiftedWorlds[item.id]
                                ? 'wf-cycle-shift-text inline-block'
                                : 'inline-block'
                            }
                          >
                            {isPreviewing && displayPhase
                              ? `预览 · ${displayPhase.cycleLabel}`
                              : item.stateLabel}
                          </span>
                        </span>
                        <span className="wf-title-item truncate text-[var(--text-primary)]">
                          {item.name}
                        </span>
                      </div>

                      {nextPhase && (
                        <button
                          type="button"
                          disabled={disablePopover}
                          data-no-drag={disablePopover ? undefined : 'true'}
                          aria-pressed={isPreviewing}
                          aria-label={
                            isPreviewing
                              ? `返回当前（${item.name}）`
                              : `预览${nextPhase.cycleLabel}（${item.name}下一周期）`
                          }
                          onClick={() => toggleWorldPreview(item.id)}
                          className={`wf-meta inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 font-semibold leading-none transition-colors disabled:cursor-default disabled:opacity-50 ${
                            isPreviewing
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-card)]/90 text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]'
                          }`}
                        >
                          <ArrowLeftRight
                            className="h-2.5 w-2.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {isPreviewing
                              ? '返回当前'
                              : `预览${nextPhase.cycleLabel}`}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* 周期进度条 */}
                    <div
                      className="relative z-10 mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"
                      role="progressbar"
                      aria-label={`${item.name}当前周期进度`}
                      aria-valuenow={Math.round(item.progressPercent)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="wf-sem-bar h-full rounded-full transition-[width,background-color] duration-300"
                        style={{
                          width: `${item.progressPercent.toFixed(1)}%`,
                        }}
                      />
                    </div>

                    {/* 底部区域：左侧生态直显（鱼类 + 保育） + 右下角纵向紧凑大号倒计时（防碰撞） */}
                    <div className="relative z-10 mt-2 flex items-end justify-between gap-3 border-t border-[var(--border-hairline)] pt-2">
                      {displayPhase ? (
                        <div
                          key={`${item.id}-${displayPhase.cycleKey}`}
                          className="wf-world-ecology-fade min-w-0 flex-1 space-y-1.5"
                        >
                          {/* 第 1 行：周期限定鱼类 */}
                          <div className="flex items-start gap-2">
                            <span className="wf-meta mt-0.5 inline-flex w-[44px] shrink-0 items-center gap-1 text-[var(--text-secondary)]">
                              <Fish
                                className="h-3 w-3 shrink-0 text-[var(--text-secondary)]"
                                aria-hidden="true"
                              />
                              <span>鱼类</span>
                            </span>

                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                              {displayPhase.fish.map((fish) => {
                                const fishName = resolveEcologyTerm(
                                  fish.name,
                                  fish.dictKey,
                                  zhDict,
                                )
                                const baitName = fish.bait
                                  ? resolveEcologyTerm(
                                      fish.bait,
                                      fish.baitDictKey,
                                      zhDict,
                                    )
                                  : null

                                return (
                                  <FloatingTooltip
                                    key={fish.id}
                                    title={fishName}
                                    badge={fish.habitat}
                                    disabled={disablePopover}
                                    widthClassName="w-[min(14.5rem,calc(100vw-24px))]"
                                    content={
                                      <div className="wf-meta flex items-center justify-between gap-2">
                                        <span className="text-[var(--text-muted)]">
                                          鱼饵
                                        </span>
                                        <span
                                          className={
                                            baitName
                                              ? 'font-semibold text-[var(--highlight-text)]'
                                              : 'text-[var(--text-secondary)]'
                                          }
                                        >
                                          {baitName ?? '无需专属鱼饵'}
                                        </span>
                                      </div>
                                    }
                                    ariaLabel={`${fishName}：${fish.habitat}${baitName ? ` · ${baitName}` : ''}`}
                                    triggerClassName="wf-chip cursor-pointer gap-1 border-0 bg-[var(--bg-item)] px-2 text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:cursor-default"
                                  >
                                    <span>{fishName}</span>
                                    {baitName && (
                                      <span
                                        aria-hidden="true"
                                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--highlight)]"
                                      />
                                    )}
                                  </FloatingTooltip>
                                )
                              })}
                            </div>
                          </div>

                          {/* 第 2 行：保育动物 */}
                          <div className="flex items-start gap-2">
                            <span className="wf-meta mt-0.5 inline-flex w-[44px] shrink-0 items-center gap-1 text-[var(--text-secondary)]">
                              <PawPrint
                                className="h-3 w-3 shrink-0 text-[var(--text-secondary)]"
                                aria-hidden="true"
                              />
                              <span>保育</span>
                            </span>

                            {displayPhase.animals.length > 0 ? (
                              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                                {displayPhase.animals.map((animal) => {
                                  const animalName = resolveEcologyTerm(
                                    animal.name,
                                    animal.dictKey,
                                    zhDict,
                                  )
                                  return (
                                    <FloatingTooltip
                                      key={animal.id}
                                      title={animalName}
                                      badge={displayPhase.cycleLabel}
                                      disabled={disablePopover}
                                      widthClassName="w-[min(14.5rem,calc(100vw-24px))]"
                                      content={
                                        <p className="wf-meta text-[var(--text-secondary)]">
                                          {animal.hint}
                                        </p>
                                      }
                                      ariaLabel={`${animalName}：${animal.hint}`}
                                      triggerClassName="wf-chip cursor-pointer border-0 bg-[var(--bg-item)] px-2 text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:cursor-default"
                                    >
                                      <span>{animalName}</span>
                                    </FloatingTooltip>
                                  )
                                })}
                              </div>
                            ) : (
                              <span className="wf-meta mt-0.5 text-[var(--text-secondary)]">
                                全周期诱饵可呼叫
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1" />
                      )}

                      {/* 右下角：上行大号主倒计时 + 下行目标切换时刻 */}
                      <div className="flex shrink-0 flex-col items-end justify-end gap-1 text-right">
                        <div className="flex items-center gap-1.5">
                          {isUrgent && (
                            <span
                              aria-hidden="true"
                              title="即将切换（剩余不足 5 分钟）"
                              className="wf-urgent-dot"
                            />
                          )}
                          <span
                            className={`wf-num-lg !text-[1.5rem] !font-bold leading-[1.05] ${
                              isUrgent
                                ? 'text-[var(--sem-warm-text)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {formatCountdown(item.expiryMs, nowMs, {
                              padHours: false,
                            })}
                          </span>
                        </div>
                        <span className="wf-meta whitespace-nowrap text-[var(--text-secondary)] tabular-nums">
                          {item.isReady
                            ? isPreviewing && switchTime
                              ? `将于 ${switchTime} 开始`
                              : `距${item.nextStateLabel}${switchTime ? ` · ${switchTime}` : ''}`
                            : '同步中'}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              }

              // 连续轻量项（双衍王境 / 扎里曼）：约 1.85:1 宽比（落单自动撑满），确保扎里曼「距 派系 HH:mm」与倒计时稳稳单行不折行
              const runItems = group.items
              const isPaired = runItems.length >= 2

              return (
                <div
                  key={runItems.map((r) => r.id).join('-')}
                  className={
                    isPaired
                      ? 'grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]'
                      : 'grid grid-cols-1 gap-2'
                  }
                >
                  {runItems.map((item) => {
                    const isDuviri = item.id === 'duviri'
                    const switchTime = item.isReady
                      ? formatBeijingHourMinute(item.expiryMs)
                      : null

                    if (isDuviri) {
                      const currentMood = getDuviriMoodByLabel(item.stateLabel)
                      const nextMood = currentMood
                        ? getNextDuviriMood(currentMood)
                        : null
                      const isPreviewing = Boolean(
                        previewMap.duviri && nextMood,
                      )
                      const displayMood =
                        isPreviewing && nextMood ? nextMood : currentMood
                      const displayTone: CycleTone = displayMood
                        ? displayMood.tone
                        : item.tone
                      const isUrgent =
                        !isPreviewing &&
                        isUrgentSwitch(item.expiryMs, nowMs, item.isReady)

                      return (
                        <div
                          key={item.id}
                          data-sem-tone={displayTone}
                          className={`relative flex h-full flex-col justify-between overflow-hidden rounded-[var(--radius-panel)] border bg-[var(--bg-panel)] px-3.5 py-2.5 transition-colors ${
                            isPreviewing
                              ? 'border-dashed border-[var(--accent-border)]'
                              : 'border-[var(--border-hairline)]'
                          }`}
                        >
                          {/* 顶行：左 [情绪彩色胶囊 + 双衍王境]，右 [预览下一情绪 + 所有情绪] */}
                          <div className="relative z-10 flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                data-sem-tone={displayTone}
                                className="wf-badge wf-sem-badge min-w-[2.75rem]"
                              >
                                {isPreviewing && displayMood
                                  ? `预览 · ${displayMood.label}`
                                  : item.stateLabel}
                              </span>
                              <span className="wf-title-item truncate text-[var(--text-primary)]">
                                {item.name}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              {nextMood && (
                                <button
                                  type="button"
                                  disabled={disablePopover}
                                  data-no-drag={
                                    disablePopover ? undefined : 'true'
                                  }
                                  aria-pressed={isPreviewing}
                                  aria-label={
                                    isPreviewing
                                      ? '返回当前（双衍王境）'
                                      : `预览${nextMood.label}（双衍王境下一情绪）`
                                  }
                                  onClick={() => toggleWorldPreview('duviri')}
                                  className={`wf-meta inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 font-semibold leading-none transition-colors disabled:cursor-default disabled:opacity-50 ${
                                    isPreviewing
                                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                      : 'border-[var(--border-hairline)] bg-[var(--bg-card)]/90 text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]'
                                  }`}
                                >
                                  <ArrowLeftRight
                                    className="h-2.5 w-2.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {isPreviewing
                                      ? '返回当前'
                                      : `预览${nextMood.label}`}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={disablePopover}
                                data-no-drag={
                                  disablePopover ? undefined : 'true'
                                }
                                onClick={() => setIsDuviriModalOpen(true)}
                                aria-label="预览双衍王境所有情绪"
                                title="查看双衍王境 5 情绪循环时间表与双浮岛开放情况"
                                className="wf-meta inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/90 px-2 font-semibold leading-none text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:cursor-default disabled:opacity-50"
                              >
                                <CalendarClock
                                  className="h-2.5 w-2.5 shrink-0 text-[var(--accent)]"
                                  aria-hidden="true"
                                />
                                <span>所有情绪</span>
                              </button>
                            </div>
                          </div>

                          {/* 中底区：左双浮岛开放微标 + 右下角纵向紧凑大号倒计时 + 底部进度条 */}
                          <div className="relative z-10 mt-2">
                            <div className="flex items-end justify-between gap-2">
                              {displayMood && (
                                <div
                                  key={displayMood.label}
                                  className="wf-world-ecology-fade min-w-0 flex-1"
                                >
                                  {renderDuviriIslandBadges(displayMood)}
                                </div>
                              )}

                              <div className="ml-auto flex shrink-0 flex-col items-end gap-1 text-right">
                                <div className="flex items-center gap-1.5">
                                  {isUrgent && (
                                    <span
                                      aria-hidden="true"
                                      title="即将切换（剩余不足 5 分钟）"
                                      className="wf-urgent-dot"
                                    />
                                  )}
                                  <span
                                    className={`wf-num-lg !text-[1.4375rem] !font-bold leading-[1.05] ${
                                      isUrgent
                                        ? 'text-[var(--sem-warm-text)]'
                                        : 'text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {formatCountdown(item.expiryMs, nowMs, {
                                      padHours: false,
                                    })}
                                  </span>
                                </div>
                                <span className="wf-meta whitespace-nowrap text-[var(--text-secondary)] tabular-nums">
                                  {item.isReady
                                    ? isPreviewing && switchTime
                                      ? `将于 ${switchTime} 开始`
                                      : `距${item.nextStateLabel}${switchTime ? ` · ${switchTime}` : ''}`
                                    : '同步中'}
                                </span>
                              </div>
                            </div>

                            <div
                              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"
                              role="progressbar"
                              aria-label={`${item.name}当前情绪进度`}
                              aria-valuenow={Math.round(item.progressPercent)}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            >
                              <div
                                className="wf-sem-bar h-full rounded-full transition-[width,background-color] duration-300"
                                style={{
                                  width: `${item.progressPercent.toFixed(1)}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      )
                    }

                    // 扎里曼（并排右栏，落单时撑满）
                    const zarimanNextText = item.isReady
                      ? `距 ${item.nextStateLabel}${switchTime ? ` · ${switchTime}` : ''}`
                      : '同步中'
                    const isZarimanUrgent = isUrgentSwitch(
                      item.expiryMs,
                      nowMs,
                      item.isReady,
                    )
                    return (
                      <div
                        key={item.id}
                        data-sem-tone={item.tone}
                        className="relative flex h-full flex-col justify-between overflow-hidden rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2.5"
                      >
                        <div className="relative z-10 flex min-w-0 items-center gap-2">
                          <span
                            data-sem-tone={item.tone}
                            className="wf-badge wf-sem-badge"
                          >
                            {item.stateLabel}
                          </span>
                          <span className="wf-title-item truncate text-[var(--text-primary)]">
                            {item.name}
                          </span>
                        </div>

                        <div className="relative z-10 mt-2">
                          <div className="flex flex-col items-end gap-1 text-right">
                            <div className="flex items-center gap-1.5">
                              {isZarimanUrgent && (
                                <span
                                  aria-hidden="true"
                                  title="即将切换（剩余不足 5 分钟）"
                                  className="wf-urgent-dot"
                                />
                              )}
                              <span
                                className={`wf-num-lg shrink-0 !text-[1.4375rem] !font-bold leading-[1.05] ${
                                  isZarimanUrgent
                                    ? 'text-[var(--sem-warm-text)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {formatCountdown(item.expiryMs, nowMs, {
                                  padHours: false,
                                })}
                              </span>
                            </div>
                            <span
                              title={zarimanNextText}
                              className="wf-meta max-w-full truncate whitespace-nowrap text-[var(--text-secondary)] tabular-nums"
                            >
                              {zarimanNextText}
                            </span>
                          </div>

                          <div
                            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"
                            role="progressbar"
                            aria-label={`${item.name}当前派系周期进度`}
                            aria-valuenow={Math.round(item.progressPercent)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className="wf-sem-bar h-full rounded-full transition-[width] duration-500"
                              style={{
                                width: `${item.progressPercent.toFixed(1)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        ) : (
          /* 关闭「显示生态速览」或高度压矮时：恢复紧凑 2 列方块排布（奇数末项自动跨 2 列） */
          <div
            className={`grid ${isSpaciousHeight ? 'gap-3' : 'gap-2'} ${
              visibleItems.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
            } ${isGridMode ? 'flex-1 auto-rows-fr' : ''}`}
          >
            {visibleItems.map((item, idx) => {
              const isDuviri = item.id === 'duviri'
              const currentDuviriMood = isDuviri
                ? getDuviriMoodByLabel(item.stateLabel)
                : null
              const nextDuviriMood = currentDuviriMood
                ? getNextDuviriMood(currentDuviriMood)
                : null
              const isDuviriPreviewing = Boolean(
                isDuviri && previewMap.duviri && nextDuviriMood,
              )
              const displayDuviriMood =
                isDuviriPreviewing && nextDuviriMood
                  ? nextDuviriMood
                  : currentDuviriMood
              const displayTone: CycleTone = displayDuviriMood
                ? displayDuviriMood.tone
                : item.tone
              const isOddTotal = visibleItems.length % 2 === 1
              const isTrailingFullSpan =
                visibleItems.length > 1 &&
                isOddTotal &&
                idx === visibleItems.length - 1
              const nextPrefix = item.id === 'zariman' ? '距 ' : '距'
              const isUrgent =
                !isDuviriPreviewing &&
                isUrgentSwitch(item.expiryMs, nowMs, item.isReady)
              const switchTime = item.isReady
                ? formatBeijingHourMinute(item.expiryMs)
                : null

              if (isTrailingFullSpan) {
                return (
                  <div
                    key={item.id}
                    data-sem-tone={displayTone}
                    className={`relative col-span-2 flex flex-col justify-between overflow-hidden rounded-[var(--radius-panel)] border bg-[var(--bg-panel)] ${
                      isDuviriPreviewing
                        ? 'border-dashed border-[var(--accent-border)]'
                        : 'border-[var(--border-hairline)]'
                    } ${isSpaciousHeight ? 'px-5 py-4' : 'px-3.5 py-2.5'}`}
                  >
                    <div className="relative z-10 flex items-center justify-between gap-4">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span
                          data-sem-tone={displayTone}
                          className="wf-badge wf-sem-badge min-w-[2.75rem]"
                        >
                          {isDuviriPreviewing && displayDuviriMood
                            ? `预览 · ${displayDuviriMood.label}`
                            : item.stateLabel}
                        </span>
                        <span className="wf-title-item truncate text-[var(--text-primary)]">
                          {item.name}
                        </span>
                        {openWorldShowEcology && (
                          <WorldEcologyPopover
                            worldId={item.id}
                            worldName={item.name}
                            stateLabel={item.stateLabel}
                            isReady={item.isReady}
                            disabled={disablePopover}
                            compact
                          />
                        )}
                      </div>

                      {isDuviri && (
                        <button
                          type="button"
                          disabled={disablePopover}
                          data-no-drag={disablePopover ? undefined : 'true'}
                          onClick={() => setIsDuviriModalOpen(true)}
                          aria-label="预览双衍王境所有情绪"
                          className="wf-meta inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/90 px-2 font-semibold leading-none text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:cursor-default disabled:opacity-50"
                        >
                          <CalendarClock
                            className="h-2.5 w-2.5 shrink-0 text-[var(--accent)]"
                            aria-hidden="true"
                          />
                          <span>所有情绪</span>
                        </button>
                      )}
                    </div>

                    <div className="relative z-10 mt-2 flex items-end justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {isDuviri && displayDuviriMood ? (
                          renderDuviriIslandBadges(displayDuviriMood)
                        ) : (
                          <span className="wf-meta text-[var(--text-secondary)] tabular-nums">
                            {item.isReady
                              ? `${nextPrefix}${item.nextStateLabel}${switchTime ? ` · ${switchTime}` : ''}`
                              : '同步中'}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                        <div className="flex items-center gap-1.5">
                          {isUrgent && (
                            <span
                              aria-hidden="true"
                              title="即将切换（剩余不足 5 分钟）"
                              className="wf-urgent-dot"
                            />
                          )}
                          <span
                            className={`${
                              isUrgent
                                ? 'text-[var(--sem-warm-text)]'
                                : 'text-[var(--text-primary)]'
                            } ${
                              isSpaciousHeight
                                ? 'wf-num-lg !text-[1.5rem] !font-bold leading-[1.05]'
                                : 'wf-time-row'
                            }`}
                          >
                            {formatCountdown(item.expiryMs, nowMs, {
                              padHours: false,
                            })}
                          </span>
                        </div>
                        {isDuviri && item.isReady && (
                          <span className="wf-meta whitespace-nowrap text-[var(--text-secondary)] tabular-nums">
                            {`${nextPrefix}${item.nextStateLabel}${switchTime ? ` · ${switchTime}` : ''}`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className={`relative z-10 flex items-center gap-3 ${
                        isSpaciousHeight ? 'mt-2.5' : 'mt-1.5'
                      }`}
                    >
                      <div
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"
                        role="progressbar"
                        aria-label={`${item.name}当前周期进度`}
                        aria-valuenow={Math.round(item.progressPercent)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="wf-sem-bar h-full rounded-full transition-[width] duration-500"
                          style={{
                            width: `${item.progressPercent.toFixed(1)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )
              }

              return (
                <div
                  key={item.id}
                  data-sem-tone={displayTone}
                  className={`relative flex flex-col justify-between overflow-hidden rounded-[var(--radius-panel)] border bg-[var(--bg-panel)] ${
                    isDuviriPreviewing
                      ? 'border-dashed border-[var(--accent-border)]'
                      : 'border-[var(--border-hairline)]'
                  } ${isSpaciousHeight ? 'p-4' : 'px-3 py-2.5'}`}
                >
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        data-sem-tone={displayTone}
                        className="wf-badge wf-sem-badge"
                      >
                        {isDuviriPreviewing && displayDuviriMood
                          ? `预览 · ${displayDuviriMood.label}`
                          : item.stateLabel}
                      </span>
                      <span className="wf-title-item truncate text-[var(--text-primary)]">
                        {item.name}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {openWorldShowEcology && (
                        <WorldEcologyPopover
                          worldId={item.id}
                          worldName={item.name}
                          stateLabel={item.stateLabel}
                          isReady={item.isReady}
                          disabled={disablePopover}
                          compact
                        />
                      )}
                      {isDuviri && (
                        <button
                          type="button"
                          disabled={disablePopover}
                          data-no-drag={disablePopover ? undefined : 'true'}
                          onClick={() => setIsDuviriModalOpen(true)}
                          aria-label="预览双衍王境所有情绪"
                          title="查看双衍王境所有情绪"
                          className="wf-meta inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/90 px-1.5 font-semibold leading-none text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:cursor-default disabled:opacity-50"
                        >
                          <CalendarClock
                            className="h-2.5 w-2.5 shrink-0 text-[var(--accent)]"
                            aria-hidden="true"
                          />
                          <span>所有情绪</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isDuviri && displayDuviriMood && isSpaciousHeight && (
                    <div className="relative z-10 mt-2">
                      {renderDuviriIslandBadges(displayDuviriMood)}
                    </div>
                  )}

                  <div
                    className={`relative z-10 ${isSpaciousHeight ? 'mt-3' : 'mt-1.5'}`}
                  >
                    <div className="flex flex-col items-end gap-1 text-right">
                      <div className="flex items-center gap-1.5">
                        {isUrgent && (
                          <span
                            aria-hidden="true"
                            title="即将切换（剩余不足 5 分钟）"
                            className="wf-urgent-dot"
                          />
                        )}
                        <span
                          className={`${
                            isUrgent
                              ? 'text-[var(--sem-warm-text)]'
                              : 'text-[var(--text-primary)]'
                          } ${
                            isSpaciousHeight
                              ? 'wf-num-lg !text-[1.4375rem] !font-bold leading-[1.05]'
                              : 'wf-time-row'
                          }`}
                        >
                          {formatCountdown(item.expiryMs, nowMs, {
                            padHours: false,
                          })}
                        </span>
                      </div>
                      <span className="wf-meta max-w-full truncate text-[var(--text-secondary)] tabular-nums">
                        {item.isReady
                          ? `${nextPrefix}${item.nextStateLabel}${switchTime ? ` · ${switchTime}` : ''}`
                          : '同步中'}
                      </span>
                    </div>

                    <div
                      className={`h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1] ${
                        isSpaciousHeight ? 'mt-2' : 'mt-1.5'
                      }`}
                      role="progressbar"
                      aria-label={`${item.name}当前周期进度`}
                      aria-valuenow={Math.round(item.progressPercent)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="wf-sem-bar h-full rounded-full transition-[width] duration-500"
                        style={{
                          width: `${item.progressPercent.toFixed(1)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </CardShell>
    {(hasOpenedDuviriModal || isDuviriModalOpen) && (
      <Suspense fallback={null}>
        <LazyDuviriMoodsModal
          open={isDuviriModalOpen}
          onClose={() => setIsDuviriModalOpen(false)}
          currentMoodLabel={duviriCycleItem?.stateLabel ?? '喜悦'}
          currentExpiryMs={duviriCycleItem?.expiryMs ?? null}
          nowMs={nowMs}
        />
      </Suspense>
    )}
    </>
  )
}
