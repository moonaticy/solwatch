import {
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  CalendarDays,
  Check,
  Clock,
  Eye,
  GripVertical,
  RotateCcw,
  SlidersHorizontal,
  Star,
} from 'lucide-react'
import {
  anchorCircuitTrack,
  getAllCircuitKeys,
  getCircuitItemDisplayName,
  getIncarnonVariantHint,
  isHardToFarmWarframe,
  resolveCanonicalCircuitKey,
  type CircuitTrack,
} from '../../data/circuitRotations'
import { useCircuitTracker } from '../../hooks/useCircuitTracker'
import { useWeeklyCheck } from '../../hooks/useWeeklyCheck'
import type { CircuitTrackMode } from '../../store/defaultLayouts'
import { useAlertStore } from '../../store/useAlertStore'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import { formatBeijingShortDateTime, formatCountdown } from '../../utils/time'
import { GameIcon } from '../icons/GameIcon'
import { ModuleIconBox } from '../icons/ModuleIconBox'
import { FlipSwitch } from '../ui/FlipSwitch'
import {
  IncarnonMaterialsTooltip,
  useIncarnonMaterialsTooltip,
} from '../ui/IncarnonMaterialsTooltip'
import { JellyRadio } from '../ui/JellyRadio'
import { FloatingTooltip } from '../ui/ModifierTooltip'
import { RubberSegment } from '../ui/RubberSegment'
import { SlidingNumber } from '../ui/SlidingNumber'
import { StripEditPopover } from '../ui/StripEditPopover'

const LazyCircuitCalendarModal = lazy(() =>
  import('../ui/CircuitCalendarModal').then((m) => ({
    default: m.CircuitCalendarModal,
  })),
)
import {
  CardResetSizeButton,
  ElasticCheckboxIndicator,
  HideModuleButton,
  QuickAddAlertButton,
  triggerElasticRowNudge,
} from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface CircuitCardProps {
  nowMs: number
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

const CIRCUIT_MODE_ITEMS: ReadonlyArray<{
  value: CircuitTrackMode
  label: string
}> = [
  { value: 'steel', label: '钢铁' },
  { value: 'normal', label: '普通' },
]

interface CircuitDisplayEntry {
  key: string
  displayName: string
}

export function CircuitCard({
  nowMs,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: CircuitCardProps) {
  const {
    gridW,
    pixelHeight,
    widthTier,
    heightTier,
    isRowAlignBrowse,
    hasPinnedRowHeight,
    isSoloInRow,
    isSizeModified,
    onResetSize,
  } = useCardLayout()

  const circuit = useEndgameDataStore((s) => s.circuit)
  const isLoading = useEndgameDataStore((s) => s.isInitialLoading)
  const error = useEndgameDataStore(
    (s) => s.worldStateError ?? s.parseErrors.circuit,
  )

  const singleMode = useLayoutStore((s) => s.circuitSingleMode)
  const setSingleMode = useLayoutStore((s) => s.setCircuitSingleMode)
  const circuitConfig = useLayoutStore((s) => s.circuitConfig)
  const setCircuitAutoCollapseWhenDone = useLayoutStore(
    (s) => s.setCircuitAutoCollapseWhenDone,
  )
  const syncCircuitHeight = useLayoutStore((s) => s.syncCircuitHeight)
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)
  const globalEditMode = useLayoutStore((s) => s.isEditMode)
  const hideCardEditButtons = useLayoutStore((s) => s.hideCardEditButtons)
  const isSettingsOpen = useLayoutStore((s) => s.isSettingsOpen)

  // 严格锁定北京时间周一 08:00 (Asia/Shanghai) 自动重置，与「周常催办」100% 同步
  const weeklyCheck = useWeeklyCheck({
    namespace: 'circuit',
    nowMs,
  })
  const isNormalDone = weeklyCheck.isChecked('normal')
  const isSteelDone = weeklyCheck.isChecked('steel')
  const bothDone = isNormalDone && isSteelDone
  const anyDone = isNormalDone || isSteelDone

  const toggleNormal = () => weeklyCheck.toggle('normal')
  const toggleSteel = () => weeklyCheck.toggle('steel')
  const setNormalDone = (checked: boolean) =>
    weeklyCheck.setChecked('normal', checked)
  const setSteelDone = (checked: boolean) =>
    weeklyCheck.setChecked('steel', checked)

  // 刷新基准时间戳：优先取实盘 expiryMs，缺失时回退至北京时间下周一 08:00
  const resetTargetMs =
    circuit.expiryMs > 0 ? circuit.expiryMs : weeklyCheck.nextResetMs
  const countdownText = formatCountdown(resetTargetMs, nowMs, {
    padHours: true,
  })

  // 永久「已毕业」图鉴追踪（0ms 共享订阅源）
  const tracker = useCircuitTracker()

  // M7.9 双向联动：读取回廊星标关注列表（主卡本周命中轻提示）
  const circuitAlert = useAlertStore((s) => s.circuitAlert)
  const watchedNormalSet = useMemo(
    () =>
      new Set(
        circuitAlert.watchedWarframes
          .map((k) => resolveCanonicalCircuitKey('normal', k))
          .filter(Boolean),
      ),
    [circuitAlert.watchedWarframes],
  )
  const watchedSteelSet = useMemo(
    () =>
      new Set(
        circuitAlert.watchedIncarnons
          .map((k) => resolveCanonicalCircuitKey('steel', k))
          .filter(Boolean),
      ),
    [circuitAlert.watchedIncarnons],
  )

  // M12.5 周常全清「三拍静谧收口」：对勾弹起 -> 删除线划过 -> 约 190ms 静停确认 -> 柔和收口；中途取消勾选立即中止
  const effectiveEditMode = isEditMode || globalEditMode
  const materialsTooltip = useIncarnonMaterialsTooltip(effectiveEditMode)
  const [settledBothDone, setSettledBothDone] = useState<boolean>(bothDone)
  const collapseDelayTimerRef = useRef<number | null>(null)
  const prevRawBothDoneRef = useRef<boolean>(bothDone)

  useEffect(() => {
    if (collapseDelayTimerRef.current !== null) {
      window.clearTimeout(collapseDelayTimerRef.current)
      collapseDelayTimerRef.current = null
    }

    const wasDone = prevRawBothDoneRef.current
    prevRawBothDoneRef.current = bothDone

    if (!bothDone) {
      setSettledBothDone(false)
      return
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (
      !wasDone &&
      circuitConfig.autoCollapseWhenDone &&
      !effectiveEditMode &&
      !reducedMotion
    ) {
      collapseDelayTimerRef.current = window.setTimeout(() => {
        collapseDelayTimerRef.current = null
        setSettledBothDone(true)
      }, 480)
    } else {
      setSettledBothDone(true)
    }

    return () => {
      if (collapseDelayTimerRef.current !== null) {
        window.clearTimeout(collapseDelayTimerRef.current)
        collapseDelayTimerRef.current = null
      }
    }
  }, [bothDone, circuitConfig.autoCollapseWhenDone, effectiveEditMode])

  // 全清自动收缩联动（仅在完成态变更、开关开启或首屏已全清时同步，绝不与用户编辑态手调高度打架）
  const prevSyncStateRef = useRef<{
    bothDone: boolean
    autoCollapse: boolean
    initialized: boolean
  }>({
    bothDone: settledBothDone,
    autoCollapse: circuitConfig.autoCollapseWhenDone,
    initialized: false,
  })

  useEffect(() => {
    if (effectiveEditMode) return
    const prev = prevSyncStateRef.current
    const autoCollapse = circuitConfig.autoCollapseWhenDone

    if (!prev.initialized) {
      prevSyncStateRef.current = {
        bothDone: settledBothDone,
        autoCollapse,
        initialized: true,
      }
      if (autoCollapse && settledBothDone) {
        syncCircuitHeight(true)
      }
      return
    }

    const bothDoneChanged = prev.bothDone !== settledBothDone
    const autoCollapseTurnedOn = !prev.autoCollapse && autoCollapse

    prevSyncStateRef.current = {
      bothDone: settledBothDone,
      autoCollapse,
      initialized: true,
    }

    if (autoCollapse && (bothDoneChanged || autoCollapseTurnedOn)) {
      syncCircuitHeight(settledBothDone)
    }
  }, [
    settledBothDone,
    circuitConfig.autoCollapseWhenDone,
    effectiveEditMode,
    syncCircuitHeight,
  ])

  // 动态实盘锚定引擎（以规范英文 Key 集交集定位当前周与下周预告）
  const liveNormalEntries = useMemo<CircuitDisplayEntry[]>(() => {
    const rawKeys =
      circuit.normalWarframeKeys.length > 0
        ? circuit.normalWarframeKeys
        : circuit.normalWarframes
    return rawKeys.map((raw, idx) => {
      const canonical = resolveCanonicalCircuitKey('normal', raw)
      const displayName =
        circuit.normalWarframes[idx] ||
        getCircuitItemDisplayName('normal', canonical)
      return { key: canonical, displayName }
    })
  }, [circuit.normalWarframeKeys, circuit.normalWarframes])

  const liveSteelEntries = useMemo<CircuitDisplayEntry[]>(() => {
    const rawKeys =
      circuit.steelPathIncarnonKeys.length > 0
        ? circuit.steelPathIncarnonKeys
        : circuit.steelPathIncarnons
    return rawKeys.map((raw, idx) => {
      const canonical = resolveCanonicalCircuitKey('steel', raw)
      const displayName =
        circuit.steelPathIncarnons[idx] ||
        getCircuitItemDisplayName('steel', canonical)
      return { key: canonical, displayName }
    })
  }, [circuit.steelPathIncarnonKeys, circuit.steelPathIncarnons])

  const normalRotation = useMemo(
    () =>
      anchorCircuitTrack(
        'normal',
        liveNormalEntries.map((e) => e.key),
        resetTargetMs,
      ),
    [liveNormalEntries, resetTargetMs],
  )

  const steelRotation = useMemo(
    () =>
      anchorCircuitTrack(
        'steel',
        liveSteelEntries.map((e) => e.key),
        resetTargetMs,
      ),
    [liveSteelEntries, resetTargetMs],
  )

  const [isPreviewNextWeek, setIsPreviewNextWeek] = useState<boolean>(false)
  const [isCalendarOpen, setIsCalendarOpen] = useState<boolean>(false)
  const [hasOpenedCalendar, setHasOpenedCalendar] = useState<boolean>(false)

  useEffect(() => {
    if (isCalendarOpen && !hasOpenedCalendar) {
      setHasOpenedCalendar(true)
    }
  }, [isCalendarOpen, hasOpenedCalendar])

  // 下周预告展示列表（若某轨道未能锚定则为空数组，界面优雅降级提示）
  const nextNormalEntries = useMemo<CircuitDisplayEntry[]>(
    () =>
      normalRotation.nextWeekItems.map((key) => ({
        key,
        displayName: getCircuitItemDisplayName('normal', key),
      })),
    [normalRotation.nextWeekItems],
  )

  const nextSteelEntries = useMemo<CircuitDisplayEntry[]>(
    () =>
      steelRotation.nextWeekItems.map((key) => ({
        key,
        displayName: getCircuitItemDisplayName('steel', key),
      })),
    [steelRotation.nextWeekItems],
  )

  const displayedNormalEntries = isPreviewNextWeek
    ? nextNormalEntries
    : liveNormalEntries
  const displayedSteelEntries = isPreviewNextWeek
    ? nextSteelEntries
    : liveSteelEntries

  // 1×1 极简徽章态点击快捷打卡：未完成 -> 打卡默认轨 -> 打卡另一轨 -> 全部取消
  const handleBadgeQuickToggle = () => {
    if (bothDone) {
      weeklyCheck.resetAll()
      return
    }
    const primary: CircuitTrackMode = singleMode
    const secondary: CircuitTrackMode =
      singleMode === 'steel' ? 'normal' : 'steel'
    if (!weeklyCheck.isChecked(primary)) {
      weeklyCheck.setChecked(primary, true)
    } else {
      weeklyCheck.setChecked(secondary, true)
    }
  }

  const isNaturalRowAlign = isRowAlignBrowse && !hasPinnedRowHeight
  const shouldRowAlignCollapse =
    isNaturalRowAlign &&
    circuitConfig.autoCollapseWhenDone &&
    settledBothDone &&
    (gridW >= 8 || isSoloInRow)
  const isBadgeMode = isNaturalRowAlign
    ? shouldRowAlignCollapse && gridW <= 2
    : isGridMode && gridW <= 2 && heightTier === 's' // <= 150px 徽章态
  const isStripMode = isNaturalRowAlign
    ? shouldRowAlignCollapse && gridW >= 3
    : isGridMode && gridW >= 3 && heightTier === 's' // <= 150px 极简打卡态（含全清自动收缩）
  const isSingleCol = isNaturalRowAlign
    ? !shouldRowAlignCollapse && gridW <= 4
    : isGridMode && gridW <= 4 && heightTier !== 's' // w<=4 单栏切换；w>=5 左右双栏完全体
  const isHalfWidth = isNaturalRowAlign
    ? !shouldRowAlignCollapse && (gridW === 5 || gridW === 6)
    : isGridMode && (gridW === 5 || gridW === 6) && heightTier !== 's' // w=6 半宽并排态
  const isSpaciousHeight = !isGridMode || isNaturalRowAlign || pixelHeight >= 340

  const showEditAffordance = isEditMode && isGridMode
  const canShowStripEdit = !effectiveEditMode && !hideCardEditButtons

  const stripEditBtnRef = useRef<HTMLButtonElement | null>(null)
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const [stripEditOpen, setStripEditOpen] = useState<boolean>(false)

  useEffect(() => {
    if (!canShowStripEdit || isSettingsOpen || !isStripMode) {
      setStripEditOpen(false)
    }
  }, [canShowStripEdit, isSettingsOpen, isStripMode])

  const renderEditPopoverBody = (close: () => void) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
        <span className="wf-body font-semibold text-[var(--text-primary)]">
          完成后自动收缩
        </span>
        <FlipSwitch
          size="sm"
          checked={circuitConfig.autoCollapseWhenDone}
          onChange={setCircuitAutoCollapseWhenDone}
          ariaLabel="切换普通与钢铁周常全部完成后自动收缩卡片高度"
        />
      </div>

      <div className="space-y-1">
        <span className="wf-body block font-semibold text-[var(--text-primary)]">
          单栏默认展示模式
        </span>
        <JellyRadio<CircuitTrackMode>
          items={CIRCUIT_MODE_ITEMS}
          value={singleMode}
          onChange={setSingleMode}
          size="sm"
          radius={999}
          swell={0.14}
          barge={5}
          gap={8}
          alignFlush
          ariaLabel="无尽回廊单栏默认展示模式"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
          <span className="wf-body font-semibold text-[var(--text-primary)]">
            普通已完成
          </span>
          <FlipSwitch
            size="sm"
            checked={isNormalDone}
            onChange={setNormalDone}
            ariaLabel="切换无尽回廊普通模式本周完成状态"
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
          <span className="wf-body font-semibold text-[var(--text-primary)]">
            钢铁已完成
          </span>
          <FlipSwitch
            size="sm"
            checked={isSteelDone}
            onChange={setSteelDone}
            ariaLabel="切换无尽回廊钢铁之路本周完成状态"
          />
        </div>
      </div>

      <QuickAddAlertButton
        preset={{
          category: 'weeklyTodo',
          weeklyTargets: ['circuitNormal', 'circuitSteel'],
        }}
        onBeforeOpen={close}
      />

      <HideModuleButton
        onHide={() => {
          close()
          setCardVisible('circuit', false)
        }}
      />
    </div>
  )

  const calendarModal =
    hasOpenedCalendar || isCalendarOpen ? (
    <Suspense fallback={null}>
      <LazyCircuitCalendarModal
        open={isCalendarOpen}
        onClose={() => setIsCalendarOpen(false)}
        initialTrack={isSingleCol ? singleMode : 'steel'}
        normalRotation={normalRotation}
        steelRotation={steelRotation}
        tracker={tracker}
      />
    </Suspense>
  ) : null

  // ==================== 态 1：1 × 1 极简徽章打卡态 ====================
  if (isBadgeMode) {
    const badgeVisual = (
      <div className="relative flex flex-col items-center justify-center gap-2">
        <div
          className={`relative flex h-14 w-14 items-center justify-center rounded-full border transition-[background-color,border-color,color,box-shadow] duration-200 ${
            bothDone
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft-hover)] text-[var(--accent)] shadow-[0_0_24px_var(--accent-ring)]'
              : anyDone
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--text-secondary)] group-hover:border-[var(--accent-border)] group-hover:bg-[var(--accent-soft)] group-hover:text-[var(--accent)]'
          }`}
        >
          <GameIcon
            id={singleMode === 'steel' ? 'circuit-steel' : 'circuit-normal'}
            size={28}
          />
          {bothDone && (
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--accent-on-solid)] shadow-xs ring-2 ring-[var(--bg-card)]"
            >
              <Check className="h-2.5 w-2.5 stroke-[2.8]" />
            </span>
          )}
        </div>

        <div className="flex items-center gap-2" aria-hidden="true">
          <span
            className={`h-2 w-2 rounded-full transition-[transform,background-color,box-shadow] duration-200 ${
              isNormalDone
                ? 'scale-110 bg-[var(--accent)] shadow-[0_0_8px_var(--accent-ring)]'
                : 'bg-[var(--border-strong)]'
            }`}
          />
          <span
            className={`h-2 w-2 rounded-full transition-[transform,background-color,box-shadow] duration-200 ${
              isSteelDone
                ? 'scale-110 bg-[var(--accent)] shadow-[0_0_8px_var(--accent-ring)]'
                : 'bg-[var(--border-strong)]'
            }`}
          />
        </div>
      </div>
    )

    return (
      <>
        <section
          className={`relative flex h-full min-h-0 flex-col items-center justify-center overflow-clip rounded-[var(--radius-card)] transition-colors ${
            bothDone
              ? 'bg-[color-mix(in_srgb,var(--accent)_9%,var(--bg-card))]'
              : 'bg-[var(--bg-card)]'
          } ${
            showEditAffordance
              ? 'wf-card-editable cursor-grab select-none border border-[var(--border-strong)] shadow-[var(--shadow-card)] active:cursor-grabbing'
              : bothDone
                ? 'border border-[var(--accent-border)] shadow-[var(--shadow-card)]'
                : 'border border-[var(--border-subtle)] shadow-[var(--shadow-card)]'
          }`}
        >
          {bothDone && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,var(--accent-soft-hover)_0%,transparent_70%)]"
            />
          )}

          {showEditAffordance ? (
            <div
              className="relative z-10 flex h-full w-full items-center justify-center select-none"
              title="无尽回廊 · 按住拖动或拖动边缘调整尺寸"
            >
              <GripVertical
                className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--accent)]"
                aria-hidden="true"
              />
              {isSizeModified && onResetSize && (
                <CardResetSizeButton
                  widthTier="micro"
                  onReset={onResetSize}
                  className="absolute right-2.5 top-2.5"
                />
              )}
              <div className="pointer-events-none">{badgeVisual}</div>
            </div>
          ) : (
            <FloatingTooltip
              title="无尽回廊"
              badge={bothDone ? '双轨完成' : anyDone ? '1 / 2' : '未完成'}
              content={
                <div className="space-y-0.5">
                  <p>
                    普通：{isNormalDone ? '已完成' : '未完成'} · 钢铁：
                    {isSteelDone ? '已完成' : '未完成'}
                  </p>
                  <p className="wf-meta font-semibold text-[var(--accent-text)] tabular-nums">
                    重置倒计时：{countdownText}
                  </p>
                </div>
              }
              toggleOnClick={false}
              onTriggerClick={handleBadgeQuickToggle}
              ariaPressed={bothDone}
              ariaLabel={`无尽回廊，普通${isNormalDone ? '已完成' : '未完成'}，钢铁${isSteelDone ? '已完成' : '未完成'}，点击快捷打卡`}
              triggerClassName="group relative z-10 flex h-full w-full cursor-pointer items-center justify-center rounded-[var(--radius-card)] transition-transform duration-150 active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
            >
              {badgeVisual}
            </FloatingTooltip>
          )}
        </section>
        {calendarModal}
      </>
    )
  }

  // ==================== 态 2：极简打卡态（h <= 5 / 112px，含全清自动收缩态，与双科研高度对称） ====================
  if (isStripMode) {
    const showButtonLabel = gridW >= 8
    const normalMasteredCount = liveNormalEntries.filter((e) =>
      tracker.isMastered('normal', e.key),
    ).length
    const steelMasteredCount = liveSteelEntries.filter((e) =>
      tracker.isMastered('steel', e.key),
    ).length

    const stripTracks: ReadonlyArray<{
      track: CircuitTrack
      label: string
      checked: boolean
      onToggle: () => void
      summary: string | null
    }> = [
      {
        track: 'normal',
        label: '普通回廊',
        checked: isNormalDone,
        onToggle: toggleNormal,
        summary:
          liveNormalEntries.length > 0
            ? `已毕业 ${normalMasteredCount}/${liveNormalEntries.length}`
            : null,
      },
      {
        track: 'steel',
        label: '钢铁回廊',
        checked: isSteelDone,
        onToggle: toggleSteel,
        summary:
          liveSteelEntries.length > 0
            ? `已毕业 ${steelMasteredCount}/${liveSteelEntries.length}`
            : null,
      },
    ]

    return (
      <>
        <section
          className={`relative flex h-full min-h-0 flex-col justify-between overflow-clip rounded-[var(--radius-card)] px-4 py-3 transition-colors ${
            bothDone
              ? 'bg-[color-mix(in_srgb,var(--accent)_4%,var(--bg-card))]'
              : 'bg-[var(--bg-card)]'
          } ${
            showEditAffordance
              ? 'wf-card-editable cursor-grab select-none border border-[var(--border-strong)] shadow-[var(--shadow-card)] active:cursor-grabbing'
              : bothDone
                ? 'border border-[var(--accent-border)] shadow-[var(--shadow-card)]'
                : 'border border-[var(--border-subtle)] shadow-[var(--shadow-card)]'
          }`}
        >
          {/* 顶行：图标 + 标题 + 轮换日历 + 倒计时 + 栏内编辑 */}
          <div className="relative z-10 flex shrink-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <ModuleIconBox iconId="module-circuit" size="strip" />
              <h2
                title="无尽回廊"
                className="wf-title-card shrink-0 whitespace-nowrap text-[var(--text-primary)]"
              >
                无尽回廊
              </h2>
              {showEditAffordance && isSizeModified && onResetSize ? (
                <CardResetSizeButton
                  widthTier={widthTier}
                  onReset={onResetSize}
                  className="wf-edit-pill-in"
                />
              ) : (
                bothDone &&
                gridW >= 8 && (
                  <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    本周全清
                  </span>
                )
              )}
            </div>

            <div
              className={`flex shrink-0 items-center gap-1.5 ${
                showEditAffordance ? 'pointer-events-none select-none' : ''
              }`}
              data-no-drag={showEditAffordance ? undefined : 'true'}
            >
              <button
                type="button"
                disabled={showEditAffordance}
                onClick={() => setIsCalendarOpen(true)}
                aria-label="打开轮换日历"
                title="打开全周期轮换日历与已毕业图鉴"
                className="wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]"
              >
                <CalendarDays
                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                  aria-hidden="true"
                />
                {gridW >= 6 && <span>轮换日历</span>}
              </button>

              {gridW >= 6 && (
                <span
                  title="每周北京时间周一 08:00 重置"
                  className="wf-header-timer"
                >
                  <Clock
                    className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                    aria-hidden="true"
                  />
                  <span>{countdownText}</span>
                </span>
              )}

              {canShowStripEdit ? (
                <button
                  ref={stripEditBtnRef}
                  type="button"
                  onClick={() => setStripEditOpen((prev) => !prev)}
                  aria-expanded={stripEditOpen}
                  aria-label="无尽回廊卡片设置"
                  title="无尽回廊设置"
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

          {/* 底行：普通 / 钢铁双块横向并排（与科研极简态对称，展示本周已选目标摘要） */}
          <div
            className={`relative z-10 mt-1.5 grid min-h-0 flex-1 grid-cols-2 gap-2 ${
              showEditAffordance ? 'pointer-events-none select-none' : ''
            }`}
            data-no-drag={showEditAffordance ? undefined : 'true'}
          >
            {stripTracks.map((item) => (
              <button
                key={item.track}
                type="button"
                disabled={showEditAffordance}
                aria-pressed={item.checked}
                aria-label={`${item.label}本周打卡，当前${item.checked ? '已完成' : '未完成'}`}
                onClick={item.onToggle}
                className={`flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-panel)] border px-3 py-1.5 text-left transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                  item.checked
                    ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_7%,var(--bg-panel))]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-hover)]'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-chip)] transition-colors ${
                      item.checked
                        ? 'bg-[var(--accent-soft-hover)] text-[var(--accent)]'
                        : 'bg-[var(--bg-card)] text-[var(--accent)]'
                    }`}
                  >
                    <GameIcon
                      id={
                        item.track === 'steel'
                          ? 'circuit-steel'
                          : 'circuit-normal'
                      }
                      size={15}
                    />
                  </span>
                  <div className="flex min-w-0 flex-1 items-baseline gap-2">
                    <span className="wf-title-sub shrink-0 whitespace-nowrap text-[var(--text-primary)]">
                      {gridW >= 8 ? item.label : item.track === 'steel' ? '钢铁' : '普通'}
                    </span>
                    {item.summary && gridW >= 8 && (
                      <span
                        title={item.summary}
                        className="wf-meta truncate text-[var(--text-secondary)] tabular-nums"
                      >
                        {item.summary}
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-full font-semibold transition-colors ${
                    showButtonLabel ? 'wf-meta h-6 px-2.5 leading-none' : 'h-6 w-6'
                  } ${
                    item.checked
                      ? 'border-0 bg-[var(--accent-solid)] text-[var(--accent-on-solid)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Check
                    className={`h-3 w-3 ${
                      item.checked ? 'stroke-[2.75]' : 'opacity-65'
                    }`}
                  />
                  {showButtonLabel && (
                    <span>{item.checked ? '已完成' : '本周打卡'}</span>
                  )}
                </span>
              </button>
            ))}
          </div>

          {canShowStripEdit && stripEditOpen && (
            <StripEditPopover
              anchorEl={stripEditBtnRef.current}
              title="无尽回廊设置"
              widthClassName="w-[min(17.5rem,calc(100vw-24px))]"
              fallbackWidth={272}
              fallbackHeight={240}
              onClose={() => setStripEditOpen(false)}
            >
              {renderEditPopoverBody(() => setStripEditOpen(false))}
            </StripEditPopover>
          )}
        </section>
        {calendarModal}
      </>
    )
  }

  // ==================== 态 3 & 4：展开双栏完全体 & 单栏紧凑态 ====================
  const activeSingleChecked = singleMode === 'steel' ? isSteelDone : isNormalDone
  const toggleActiveSingle = singleMode === 'steel' ? toggleSteel : toggleNormal

  const renderTrackCheckButton = (
    label: string,
    checked: boolean,
    onClick: () => void,
    compact = false,
  ) => (
    <button
      type="button"
      aria-pressed={checked}
      aria-label={
        checked
          ? `取消无尽回廊${label}本周完成标记`
          : `标记无尽回廊${label}本周已完成`
      }
      title={checked ? `${label}本周已完成（点击取消）` : `标记${label}本周已完成`}
      onClick={onClick}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[0.92] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
        compact ? 'h-6 w-6' : 'h-7 w-7'
      } ${
        checked
          ? 'border-transparent bg-[var(--accent-solid)] text-[var(--accent-on-solid)] shadow-[0_0_0_2px_var(--accent-ring)] hover:bg-[var(--accent-solid-hover)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]'
      }`}
    >
      <Check
        className={`transition-transform duration-150 ${
          compact ? 'h-3 w-3' : 'h-3.5 w-3.5'
        } ${checked ? 'scale-100 stroke-[2.75]' : 'scale-90 opacity-65'}`}
      />
    </button>
  )

  const previewToggleButton = (
    <button
      type="button"
      aria-pressed={isPreviewNextWeek}
      onClick={() => setIsPreviewNextWeek((prev) => !prev)}
      title={
        isPreviewNextWeek
          ? '返回查看本周无尽回廊'
          : '原地预览下周普通与钢铁轮换'
      }
      className={`wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full font-semibold transition-colors ${
        isHalfWidth ? 'px-2' : 'px-2.5'
      } ${
        isPreviewNextWeek
          ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)] hover:bg-[var(--accent-solid-hover)]'
          : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]'
      }`}
    >
      {isPreviewNextWeek ? (
        <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <Eye className="h-3 w-3 shrink-0 text-[var(--accent)]" aria-hidden="true" />
      )}
      <span>
        {isPreviewNextWeek
          ? isHalfWidth
            ? '本周'
            : '返回本周'
          : isHalfWidth
            ? '下周'
            : '下周预告'}
      </span>
    </button>
  )

  const calendarOpenButton = (
    <button
      type="button"
      onClick={() => setIsCalendarOpen(true)}
      title="查看完整轮换日历与永久已毕业图鉴"
      className={`wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)] ${
        isHalfWidth ? 'px-2' : 'px-2.5'
      }`}
    >
      <CalendarDays
        className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
        aria-hidden="true"
      />
      <span>{isHalfWidth ? '日历' : '轮换日历'}</span>
    </button>
  )

  const headerRight = isSingleCol ? (
    <div className="flex items-center gap-1.5">
      <RubberSegment<CircuitTrackMode>
        items={CIRCUIT_MODE_ITEMS}
        value={singleMode}
        onChange={setSingleMode}
        size="sm"
        radius={999}
        inset={2}
        stretch={70}
        squash={2}
        equalSlots
        disabled={showEditAffordance}
        aria-label="无尽回廊模式切换"
        className="[--rs-h:24px] [--rs-font:10.5px] [--rs-pad:7px] [--rs-min:30px]"
      />
      {renderTrackCheckButton(
        singleMode === 'steel' ? '钢铁' : '普通',
        activeSingleChecked,
        toggleActiveSingle,
      )}
    </div>
  ) : (
    <div className="flex items-center gap-1.5">
      {previewToggleButton}
      {calendarOpenButton}
      <span title="每周北京时间周一 08:00 重置" className="wf-header-timer">
        <Clock
          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
          aria-hidden="true"
        />
        <span>{countdownText}</span>
      </span>
    </div>
  )

  const hasAnyData =
    liveNormalEntries.length > 0 || liveSteelEntries.length > 0

  const normalTotalCount = useMemo(
    () => Math.max(1, getAllCircuitKeys('normal').length),
    [],
  )
  const steelTotalCount = useMemo(
    () => Math.max(1, getAllCircuitKeys('steel').length),
    [],
  )
  const normalMasteredTotal = tracker.getMasteredCount('normal')
  const steelMasteredTotal = tracker.getMasteredCount('steel')

  const renderCollectionProgressPanel = () => {
    const normalPct = Math.min(
      100,
      (normalMasteredTotal / normalTotalCount) * 100,
    )
    const steelPct = Math.min(
      100,
      (steelMasteredTotal / steelTotalCount) * 100,
    )

    return (
      <button
        type="button"
        data-no-drag="true"
        onClick={() => setIsCalendarOpen(true)}
        title="点击打开无尽回廊轮换日历与图鉴"
        aria-label={`查看无尽回廊收集进度：普通战甲 ${normalMasteredTotal}/${normalTotalCount}，钢铁灵化 ${steelMasteredTotal}/${steelTotalCount}，点击打开轮换日历`}
        className={`group flex-1 cursor-pointer flex-col justify-center gap-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-3 text-left transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)] ${
          isGridMode ? 'flex' : 'hidden sm:flex'
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="wf-body font-semibold text-[var(--text-primary)]">
              普通战甲
            </span>
            <span className="inline-flex items-baseline gap-1 tabular-nums">
              <span className="text-[15px] font-semibold leading-none text-[var(--text-primary)]">
                <SlidingNumber value={normalMasteredTotal} />
              </span>
              <span className="wf-meta text-[var(--text-secondary)]">
                / {normalTotalCount}
              </span>
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300"
              style={{ width: `${normalPct.toFixed(1)}%` }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="wf-body font-semibold text-[var(--text-primary)]">
              钢铁灵化
            </span>
            <span className="inline-flex items-baseline gap-1 tabular-nums">
              <span className="text-[15px] font-semibold leading-none text-[var(--text-primary)]">
                <SlidingNumber value={steelMasteredTotal} />
              </span>
              <span className="wf-meta text-[var(--text-secondary)]">
                / {steelTotalCount}
              </span>
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]">
            <div
              className="h-full rounded-full bg-[var(--highlight)] transition-[width] duration-300"
              style={{ width: `${steelPct.toFixed(1)}%` }}
            />
          </div>
        </div>
      </button>
    )
  }

  const renderItemRow = (
    track: CircuitTrack,
    entry: CircuitDisplayEntry,
    idx: number,
  ) => {
    const isSteel = track === 'steel'
    const mastered = tracker.isMastered(track, entry.key)
    const canonicalKey = resolveCanonicalCircuitKey(track, entry.key)
    const isWatchedHit =
      (isSteel
        ? watchedSteelSet.has(canonicalKey)
        : watchedNormalSet.has(canonicalKey)) &&
      (!circuitAlert.ignoreMastered || !mastered)
    const hardToFarm = !isSteel && isHardToFarmWarframe(entry.key)
    const variantHint = isSteel ? getIncarnonVariantHint(entry.key) : null
    const slotKey = `${track}-slot-${idx}`

    const handleToggleMastered = () => {
      tracker.toggleMastered(track, entry.key)
      triggerElasticRowNudge(rowRefs.current.get(slotKey) ?? null)
    }

    return (
      <button
        key={slotKey}
        ref={(el) => {
          if (el) {
            rowRefs.current.set(slotKey, el)
          } else {
            rowRefs.current.delete(slotKey)
          }
        }}
        type="button"
        data-no-drag="true"
        data-half-width={isHalfWidth ? 'true' : 'false'}
        aria-pressed={mastered}
        aria-label={
          mastered
            ? `取消 ${entry.displayName} 已毕业`
            : `标记 ${entry.displayName} 已毕业`
        }
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleToggleMastered}
        onMouseEnter={
          isSteel
            ? (e) =>
                materialsTooltip.show(
                  entry.key,
                  entry.displayName,
                  e.currentTarget,
                )
            : undefined
        }
        onMouseLeave={isSteel ? materialsTooltip.hide : undefined}
        onFocus={
          isSteel
            ? (e) => {
                if (e.currentTarget.matches(':focus-visible')) {
                  materialsTooltip.show(
                    entry.key,
                    entry.displayName,
                    e.currentTarget,
                  )
                }
              }
            : undefined
        }
        onBlur={isSteel ? materialsTooltip.hide : undefined}
        className={`wf-circuit-row group flex w-full shrink-0 cursor-pointer select-none items-center justify-between gap-2 rounded-[var(--radius-item)] border text-left active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${
          mastered
            ? 'border-[var(--border-hairline)] bg-[var(--bg-item)]/60 hover:bg-[var(--bg-panel-hover)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-item)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
        }`}
      >
        <div
          className={`flex min-w-0 flex-1 items-center ${
            isHalfWidth ? 'gap-2' : 'gap-2.5'
          }`}
        >
          {/* 序号微标 */}
          <span
            className={`wf-circuit-row-index wf-micro inline-flex shrink-0 items-center justify-center rounded-full ${
              mastered
                ? 'bg-[var(--bg-panel)] text-[var(--text-muted)]'
                : isSteel
                  ? 'bg-[var(--highlight-soft)] text-[var(--highlight-text)]'
                  : 'bg-[var(--bg-panel)] text-[var(--text-secondary)]'
            }`}
          >
            {idx + 1}
          </span>

          {/* 名称 + 轻元信息（单行防折行，平滑响应下周预告挤压字号；仅文字区轻淡切，绝不重挂按钮节点） */}
          <div
            key={isPreviewNextWeek ? 'next' : 'cur'}
            className="wf-tab-fade flex min-w-0 flex-1 flex-nowrap items-baseline gap-x-1.5"
          >
            <span
              className="wf-circuit-row-title wf-elastic-strike shrink-0 max-w-full truncate font-semibold text-[var(--text-primary)]"
              data-checked={mastered ? 'true' : 'false'}
            >
              {entry.displayName}
            </span>

            {isWatchedHit && (
              <span
                title={isPreviewNextWeek ? '已关注（下周预告）' : '已关注（本周已到货）'}
                aria-label="已关注"
                className="inline-flex shrink-0 items-center self-center text-[var(--sem-amber)]"
              >
                <Star size={12} className="fill-current" aria-hidden="true" />
              </span>
            )}

            {variantHint && (
              <span
                title={variantHint}
                className={`wf-circuit-row-hint wf-meta-tag min-w-0 flex-1 truncate ${
                  mastered ? 'opacity-60' : 'opacity-100'
                }`}
              >
                {variantHint}
              </span>
            )}

            {hardToFarm && !mastered && (
              <span className="wf-chip wf-chip-highlight min-h-[18px] shrink-0 px-1.5 py-0 text-[11px]">
                {isHalfWidth ? '难刷' : '本体难刷'}
              </span>
            )}
          </div>
        </div>

        {/* 右侧：钢铁侵袭同款即时弹性勾选确认指示器 */}
        <div className="flex shrink-0 items-center gap-1.5">
          {mastered && !isHalfWidth && (
            <span className="wf-badge bg-[var(--bg-panel)] text-[var(--text-muted)]">
              已毕业
            </span>
          )}
          <ElasticCheckboxIndicator checked={mastered} decorative />
        </div>
      </button>
    )
  }

  const renderTrackColumn = (
    track: CircuitTrack,
    title: string,
    entries: readonly CircuitDisplayEntry[],
    checked: boolean,
    onToggle: () => void,
    groupCode: string | null,
    isTrackMatched: boolean,
    reserveBannerClearance = true,
    shrinkToFit = false,
  ) => {
    const isSteel = track === 'steel'
    const allMastered = tracker.isWeekFullyMastered(
      track,
      entries.map((e) => e.key),
    )

    return (
      <div
        className={`flex min-h-0 min-w-0 flex-col overflow-x-hidden rounded-[var(--radius-panel)] border transition-[background-color,border-color] duration-150 ease-out ${
          shrinkToFit ? 'shrink-0' : ''
        } ${
          isPreviewNextWeek
            ? 'border-dashed border-[var(--accent-border)] bg-[var(--bg-panel)]'
            : checked
              ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_5%,var(--bg-panel))]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
        } ${isHalfWidth ? 'px-2 py-2.5' : isSpaciousHeight ? 'p-2.5' : 'px-2.5 py-2'}`}
      >
        {/* 轨道头部 */}
        <div className="flex h-6 shrink-0 items-center justify-between gap-1.5 px-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`inline-flex shrink-0 items-center justify-center ${
                checked || isSteel
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <GameIcon
                id={isSteel ? 'circuit-steel' : 'circuit-normal'}
                size={15}
              />
            </span>
            <span className="wf-title-sub shrink-0 whitespace-nowrap text-[var(--text-primary)]">
              {title}
            </span>
            {groupCode && (
              <span className="wf-meta-tag shrink-0">
                {groupCode} 组
              </span>
            )}
            {allMastered && (
              <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)]">
                {isHalfWidth
                  ? '全毕业'
                  : isPreviewNextWeek
                    ? '下周全毕业 · 可跳过'
                    : '本周全毕业 · 可跳过'}
              </span>
            )}
          </div>

          <div
            className={`transition-opacity duration-150 ${
              isPreviewNextWeek
                ? 'pointer-events-none opacity-0'
                : 'opacity-100'
            }`}
            aria-hidden={isPreviewNextWeek}
          >
            {renderTrackCheckButton(title, checked, onToggle, true)}
          </div>
        </div>

        {/* 条目区（双栏并排时左侧普通 3 战甲采用温和舒展高度与间距收窄左下空白，且与底部下周预告叠层保留 ~54px 安全间距；右侧钢铁组保留原有预告挤压动效） */}
        {isPreviewNextWeek && !isTrackMatched ? (
          <div className="wf-meta mb-12 mt-2 flex flex-1 items-center justify-center rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]/60 px-3 py-6 text-center text-[var(--text-secondary)]">
            当前实盘周组未收录，暂无法推算下周{title}轮换
          </div>
        ) : (
          <div
            data-squeezed={isSteel && isPreviewNextWeek ? 'true' : 'false'}
            data-normal-relaxed="false"
            data-banner-clearance={
              isSteel && reserveBannerClearance ? 'true' : 'false'
            }
            data-single-normal-clearance={
              !isSteel && isSingleCol && isPreviewNextWeek && reserveBannerClearance
                ? 'true'
                : 'false'
            }
            className={`wf-circuit-list mt-2 flex flex-col justify-start overflow-x-hidden px-1 ${
              isRowAlignBrowse || shrinkToFit
                ? 'flex-auto'
                : 'wf-scroll-area min-h-0 flex-1 overflow-y-auto'
            } ${!isPreviewNextWeek && checked ? 'opacity-65' : 'opacity-100'}`}
          >
            {entries.map((entry, idx) => renderItemRow(track, entry, idx))}
          </div>
        )}
      </div>
    )
  }

  const previewBannerOverlay = (
    <div
      data-open={isPreviewNextWeek ? 'true' : 'false'}
      aria-hidden={!isPreviewNextWeek}
      inert={!isPreviewNextWeek ? true : undefined}
      className="wf-circuit-preview-banner flex min-h-[40px] items-center justify-between gap-2 px-3 py-2"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="wf-badge bg-[var(--accent-solid)] text-[var(--accent-on-solid)]">
          下周预告
        </span>
        <span className="wf-meta truncate font-semibold text-[var(--text-primary)] tabular-nums">
          将于 {formatBeijingShortDateTime(resetTargetMs)} 生效
        </span>
      </div>
      {!isSingleCol && (
        <span className="wf-meta shrink-0 text-[var(--text-secondary)]">
          预告态可提前勾选「已毕业」
        </span>
      )}
    </div>
  )

  return (
    <>
      <CardShell
        title="无尽回廊"
        iconId="module-circuit"
        headerRight={headerRight}
        bodyClassName={
          isRowAlignBrowse
            ? 'flex flex-1 flex-col'
            : 'flex min-h-0 flex-col overflow-clip'
        }
        editConfig={{
          label: '无尽回廊模式与打卡设置',
          popoverTitle: '无尽回廊设置',
          renderPopover: ({ close }) => renderEditPopoverBody(close),
        }}
        isLoading={isLoading && !hasAnyData}
        error={!hasAnyData ? error : null}
        onRetry={onRetry}
        isEditMode={isEditMode}
        isGridMode={isGridMode}
      >
        {!hasAnyData ? (
          <div className="wf-body rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 py-8 text-center text-[var(--text-secondary)]">
            暂无本周无尽回廊数据
          </div>
        ) : isSingleCol ? (
          /* 单栏紧凑态（w<=2） */
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                {previewToggleButton}
                {calendarOpenButton}
              </div>
              <span
                title="每周北京时间周一 08:00 重置"
                className="wf-header-timer"
              >
                <Clock
                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span>{countdownText}</span>
              </span>
            </div>

            <div className="wf-circuit-stage flex min-h-0 flex-1 flex-col">
              <div className="flex min-h-0 flex-1 flex-col">
                {singleMode === 'steel'
                  ? renderTrackColumn(
                      'steel',
                      '钢铁',
                      displayedSteelEntries,
                      isSteelDone,
                      toggleSteel,
                      isPreviewNextWeek
                        ? steelRotation.nextWeekGroup
                        : steelRotation.currentGroup,
                      steelRotation.matched,
                    )
                  : renderTrackColumn(
                      'normal',
                      '普通',
                      displayedNormalEntries,
                      isNormalDone,
                      toggleNormal,
                      isPreviewNextWeek
                        ? normalRotation.nextWeekGroup
                        : normalRotation.currentGroup,
                      normalRotation.matched,
                    )}
              </div>
              {previewBannerOverlay}
            </div>
          </div>
        ) : (
          /* 双栏完全体（w=3 半宽采用微倾双栏防拥挤，w>=4 均衡双栏；红框从底部覆盖于灰栏之上，零位移） */
          <div className="wf-circuit-stage flex min-h-0 flex-1 flex-col">
            <div
              className={`grid min-h-0 flex-1 ${
                isHalfWidth
                  ? 'grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] gap-2'
                  : isGridMode
                    ? 'grid-cols-2 gap-3'
                    : 'grid-cols-1 gap-3 sm:grid-cols-2'
              }`}
            >
              <div className="flex min-h-0 min-w-0 flex-col gap-2.5">
                {renderTrackColumn(
                  'normal',
                  '普通',
                  displayedNormalEntries,
                  isNormalDone,
                  toggleNormal,
                  isPreviewNextWeek
                    ? normalRotation.nextWeekGroup
                    : normalRotation.currentGroup,
                  normalRotation.matched,
                  false,
                  true,
                )}
                {renderCollectionProgressPanel()}
              </div>
              {renderTrackColumn(
                'steel',
                '钢铁',
                displayedSteelEntries,
                isSteelDone,
                toggleSteel,
                isPreviewNextWeek
                  ? steelRotation.nextWeekGroup
                  : steelRotation.currentGroup,
                steelRotation.matched,
                true,
              )}
            </div>
            {previewBannerOverlay}
          </div>
        )}
      </CardShell>
      {calendarModal}
      <IncarnonMaterialsTooltip active={materialsTooltip.active} />
    </>
  )
}
