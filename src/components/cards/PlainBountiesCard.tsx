import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { Clock, RefreshCw, Search, Star, X } from 'lucide-react'
import {
  resolveInheritedMissionFilter,
  resolveInheritedMissionList,
  resolvePlainBountyMissionTag,
  sortMissionTypeLabels,
  toggleStringInList,
} from '../../constants/missionTypeOrder'
import { useDataSourceHealth } from '../../hooks/useDataSourceHealth'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import { useShortCardBalance } from '../../hooks/useShortCardBalance'
import type {
  OpenWorldCycleItem,
  OpenWorldId,
} from '../../services/parsers/types'
import {
  createDefaultBountySubFilter,
  resolveAggregateSubGrid,
  type BountyRewardDisplayMode,
  type BountySubFilter,
  type DeimosNarrowTab,
  type PlainBountySubId,
} from '../../store/defaultLayouts'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import type {
  OpenWorldBountyId,
  OpenWorldBountyJob,
} from '../../types/endgame'
import { formatCountdown } from '../../utils/time'
import {
  CetusBountyIcon,
  DeimosBountyIcon,
  SolarisBountyIcon,
} from '../icons/EndgameIcons'
import { GameIcon } from '../icons/GameIcon'
import {
  resolveCustomGameIcon,
  type BountyIconId,
} from '../icons/iconRegistry'
import { AnimatedList } from '../ui/AnimatedList'
import { AutoHeight } from '../ui/AutoHeight'
import { BountySubFilterPopover } from '../ui/AreaBountySubFilterPopover'
import {
  BountyRewardsInlineList,
  bountyHasFocusedReward,
  bountyHasMatchingReward,
  bountyMatchesSubFilter,
} from '../ui/BountyRewardsPopover'
import { DragGripHandle, DragReorderList } from '../ui/DragReorderList'
import { FlipSwitch } from '../ui/FlipSwitch'
import { MissionFilterHighlightPopover } from '../ui/MissionFilterHighlightPopover'
import { RubberSegment, type RubberSegmentItem } from '../ui/RubberSegment'
import { HideModuleButton, QuickAddAlertButton } from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface PlainBountiesCardProps {
  cycleByWorldId: ReadonlyMap<OpenWorldId, OpenWorldCycleItem>
  nowMs: number
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

interface PlainSubMeta {
  id: PlainBountySubId
  storeKey: OpenWorldBountyId
  iconId: BountyIconId
  title: string
  renderIcon: (className?: string) => ReactNode
}

const PLAIN_SUB_META: Record<PlainBountySubId, PlainSubMeta> = {
  cetus: {
    id: 'cetus',
    storeKey: 'cetus',
    iconId: 'plain-cetus',
    title: '夜灵平野',
    renderIcon: (className = 'h-3.5 w-3.5') => (
      <GameIcon
        id="plain-cetus"
        size={className.includes('h-3 w-3') ? 12 : 14}
        fallback={<CetusBountyIcon className={className} />}
      />
    ),
  },
  solaris: {
    id: 'solaris',
    storeKey: 'vallis',
    iconId: 'plain-vallis',
    title: '奥布山谷',
    renderIcon: (className = 'h-3.5 w-3.5') => (
      <GameIcon
        id="plain-vallis"
        size={className.includes('h-3 w-3') ? 12 : 14}
        fallback={<SolarisBountyIcon className={className} />}
      />
    ),
  },
  deimos: {
    id: 'deimos',
    storeKey: 'cambion',
    iconId: 'plain-deimos',
    title: '魔胎之境',
    renderIcon: (className = 'h-3.5 w-3.5') => (
      <GameIcon
        id="plain-deimos"
        size={className.includes('h-3 w-3') ? 12 : 14}
        fallback={<DeimosBountyIcon className={className} />}
      />
    ),
  },
}

/* 平原赏金生态周期胶囊统一消费编辑级语义色（.wf-sem-badge[data-sem-tone]） */

const DEIMOS_TAB_ITEMS: ReadonlyArray<{
  value: DeimosNarrowTab
  label: string
}> = [
  { value: 'bounty', label: '赏金' },
  { value: 'vault', label: '隔离库' },
]

const GRID_COLS_CLASS: Record<1 | 2 | 3, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
}

const REWARD_DISPLAY_MODE_ITEMS: readonly RubberSegmentItem<BountyRewardDisplayMode>[] =
  [
    { value: 'default', label: '默认' },
    { value: 'important', label: '重要' },
    { value: 'all', label: '全部' },
  ]

const DEFAULT_INLINE_REWARD_SPEC = {
  maxInlineCount: 3,
  wrapInline: false,
  maxInlineLines: undefined,
} as const

/** 选项 3：魔胎底部 2 条高阶赏金（第 5 阶普通 + 钢铁阶）放宽至 5 项并严格封顶 2 行 */
const DEIMOS_HIGH_TIER_BALANCED_SPEC = {
  maxInlineCount: 5,
  wrapInline: true,
  maxInlineLines: 2,
} as const

interface BalancedPlainBountyListProps {
  listKey: string
  items: readonly OpenWorldBountyJob[]
  isSingleRow: boolean
  balanceEnabled: boolean
  maxGapPx: number
  maxItemPadYDeltaPx: number
  maxSurplusPx: number
  resetKey: string
  ariaLabel: string
  renderItem: (
    job: OpenWorldBountyJob,
    jobIndex: number,
    itemPadYDeltaPx: number,
  ) => ReactNode
}

function BalancedPlainBountyList({
  listKey,
  items,
  isSingleRow,
  balanceEnabled,
  maxGapPx,
  maxItemPadYDeltaPx,
  maxSurplusPx,
  resetKey,
  ariaLabel,
  renderItem,
}: BalancedPlainBountyListProps) {
  const balance = useShortCardBalance({
    enabled: balanceEnabled && items.length > 0,
    itemCount: items.length,
    baseGapPx: 6,
    maxGapPx,
    maxItemPadYDeltaPx,
    maxSurplusPx,
    resetKey,
  })
  const scrollFadeRef = useScrollEdgeFade<HTMLDivElement>(isSingleRow)
  const mergedContainerRef = useCallback(
    (node: HTMLDivElement | null) => {
      balance.containerRef(node)
      scrollFadeRef(node)
    },
    [balance.containerRef, scrollFadeRef],
  )

  const listNode = (
    <AnimatedList<OpenWorldBountyJob>
      key={listKey}
      items={items}
      getItemKey={(job) => job.id}
      frame={false}
      unstyledItems
      displayScrollbar={false}
      fillHeight={false}
      animation="slide"
      stagger={0.02}
      showGradients={false}
      fadeSize={24}
      radius={8}
      gap={balance.gapPx}
      selectOnHover
      clearOnLeave
      enableArrowNavigation={false}
      ariaLabel={ariaLabel}
      renderItem={(job, jobIndex) =>
        renderItem(job, jobIndex, balance.itemPadYDeltaPx)
      }
    />
  )

  return (
    <div
      ref={mergedContainerRef}
      className={
        isSingleRow
          ? 'wf-scroll-area wf-scroll-fade flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto'
          : 'flex min-h-0 flex-1 flex-col'
      }
    >
      <div ref={balance.contentRef}>{listNode}</div>
    </div>
  )
}

function formatStandingValue(amount: number, unit: '声望' | '母亲代币'): string {
  if (amount <= 0) return `-- ${unit}`
  return `${amount.toLocaleString('zh-CN')} ${unit}`
}

function SubGridScrollArea({
  enabled,
  children,
}: {
  enabled: boolean
  children: ReactNode
}) {
  const scrollFadeRef = useScrollEdgeFade<HTMLDivElement>(enabled)
  if (!enabled) {
    return <div>{children}</div>
  }
  return (
    <div
      ref={scrollFadeRef}
      className="wf-scroll-area wf-scroll-fade min-h-0 flex-1 overflow-y-auto pr-1"
    >
      {children}
    </div>
  )
}

export function PlainBountiesCard({
  cycleByWorldId,
  nowMs,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: PlainBountiesCardProps) {
  const { gridW, pixelHeight, isRowAlignBrowse, isFixedGridHeight } =
    useCardLayout()
  const isCompactH = isFixedGridHeight && pixelHeight <= 320
  const showEditAffordance = isEditMode && isGridMode

  const openWorldBounties = useEndgameDataStore((s) => s.openWorldBounties)
  const isInitialLoading = useEndgameDataStore((s) => s.isInitialLoading)
  const worldStateError = useEndgameDataStore(
    (s) => s.worldStateError ?? s.parseErrors.openWorldBounties,
  )

  const config = useLayoutStore((s) => s.plainBountiesConfig)
  const setPlainBountiesOrder = useLayoutStore((s) => s.setPlainBountiesOrder)
  const setPlainBountySubVisible = useLayoutStore(
    (s) => s.setPlainBountySubVisible,
  )
  const setPlainBountiesRewardDisplayMode = useLayoutStore(
    (s) => s.setPlainBountiesRewardDisplayMode,
  )
  const setPlainBountiesShowRareRewards = useLayoutStore(
    (s) => s.setPlainBountiesShowRareRewards,
  )
  const setPlainBountiesShowUncommonRewards = useLayoutStore(
    (s) => s.setPlainBountiesShowUncommonRewards,
  )
  const setPlainBountiesShowCommonRewards = useLayoutStore(
    (s) => s.setPlainBountiesShowCommonRewards,
  )
  const setPlainBountiesHighlightedMissions = useLayoutStore(
    (s) => s.setPlainBountiesHighlightedMissions,
  )
  const updatePlainBountySubFilter = useLayoutStore(
    (s) => s.updatePlainBountySubFilter,
  )
  const resetPlainBountySubFilter = useLayoutStore(
    (s) => s.resetPlainBountySubFilter,
  )
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const rewardDisplayMode: BountyRewardDisplayMode =
    config.rewardDisplayMode ?? (config.expandAllRewards ? 'all' : 'default')
  const isAllRewardMode = rewardDisplayMode === 'all'

  const [deimosTab, setDeimosTab] = useState<DeimosNarrowTab>('bounty')
  const [rewardQuery, setRewardQuery] = useState<string>('')
  const [headerSelectedMissions, setHeaderSelectedMissions] = useState<
    string[]
  >([])
  const parentHighlightedMissions = config.highlightedMissions ?? []
  const trimmedRewardQuery = rewardQuery.trim()
  const hasRewardQuery = trimmedRewardQuery.length > 0

  const hiddenSet = useMemo(() => new Set(config.hidden), [config.hidden])

  const visibleSubs = useMemo(
    () => config.order.filter((id) => !hiddenSet.has(id)),
    [config.order, hiddenSet],
  )

  const { cols, subSpan } = resolveAggregateSubGrid(
    'three',
    gridW,
    visibleSubs.length,
    isGridMode,
  )

  const isSingleRow = isFixedGridHeight && visibleSubs.length <= cols

  // 检查是否存在显示 7 条及以上常规赏金的平野/山谷同伴（供魔胎选项 3 守门判定）
  const hasSevenJobPlainCompanion = useMemo(() => {
    if (cols !== 3 || visibleSubs.length !== 3) return false
    return visibleSubs.some((subId) => {
      if (subId === 'deimos') return false
      const hub = openWorldBounties[PLAIN_SUB_META[subId].storeKey]
      const subFilter =
        config.subFilters?.[subId] ?? createDefaultBountySubFilter()
      const missionState = resolveInheritedMissionFilter(
        headerSelectedMissions,
        subFilter.selectedMissions ?? [],
      )
      const rawJobs = [...hub.normalJobs, ...hub.steelPathJobs, ...hub.specialJobs]
      const visibleCount = rawJobs.filter((job) => {
        if (
          missionState.effective.length > 0 &&
          !missionState.effective.includes(resolvePlainBountyMissionTag(job))
        ) {
          return false
        }
        if (!bountyMatchesSubFilter(job.rewards, subFilter)) return false
        if (
          hasRewardQuery &&
          !bountyHasMatchingReward(job.rewards, trimmedRewardQuery)
        ) {
          return false
        }
        return true
      }).length
      return visibleCount >= 7
    })
  }, [
    cols,
    visibleSubs,
    openWorldBounties,
    config.subFilters,
    headerSelectedMissions,
    hasRewardQuery,
    trimmedRewardQuery,
  ])

  const allHeaderMissionOptions = useMemo(() => {
    const activeSet = new Set<string>()
    for (const subId of visibleSubs) {
      for (const job of openWorldBounties[PLAIN_SUB_META[subId].storeKey].allJobs) {
        activeSet.add(resolvePlainBountyMissionTag(job))
      }
    }
    return sortMissionTypeLabels(
      [...activeSet, ...headerSelectedMissions, ...parentHighlightedMissions],
      activeSet,
    )
  }, [
    visibleSubs,
    openWorldBounties,
    headerSelectedMissions,
    parentHighlightedMissions,
  ])

  // 统一外卡平原赏金刷新倒计时（取当前生效的平原赏金周期）
  const unifiedExpiryMs = useMemo(() => {
    for (const subId of visibleSubs) {
      const exp = openWorldBounties[PLAIN_SUB_META[subId].storeKey].expiryMs
      if (exp !== null) return exp
    }
    return (
      openWorldBounties.cetus.expiryMs ??
      openWorldBounties.vallis.expiryMs ??
      openWorldBounties.cambion.expiryMs
    )
  }, [visibleSubs, openWorldBounties])

  const totalJobsCount = useMemo(
    () =>
      visibleSubs.reduce(
        (sum, subId) =>
          sum + openWorldBounties[PLAIN_SUB_META[subId].storeKey].allJobs.length,
        0,
      ),
    [visibleSubs, openWorldBounties],
  )

  const bountyCountdown = formatCountdown(unifiedExpiryMs, nowMs, {
    padHours: false,
  })

  const isNarrowCard = isGridMode && gridW <= 4
  const dataHealth = useDataSourceHealth()
  const rewardsStatus = dataHealth.rewards.status
  const showRewardsDegradedHint =
    totalJobsCount > 0 &&
    (rewardsStatus === 'error' ||
      rewardsStatus === 'stale' ||
      rewardsStatus === 'fallback')

  const headerRight = (
    <div className="flex items-center gap-1.5">
      {showRewardsDegradedHint && (
        <button
          type="button"
          data-no-drag="true"
          onClick={onRetry}
          title={
            rewardsStatus === 'error'
              ? '赏金奖励表拉取失败，点击重试'
              : rewardsStatus === 'fallback'
                ? '远端奖励表暂不可用，当前展示内置离线快照，点击重试'
                : '远端奖励表暂不可用，当前展示本地缓存，点击重试'
          }
          className="wf-status-warning-pill wf-micro inline-flex h-[22px] shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 font-semibold transition"
        >
          <RefreshCw className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          <span>
            {rewardsStatus === 'error'
              ? '奖励未就绪'
              : rewardsStatus === 'fallback'
                ? '内置奖励'
                : '奖励缓存'}
          </span>
        </button>
      )}
      <MissionFilterHighlightPopover
        mode="bountyHeader"
        title="平原赏金"
        missionOptions={allHeaderMissionOptions}
        selectedMissions={headerSelectedMissions}
        onToggleSelectedMission={(mission) =>
          setHeaderSelectedMissions((prev) => toggleStringInList(prev, mission))
        }
        onClearSelectedMissions={() => setHeaderSelectedMissions([])}
        highlightedMissions={parentHighlightedMissions}
        onToggleHighlightedMission={(mission) =>
          setPlainBountiesHighlightedMissions(
            toggleStringInList(parentHighlightedMissions, mission),
          )
        }
        onClearHighlightedMissions={() =>
          setPlainBountiesHighlightedMissions([])
        }
        disabled={showEditAffordance}
      />

      <div
        data-no-drag="true"
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        className={`relative flex h-7 items-center rounded-full border transition-colors ${
          isNarrowCard ? 'w-28 sm:w-36' : 'w-36 sm:w-48'
        } ${
          hasRewardQuery
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] focus-within:border-[var(--accent-border)]'
        }`}
      >
        <Search
          className={`pointer-events-none ml-2.5 h-[13px] w-[13px] shrink-0 ${
            hasRewardQuery
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-muted)]'
          }`}
          aria-hidden="true"
        />
        <input
          id="plain-bounties-reward-filter"
          name="plainBountiesRewardFilter"
          type="text"
          value={rewardQuery}
          onChange={(e) => setRewardQuery(e.target.value)}
          placeholder="筛选奖励..."
          aria-label="筛选平原赏金奖励"
          className="wf-meta h-full min-w-0 flex-1 bg-transparent pl-1.5 pr-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
        {rewardQuery.length > 0 && (
          <button
            type="button"
            onClick={() => setRewardQuery('')}
            aria-label="清空平原赏金奖励筛选"
            title="清空筛选"
            className="absolute right-1 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
      </div>

      <span title="平原赏金刷新倒计时" className="wf-header-timer">
        <Clock
          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
          aria-hidden="true"
        />
        <span>{bountyCountdown}</span>
      </span>
    </div>
  )

  const rewardVisibilityKey = `${rewardDisplayMode}-${config.showRareRewards ? 'r' : ''}${config.showUncommonRewards ? 'u' : ''}${config.showCommonRewards ? 'c' : ''}`

  const renderJobRow = (
    job: OpenWorldBountyJob,
    inAnimatedList: boolean,
    subFilter: BountySubFilter,
    maxInlineCount: number,
    wrapInline: boolean,
    isHighlightedMission: boolean,
    maxInlineLines?: number,
    itemPadYDeltaPx = 0,
  ) => {
    const isSteel = job.category === 'steel-path'
    const isNarmer = job.category === 'narmer'
    const isVault = job.category === 'vault'
    const hasBoostedReward =
      subFilter.focusRewards.length > 0 &&
      bountyHasFocusedReward(job.rewards, subFilter)

    const surfaceClass = isHighlightedMission
      ? hasBoostedReward
        ? 'wf-mission-highlight-card border-l-[2.5px] border-l-[var(--accent)]'
        : isSteel
          ? 'wf-mission-highlight-card border-l-[2.5px] border-l-[var(--highlight)]'
          : 'wf-mission-highlight-card'
      : hasBoostedReward
        ? 'border-[var(--accent-border)] border-l-[2.5px] border-l-[var(--accent)] bg-[var(--bg-item)]'
        : isSteel
          ? 'border-[var(--border-hairline)] border-l-[2.5px] border-l-[var(--highlight)] bg-[var(--bg-item)]'
          : inAnimatedList
            ? 'border-[var(--border-hairline)] bg-[var(--bg-item)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-item)] hover:border-[var(--accent-border)]'

    const cleanedTitle = job.title
      .replace(/[（(]\s*(?:合一众|无尽)\s*[）)]/g, '')
      .trim()
    const displayTitle =
      isVault && job.locationLabel
        ? `隔离库 ${job.tierIndex} 阶`
        : cleanedTitle || job.title

    const standingText = formatStandingValue(job.totalStanding, job.standingUnit)
    const isDefaultCompactPad = isCompactH || !isAllRewardMode

    return (
      <div
        style={
          isDefaultCompactPad && itemPadYDeltaPx > 0
            ? { paddingBlock: `${6 + itemPadYDeltaPx}px` }
            : undefined
        }
        className={`flex min-w-0 flex-col justify-center gap-1 rounded-[var(--radius-item)] border transition-colors ${
          isDefaultCompactPad
            ? 'min-h-[46px] px-2.5 py-1.5'
            : 'min-h-[52px] px-3 py-2'
        } ${surfaceClass}`}
      >
        {/* 第 1 行：左 [阶位标] + 主任务名 + 特殊徽章，右 纯净加粗等宽声望/母亲代币（与区域赏金绝对同构） */}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {isSteel ? (
              <span className="wf-badge bg-[var(--highlight-soft)] text-[var(--highlight-text)]">
                钢铁
              </span>
            ) : isNarmer ? (
              <span className="wf-badge bg-[var(--highlight-soft)] text-[var(--highlight-text)]">
                合一众
              </span>
            ) : (
              <span className="wf-micro inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-panel)] text-[var(--text-secondary)]">
                {job.tierIndex}
              </span>
            )}

            <span
              title={job.title}
              className={`wf-title-item whitespace-normal ${
                isHighlightedMission
                  ? 'text-[var(--accent-text)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {displayTitle}
            </span>

            {isHighlightedMission && (
              <Star
                className="h-3 w-3 shrink-0 fill-current text-[var(--accent)]"
                aria-hidden="true"
              />
            )}

            {isVault && job.locationLabel && (
              <span className="wf-badge bg-[var(--highlight-soft)] text-[var(--highlight-text)]">
                {job.locationLabel}
              </span>
            )}

            {job.isEndless && (
              <span className="wf-badge bg-[var(--bg-panel)] font-normal text-[var(--text-secondary)]">
                无尽
              </span>
            )}
          </div>

          <span
            className={`shrink-0 text-right text-[12.5px] font-normal tabular-nums ${
              isSteel
                ? 'text-[var(--highlight-text)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {standingText}
          </span>
        </div>

        {/* 第 2 行：Lv · N 阶段 无框静默元信息 */}
        {(job.levelRangeText || !isVault) && (
          <div className="flex min-w-0 items-center gap-1.5">
            {job.levelRangeText && (
              <span
                className={`wf-meta-tag ${
                  isSteel ? 'text-[var(--highlight-text)]' : ''
                }`}
              >
                {job.levelRangeText}
              </span>
            )}

            {job.levelRangeText && !isVault && (
              <span aria-hidden="true" className="wf-meta-tag opacity-50">
                ·
              </span>
            )}

            {!isVault && (
              <span className="wf-meta-tag">
                {job.stageCount} 阶段
              </span>
            )}
          </div>
        )}

        {/* 奖励区：默认均衡 | 仅重要奖励 | 展开全部三档，并叠加子模块自定义筛选 */}
        <BountyRewardsInlineList
          rewards={job.rewards}
          title={displayTitle}
          displayMode={rewardDisplayMode}
          maxInlineCount={maxInlineCount}
          wrapInline={wrapInline}
          maxInlineLines={maxInlineLines}
          showRare={config.showRareRewards}
          showUncommon={config.showUncommonRewards}
          showCommon={config.showCommonRewards}
          highlightQuery={trimmedRewardQuery}
          subFilter={subFilter}
          disabled={showEditAffordance}
        />
      </div>
    )
  }

  return (
    <CardShell
      title="平原赏金"
      iconId="module-plain-bounties"
      headerRight={headerRight}
      bodyClassName={
        isSingleRow
          ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
          : undefined
      }
      editConfig={{
        label: '平原赏金子模块与显示设置',
        popoverTitle: '平原赏金设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <DragReorderList<PlainBountySubId>
              items={config.order}
              getItemKey={(id) => id}
              onReorder={setPlainBountiesOrder}
              className="space-y-1.5"
              itemClassName="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1.5"
              renderItem={(subId, { isDragging, dragHandleProps }) => {
                const meta = PLAIN_SUB_META[subId]
                const isVisible = !hiddenSet.has(subId)
                const isLastVisible = isVisible && visibleSubs.length <= 1

                return (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <DragGripHandle
                        dragHandleProps={dragHandleProps}
                        isDragging={isDragging}
                      />
                      {resolveCustomGameIcon(meta.iconId) !== null && (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[var(--radius-chip)] bg-[var(--bg-panel)] text-[var(--accent)] ring-1 ring-[var(--border-hairline)]">
                          {meta.renderIcon('h-3 w-3')}
                        </span>
                      )}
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
                        setPlainBountySubVisible(subId, checked)
                      }
                      ariaLabel={`切换${meta.title}显示状态`}
                    />
                  </div>
                )
              }}
            />

            <div className="space-y-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-2">
              <span className="block wf-body font-semibold text-[var(--text-primary)]">
                奖励显示
              </span>
              <RubberSegment<BountyRewardDisplayMode>
                items={REWARD_DISPLAY_MODE_ITEMS}
                value={rewardDisplayMode}
                onChange={setPlainBountiesRewardDisplayMode}
                size="sm"
                radius={999}
                inset={2}
                stretch={70}
                squash={2}
                fullWidth
                equalSlots
                aria-label="选择平原赏金奖励显示模式"
                className="[--rs-h:32px] [--rs-font:13px] [--rs-pad:8px]"
              />
            </div>

            {isAllRewardMode && (
              <>
                <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
                  <span className="wf-body font-semibold text-[var(--text-primary)]">
                    显示稀有奖励
                  </span>
                  <FlipSwitch
                    size="sm"
                    checked={config.showRareRewards}
                    onChange={setPlainBountiesShowRareRewards}
                    ariaLabel="切换显示平原赏金稀有奖励"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
                  <span className="wf-body font-semibold text-[var(--text-primary)]">
                    显示罕见奖励
                  </span>
                  <FlipSwitch
                    size="sm"
                    checked={config.showUncommonRewards}
                    onChange={setPlainBountiesShowUncommonRewards}
                    ariaLabel="切换显示平原赏金罕见奖励"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
                  <span className="wf-body font-semibold text-[var(--text-primary)]">
                    显示普通奖励
                  </span>
                  <FlipSwitch
                    size="sm"
                    checked={config.showCommonRewards}
                    onChange={setPlainBountiesShowCommonRewards}
                    ariaLabel="切换显示平原赏金普通奖励"
                  />
                </div>
              </>
            )}

            <QuickAddAlertButton
              preset={{ category: 'plainBounty' }}
              onBeforeOpen={close}
            />

            <HideModuleButton
              onHide={() => {
                close()
                setCardVisible('plainBounties', false)
              }}
            />
          </div>
        ),
      }}
      isLoading={isInitialLoading && totalJobsCount === 0}
      error={totalJobsCount === 0 ? worldStateError : null}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
    >
      <div
        className={`grid gap-3 ${GRID_COLS_CLASS[cols]} ${
          isSingleRow ? 'min-h-0 flex-1 grid-rows-[minmax(0,1fr)]' : ''
        }`}
      >
        {visibleSubs.map((subId, index) => {
          const meta = PLAIN_SUB_META[subId]
          const hub = openWorldBounties[meta.storeKey]
          const cycleItem = cycleByWorldId.get(meta.storeKey)
          const isDeimos = subId === 'deimos'

          const isTrailingSpanTwo =
            cols === 2 && visibleSubs.length === 3 && index === 2
          const panelSubSpan = isTrailingSpanTwo ? gridW : subSpan

          const ecoCountdown = cycleItem?.isReady
            ? formatCountdown(cycleItem.expiryMs, nowMs, {
                padHours: false,
              })
            : null
          const ecoTone = cycleItem?.tone ?? 'slate'

          const subFilter =
            config.subFilters?.[subId] ?? createDefaultBountySubFilter()
          const missionFilterState = resolveInheritedMissionFilter(
            headerSelectedMissions,
            subFilter.selectedMissions ?? [],
          )
          const missionHighlightState = resolveInheritedMissionList(
            parentHighlightedMissions,
            subFilter.highlightedMissions,
          )
          const effectiveSelectedMissions = missionFilterState.effective
          const effectiveHighlightedMissions = missionHighlightState.effective
          const highlightedMissionSet = new Set(effectiveHighlightedMissions)
          const isOnlySubFocus =
            (subFilter.focusRewards.length > 0 &&
              subFilter.focusMode === 'only') ||
            missionFilterState.isOverridden

          const activeMissionSet = new Set(
            hub.allJobs.map((job) => resolvePlainBountyMissionTag(job)),
          )
          const subMissionOptions = sortMissionTypeLabels(
            [
              ...activeMissionSet,
              ...effectiveSelectedMissions,
              ...effectiveHighlightedMissions,
            ],
            activeMissionSet,
          )

          const filterJobList = (jobs: readonly OpenWorldBountyJob[]) =>
            jobs.filter((job) => {
              if (
                effectiveSelectedMissions.length > 0 &&
                !effectiveSelectedMissions.includes(
                  resolvePlainBountyMissionTag(job),
                )
              ) {
                return false
              }
              if (!bountyMatchesSubFilter(job.rewards, subFilter)) return false
              if (
                hasRewardQuery &&
                !bountyHasMatchingReward(job.rewards, trimmedRewardQuery)
              ) {
                return false
              }
              return true
            })

          const rawPlainJobs = isDeimos
            ? []
            : [...hub.normalJobs, ...hub.steelPathJobs, ...hub.specialJobs]
          const rawDeimosBountyJobs = isDeimos
            ? [...hub.normalJobs, ...hub.steelPathJobs]
            : []
          const rawDeimosVaultJobs = isDeimos ? hub.specialJobs : []

          const allPlainJobs = filterJobList(rawPlainJobs)
          const deimosBountyJobs = filterJobList(rawDeimosBountyJobs)
          const deimosVaultJobs = filterJobList(rawDeimosVaultJobs)
          const hasJobs = hub.allJobs.length > 0

          const useDeimosSideBySide = isDeimos && panelSubSpan >= 6
          const usePlainTwoColGrid = !isDeimos && panelSubSpan >= 8

          // 选项 3 组合兜底守门：仅在默认奖励模式 + 魔胎常规赏金态三列并排（存在 7 条平野/山谷同伴）
          // + 无搜索词且非 only 子筛选 + 未处于极矮压缩态时激活；否则自动退场恢复默认紧凑
          const isDeimosOption3Balanced =
            isDeimos &&
            rewardDisplayMode === 'default' &&
            deimosTab === 'bounty' &&
            !useDeimosSideBySide &&
            cols === 3 &&
            visibleSubs.length === 3 &&
            hasSevenJobPlainCompanion &&
            !hasRewardQuery &&
            !isOnlySubFocus &&
            effectiveSelectedMissions.length === 0 &&
            !isCompactH &&
            (!isSingleRow || pixelHeight >= 560) &&
            deimosBountyJobs.length >= 5 &&
            deimosBountyJobs.length < 7 &&
            deimosBountyJobs.length === rawDeimosBountyJobs.length

          return (
            <div
              key={subId}
              className={`flex min-w-0 flex-col rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5 ${
                isSingleRow ? 'h-full min-h-0 overflow-hidden' : ''
              } ${isTrailingSpanTwo ? 'col-span-2' : ''}`}
            >
              {/* 子面板顶栏：左侧完整平原名（有自定义图时显图标），右侧无框生态周期徽章 + 赏金轮次徽章 + 独立筛选器 */}
              <div className="mb-2 flex shrink-0 items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  {resolveCustomGameIcon(meta.iconId) !== null && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-chip)] bg-[var(--bg-card)] text-[var(--accent)]">
                      {meta.renderIcon('h-3.5 w-3.5')}
                    </span>
                  )}
                  <h3 className="wf-title-sub shrink-0 whitespace-nowrap text-[var(--text-primary)]">
                    {meta.title}
                  </h3>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {cycleItem?.isReady && (
                    <span
                      title={`${cycleItem.stateLabel}${ecoCountdown ? ` · 剩余 ${ecoCountdown}` : ''}`}
                      data-sem-tone={ecoTone}
                      className="wf-badge wf-sem-badge gap-1 font-semibold tabular-nums"
                    >
                      <span>{cycleItem.stateLabel}</span>
                      {ecoCountdown && <span>{ecoCountdown}</span>}
                    </span>
                  )}

                  {hub.rotation && (
                    <span className="wf-badge bg-[var(--bg-card)] font-semibold text-[var(--text-secondary)]">
                      {hub.rotation} 轮
                    </span>
                  )}

                  <BountySubFilterPopover
                    subId={subId}
                    title={meta.title}
                    items={hub.allJobs}
                    filter={subFilter}
                    onChange={(patch) => updatePlainBountySubFilter(subId, patch)}
                    onReset={() => resetPlainBountySubFilter(subId)}
                    disabled={showEditAffordance}
                    extraFilter={{
                      missionOptions: subMissionOptions,
                      selectedMissions: effectiveSelectedMissions,
                      isMissionFilterOverridden:
                        missionFilterState.isOverridden,
                      isMissionFilterInheriting:
                        missionFilterState.isInheritingParent,
                      onToggleMission: (mission) =>
                        updatePlainBountySubFilter(subId, {
                          selectedMissions: toggleStringInList(
                            effectiveSelectedMissions,
                            mission,
                          ),
                        }),
                      onRestoreInheritedMissionFilter: () =>
                        updatePlainBountySubFilter(subId, {
                          selectedMissions: [],
                        }),
                      highlightedMissions: effectiveHighlightedMissions,
                      isMissionHighlightOverridden:
                        missionHighlightState.isOverridden,
                      isMissionHighlightInheriting:
                        missionHighlightState.isInheritingParent,
                      onToggleHighlightMission: (mission) =>
                        updatePlainBountySubFilter(subId, {
                          highlightedMissions: toggleStringInList(
                            effectiveHighlightedMissions,
                            mission,
                          ),
                        }),
                      onRestoreInheritedMissionHighlight: () =>
                        updatePlainBountySubFilter(subId, {
                          highlightedMissions: null,
                        }),
                    }}
                  />
                </div>
              </div>

              {!hasJobs ? (
                <div className="wf-body flex flex-1 items-center justify-center rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]/60 py-6 text-center text-[var(--text-secondary)]">
                  暂无{meta.title}实时赏金数据
                </div>
              ) : isDeimos ? (
                useDeimosSideBySide ? (
                  /* 魔胎之境宽态（subSpan >= 3）：左右双栏并排「赏金 | 隔离库」 */
                  <div
                    className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${
                      isSingleRow
                        ? 'min-h-0 flex-1 grid-rows-[minmax(0,1fr)]'
                        : ''
                    }`}
                  >
                    <div
                      className={`flex min-w-0 flex-col ${
                        isSingleRow ? 'h-full min-h-0 overflow-hidden' : ''
                      }`}
                    >
                      <div className="mb-1.5 flex shrink-0 items-center justify-between gap-1.5 px-0.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                          />
                          <span className="wf-body shrink-0 whitespace-nowrap font-semibold text-[var(--text-primary)]">
                            赏金
                          </span>
                        </div>
                        {hub.rotation && (
                          <span className="wf-micro inline-flex h-5 items-center rounded-full bg-[var(--accent-soft)] px-1.5 text-[var(--accent-text)]">
                            {hub.rotation} 轮
                          </span>
                        )}
                      </div>

                      {deimosBountyJobs.length === 0 ? (
                        <div className="wf-meta flex flex-1 flex-col items-center justify-center gap-2 rounded-[var(--radius-item)] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)]/45 px-3 py-6 text-center text-[var(--text-muted)]">
                          <span>
                            {hasRewardQuery
                              ? `无含「${trimmedRewardQuery}」的赏金`
                              : '当前筛选下无匹配赏金'}
                          </span>
                          {isOnlySubFocus && (
                            <button
                              type="button"
                              onClick={() => resetPlainBountySubFilter(subId)}
                              className="wf-meta cursor-pointer rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
                            >
                              重置{meta.title}筛选
                            </button>
                          )}
                        </div>
                      ) : (
                        <AnimatedList<OpenWorldBountyJob>
                          key={`deimos-bounty-wide-${rewardVisibilityKey}-${isSingleRow ? 'row' : 'stack'}`}
                          items={deimosBountyJobs}
                          getItemKey={(job) => job.id}
                          frame={false}
                          unstyledItems
                          displayScrollbar={isSingleRow}
                          fillHeight={isSingleRow}
                          animation="slide"
                          stagger={0.02}
                          showGradients={isSingleRow}
                          fadeSize={24}
                          radius={8}
                          gap={6}
                          selectOnHover
                          clearOnLeave
                          enableArrowNavigation={false}
                          ariaLabel="魔胎之境母亲代币赏金列表"
                          renderItem={(job) =>
                            renderJobRow(
                              job,
                              true,
                              subFilter,
                              DEFAULT_INLINE_REWARD_SPEC.maxInlineCount,
                              DEFAULT_INLINE_REWARD_SPEC.wrapInline,
                              highlightedMissionSet.has(
                                resolvePlainBountyMissionTag(job),
                              ),
                            )
                          }
                        />
                      )}
                    </div>

                    <div
                      className={`flex min-w-0 flex-col sm:border-l sm:border-[var(--border-hairline)] sm:pl-2.5 ${
                        isSingleRow ? 'h-full min-h-0 overflow-hidden' : ''
                      }`}
                    >
                      <div className="mb-1.5 flex shrink-0 items-center justify-between gap-1.5 px-0.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                          />
                          <span className="wf-body shrink-0 whitespace-nowrap font-semibold text-[var(--text-primary)]">
                            隔离库
                          </span>
                        </div>
                        {hub.vaultRotation && (
                          <span className="wf-micro inline-flex h-5 items-center rounded-full bg-[var(--accent-soft)] px-1.5 text-[var(--accent-text)]">
                            {hub.vaultRotation} 轮
                          </span>
                        )}
                      </div>

                      {deimosVaultJobs.length === 0 ? (
                        <div className="wf-meta flex flex-1 flex-col items-center justify-center gap-2 rounded-[var(--radius-item)] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)]/45 px-3 py-6 text-center text-[var(--text-muted)]">
                          <span>
                            {hasRewardQuery
                              ? `无含「${trimmedRewardQuery}」的隔离库`
                              : '当前筛选下无匹配隔离库'}
                          </span>
                          {isOnlySubFocus && (
                            <button
                              type="button"
                              onClick={() => resetPlainBountySubFilter(subId)}
                              className="wf-meta cursor-pointer rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
                            >
                              重置{meta.title}筛选
                            </button>
                          )}
                        </div>
                      ) : (
                        <AnimatedList<OpenWorldBountyJob>
                          key={`deimos-vault-wide-${rewardVisibilityKey}-${isSingleRow ? 'row' : 'stack'}`}
                          items={deimosVaultJobs}
                          getItemKey={(job) => job.id}
                          frame={false}
                          unstyledItems
                          displayScrollbar={isSingleRow}
                          fillHeight={isSingleRow}
                          animation="slide"
                          stagger={0.025}
                          showGradients={isSingleRow}
                          fadeSize={24}
                          radius={8}
                          gap={6}
                          selectOnHover
                          clearOnLeave
                          enableArrowNavigation={false}
                          ariaLabel="魔胎之境隔离库列表"
                          renderItem={(job) =>
                            renderJobRow(
                              job,
                              true,
                              subFilter,
                              DEFAULT_INLINE_REWARD_SPEC.maxInlineCount,
                              DEFAULT_INLINE_REWARD_SPEC.wrapInline,
                              highlightedMissionSet.has(
                                resolvePlainBountyMissionTag(job),
                              ),
                            )
                          }
                        />
                      )}
                    </div>
                  </div>
                ) : (
                  /* 魔胎之境窄态（subSpan < 3）：RubberSegment 单列切换赏金 / 隔离库 */
                  <div
                    className={`flex min-h-0 flex-1 flex-col gap-1.5 ${
                      isSingleRow ? 'overflow-hidden' : ''
                    }`}
                  >
                    <div className="flex shrink-0 items-center gap-1.5">
                      <RubberSegment<DeimosNarrowTab>
                        items={DEIMOS_TAB_ITEMS}
                        value={deimosTab}
                        onChange={setDeimosTab}
                        asTabs
                        size="sm"
                        radius={999}
                        inset={2}
                        stretch={70}
                        squash={2}
                        fullWidth
                        equalSlots
                        disabled={showEditAffordance}
                        draggable={!showEditAffordance}
                        aria-label="魔胎之境赏金与隔离库切换"
                        className="[--rs-h:28px] [--rs-font:12px] [--rs-pad:10px] [--rs-min:40px] [--rs-ink-active:var(--text-primary)] [--rs-track:color-mix(in_srgb,var(--text-primary)_5%,transparent)] [--rs-track-border:transparent] [--rs-thumb:var(--bg-card)] dark:[--rs-track:color-mix(in_srgb,var(--bg-canvas)_55%,var(--bg-panel))] dark:[--rs-thumb:var(--bg-panel-hover)]"
                      />
                      {deimosTab === 'vault' && hub.vaultRotation && (
                        <span className="wf-badge bg-[var(--bg-card)] font-semibold text-[var(--text-secondary)]">
                          {hub.vaultRotation} 轮
                        </span>
                      )}
                    </div>

                    <AutoHeight
                      enabled={isRowAlignBrowse || !isGridMode}
                      className="flex min-h-0 flex-1 flex-col"
                    >
                      <div
                        key={deimosTab}
                        className={`wf-tab-fade flex min-h-0 flex-1 flex-col ${
                          isSingleRow ? 'overflow-hidden' : ''
                        }`}
                      >
                      {(deimosTab === 'vault'
                        ? deimosVaultJobs
                        : deimosBountyJobs
                      ).length === 0 ? (
                        <div className="wf-meta flex flex-1 flex-col items-center justify-center gap-2 rounded-[var(--radius-item)] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)]/45 px-3 py-6 text-center text-[var(--text-muted)]">
                          <span>
                            {hasRewardQuery
                              ? `无含「${trimmedRewardQuery}」的${deimosTab === 'vault' ? '隔离库' : '赏金'}`
                              : `当前筛选下无匹配${deimosTab === 'vault' ? '隔离库' : '赏金'}`}
                          </span>
                          {isOnlySubFocus && (
                            <button
                              type="button"
                              onClick={() => resetPlainBountySubFilter(subId)}
                              className="wf-meta cursor-pointer rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
                            >
                              重置{meta.title}筛选
                            </button>
                          )}
                        </div>
                      ) : (
                        <BalancedPlainBountyList
                          listKey={`deimos-narrow-${deimosTab}-${rewardVisibilityKey}-${isSingleRow ? 'row' : 'stack'}`}
                          items={
                            deimosTab === 'vault'
                              ? deimosVaultJobs
                              : deimosBountyJobs
                          }
                          isSingleRow={isSingleRow}
                          balanceEnabled={isDeimosOption3Balanced}
                          maxGapPx={11}
                          maxItemPadYDeltaPx={3}
                          maxSurplusPx={96}
                          resetKey={`deimos-${deimosTab}-${rewardVisibilityKey}-${cols}-${visibleSubs.join(',')}`}
                          ariaLabel={`魔胎之境${deimosTab === 'vault' ? '隔离库' : '赏金'}列表`}
                          renderItem={(job, jobIndex, itemPadYDeltaPx) => {
                            const isHighTierBalanced =
                              isDeimosOption3Balanced &&
                              jobIndex >= deimosBountyJobs.length - 2
                            const spec = isHighTierBalanced
                              ? DEIMOS_HIGH_TIER_BALANCED_SPEC
                              : DEFAULT_INLINE_REWARD_SPEC
                            return renderJobRow(
                              job,
                              true,
                              subFilter,
                              spec.maxInlineCount,
                              spec.wrapInline,
                              highlightedMissionSet.has(
                                resolvePlainBountyMissionTag(job),
                              ),
                              spec.maxInlineLines,
                              itemPadYDeltaPx,
                            )
                          }}
                        />
                      )}
                      </div>
                    </AutoHeight>
                  </div>
                )
              ) : allPlainJobs.length === 0 ? (
                <div className="wf-meta flex flex-1 flex-col items-center justify-center gap-2 rounded-[var(--radius-item)] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)]/45 px-3 py-6 text-center text-[var(--text-muted)]">
                  <span>
                    {hasRewardQuery
                      ? `无含「${trimmedRewardQuery}」的赏金`
                      : '当前筛选下无匹配赏金'}
                  </span>
                  {isOnlySubFocus && (
                    <button
                      type="button"
                      onClick={() => resetPlainBountySubFilter(subId)}
                      className="wf-meta cursor-pointer rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
                    >
                      重置{meta.title}筛选
                    </button>
                  )}
                </div>
              ) : usePlainTwoColGrid ? (
                /* 夜灵平野 / 奥布山谷宽态（subSpan >= 4）：2 列网格展开全部 7 项赏金 */
                <SubGridScrollArea enabled={isSingleRow}>
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 ${
                      isCompactH ? 'gap-1.5' : 'gap-2'
                    }`}
                  >
                    {allPlainJobs.map((job, idx) => {
                      const isOddLast =
                        allPlainJobs.length % 2 === 1 &&
                        idx === allPlainJobs.length - 1
                      return (
                        <div
                          key={job.id}
                          className={isOddLast ? 'sm:col-span-2' : undefined}
                        >
                          {renderJobRow(
                            job,
                            false,
                            subFilter,
                            DEFAULT_INLINE_REWARD_SPEC.maxInlineCount,
                            DEFAULT_INLINE_REWARD_SPEC.wrapInline,
                            highlightedMissionSet.has(
                              resolvePlainBountyMissionTag(job),
                            ),
                          )}
                        </div>
                      )
                    })}
                  </div>
                </SubGridScrollArea>
              ) : (
                /* 夜灵平野 / 奥布山谷单列态（subSpan < 4）：AnimatedList 单列滚读全部 7 项，三列并排时支持极微动态尾差吸收 */
                <BalancedPlainBountyList
                  listKey={`${subId}-${rewardVisibilityKey}-${isSingleRow ? 'row' : 'stack'}`}
                  items={allPlainJobs}
                  isSingleRow={isSingleRow}
                  balanceEnabled={
                    rewardDisplayMode === 'default' &&
                    cols === 3 &&
                    visibleSubs.length === 3 &&
                    !hasRewardQuery &&
                    !isOnlySubFocus &&
                    effectiveSelectedMissions.length === 0 &&
                    !isCompactH &&
                    allPlainJobs.length >= 6 &&
                    allPlainJobs.length === rawPlainJobs.length
                  }
                  maxGapPx={9}
                  maxItemPadYDeltaPx={2}
                  maxSurplusPx={60}
                  resetKey={`${subId}-${rewardVisibilityKey}-${cols}-${visibleSubs.join(',')}`}
                  ariaLabel={`${meta.title}赏金列表`}
                  renderItem={(job, _jobIndex, itemPadYDeltaPx) =>
                    renderJobRow(
                      job,
                      true,
                      subFilter,
                      DEFAULT_INLINE_REWARD_SPEC.maxInlineCount,
                      DEFAULT_INLINE_REWARD_SPEC.wrapInline,
                      highlightedMissionSet.has(
                        resolvePlainBountyMissionTag(job),
                      ),
                      DEFAULT_INLINE_REWARD_SPEC.maxInlineLines,
                      itemPadYDeltaPx,
                    )
                  }
                />
              )}
            </div>
          )
        })}
      </div>
    </CardShell>
  )
}
