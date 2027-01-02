import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { ArrowUpRight, Clock, RefreshCw, Star } from 'lucide-react'
import {
  resolveInheritedMissionFilter,
  resolveInheritedMissionList,
  sortMissionTypeLabels,
  toggleStringInList,
} from '../../constants/missionTypeOrder'
import { useDataSourceHealth } from '../../hooks/useDataSourceHealth'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import { useShortCardBalance } from '../../hooks/useShortCardBalance'
import {
  createDefaultAreaBountySubFilter,
  resolveAggregateSubGrid,
  type AreaBountyRewardDisplayMode,
  type AreaBountySubFilter,
  type AreaBountySubId,
} from '../../store/defaultLayouts'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import type { AreaBountyId, AreaBountyItem } from '../../types/endgame'
import { formatCountdown } from '../../utils/time'
import {
  HexBountyIcon,
  SanctumBountyIcon,
  ZarimanBountyIcon,
} from '../icons/EndgameIcons'
import { GameIcon } from '../icons/GameIcon'
import {
  resolveCustomGameIcon,
  type BountyIconId,
} from '../icons/iconRegistry'
import { AnimatedList } from '../ui/AnimatedList'
import { AreaBountySubFilterPopover } from '../ui/AreaBountySubFilterPopover'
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
import {
  BOUNTY_GRID_COLS_CLASS,
  BountyHeaderRewardSearch,
  BountySubGridScrollArea,
} from './bountyCardShared'

export interface AreaBountiesCardProps {
  nowMs: number
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

interface AreaSubMeta {
  id: AreaBountySubId
  storeKey: AreaBountyId
  iconId: BountyIconId
  title: string
  subtitle: string
  renderIcon: (className?: string) => ReactNode
}

const AREA_SUB_META: Record<AreaBountySubId, AreaSubMeta> = {
  zariman: {
    id: 'zariman',
    storeKey: 'zariman',
    iconId: 'bounty-zariman',
    title: '扎里曼',
    subtitle: '（羽化之穹）',
    renderIcon: (className = 'h-3.5 w-3.5') => (
      <GameIcon
        id="bounty-zariman"
        size={className.includes('h-3 w-3') ? 12 : 14}
        fallback={<ZarimanBountyIcon className={className} />}
      />
    ),
  },
  sanctum: {
    id: 'sanctum',
    storeKey: 'sanctum',
    iconId: 'bounty-sanctum',
    title: '解剖圣所',
    subtitle: '（阿尔布雷希特的实验室）',
    renderIcon: (className = 'h-3.5 w-3.5') => (
      <GameIcon
        id="bounty-sanctum"
        size={className.includes('h-3 w-3') ? 12 : 14}
        fallback={<SanctumBountyIcon className={className} />}
      />
    ),
  },
  hex: {
    id: 'hex',
    storeKey: 'hex1999',
    iconId: 'bounty-hex',
    title: '1999',
    subtitle: '（霍瓦尼亚中央商场）',
    renderIcon: (className = 'h-3.5 w-3.5') => (
      <GameIcon
        id="bounty-hex"
        size={className.includes('h-3 w-3') ? 12 : 14}
        fallback={<HexBountyIcon className={className} />}
      />
    ),
  },
}

const REWARD_DISPLAY_MODE_ITEMS: readonly RubberSegmentItem<AreaBountyRewardDisplayMode>[] =
  [
    { value: 'default', label: '默认' },
    { value: 'important', label: '重要' },
    { value: 'all', label: '全部' },
  ]

interface BalancedAreaBountyListProps {
  listKey: string
  items: readonly AreaBountyItem[]
  isSingleRow: boolean
  balanceEnabled: boolean
  resetKey: string
  ariaLabel: string
  renderItem: (item: AreaBountyItem, itemPadYDeltaPx: number) => ReactNode
}

function BalancedAreaBountyList({
  listKey,
  items,
  isSingleRow,
  balanceEnabled,
  resetKey,
  ariaLabel,
  renderItem,
}: BalancedAreaBountyListProps) {
  const balance = useShortCardBalance({
    enabled: balanceEnabled && items.length > 0,
    itemCount: items.length,
    baseGapPx: 6,
    maxGapPx: 12,
    maxItemPadYDeltaPx: 3,
    maxSurplusPx: 110,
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
    <AnimatedList<AreaBountyItem>
      key={listKey}
      items={items}
      getItemKey={(item) => item.id}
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
      renderItem={(item) => renderItem(item, balance.itemPadYDeltaPx)}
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

export function AreaBountiesCard({
  nowMs,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: AreaBountiesCardProps) {
  const { gridW, pixelHeight, isFixedGridHeight } = useCardLayout()
  const isCompactH = isFixedGridHeight && pixelHeight <= 320

  const areaBounties = useEndgameDataStore((s) => s.areaBounties)
  const isInitialLoading = useEndgameDataStore((s) => s.isInitialLoading)
  const bountyCycleError = useEndgameDataStore(
    (s) => s.bountyCycleError ?? s.parseErrors.areaBounties,
  )

  const config = useLayoutStore((s) => s.areaBountiesConfig)
  const setAreaBountiesOrder = useLayoutStore((s) => s.setAreaBountiesOrder)
  const setAreaBountySubVisible = useLayoutStore(
    (s) => s.setAreaBountySubVisible,
  )
  const setAreaBountiesShowChallenge = useLayoutStore(
    (s) => s.setAreaBountiesShowChallenge,
  )
  const setAreaBountiesRewardDisplayMode = useLayoutStore(
    (s) => s.setAreaBountiesRewardDisplayMode,
  )
  const setAreaBountiesShowRareRewards = useLayoutStore(
    (s) => s.setAreaBountiesShowRareRewards,
  )
  const setAreaBountiesShowUncommonRewards = useLayoutStore(
    (s) => s.setAreaBountiesShowUncommonRewards,
  )
  const setAreaBountiesShowCommonRewards = useLayoutStore(
    (s) => s.setAreaBountiesShowCommonRewards,
  )
  const setAreaBountiesHighlightedMissions = useLayoutStore(
    (s) => s.setAreaBountiesHighlightedMissions,
  )
  const updateAreaBountySubFilter = useLayoutStore(
    (s) => s.updateAreaBountySubFilter,
  )
  const resetAreaBountySubFilter = useLayoutStore(
    (s) => s.resetAreaBountySubFilter,
  )
  const focusCard = useLayoutStore((s) => s.focusCard)
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const rewardDisplayMode: AreaBountyRewardDisplayMode =
    config.rewardDisplayMode ?? (config.expandAllRewards ? 'all' : 'default')
  const isAllRewardMode = rewardDisplayMode === 'all'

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

  // 统计 1999 当前实际可见条目数（供 5 条列选项 3 视觉均衡守门判定）
  const hexVisibleItemCount = useMemo(() => {
    if (!visibleSubs.includes('hex')) return 0
    const hexHub = areaBounties.hex1999
    const hexFilter =
      config.subFilters?.hex ?? createDefaultAreaBountySubFilter()
    const hexMissionState = resolveInheritedMissionFilter(
      headerSelectedMissions,
      hexFilter.selectedMissions ?? [],
    )
    return hexHub.items.filter((item) => {
      if (
        hexMissionState.effective.length > 0 &&
        !hexMissionState.effective.includes(item.missionType)
      ) {
        return false
      }
      if (!bountyMatchesSubFilter(item.rewards, hexFilter)) return false
      if (
        hasRewardQuery &&
        !bountyHasMatchingReward(item.rewards, trimmedRewardQuery)
      ) {
        return false
      }
      return true
    }).length
  }, [
    visibleSubs,
    areaBounties.hex1999,
    config.subFilters,
    headerSelectedMissions,
    hasRewardQuery,
    trimmedRewardQuery,
  ])

  const allHeaderMissionOptions = useMemo(() => {
    const activeSet = new Set<string>()
    for (const subId of visibleSubs) {
      for (const item of areaBounties[AREA_SUB_META[subId].storeKey].items) {
        if (item.missionType) activeSet.add(item.missionType)
      }
    }
    return sortMissionTypeLabels(
      [...activeSet, ...headerSelectedMissions, ...parentHighlightedMissions],
      activeSet,
    )
  }, [
    visibleSubs,
    areaBounties,
    headerSelectedMissions,
    parentHighlightedMissions,
  ])

  // 统一外卡倒计时（彻底去重，子模块面板内不再重复渲染倒计时）
  const unifiedExpiryMs = useMemo(() => {
    for (const subId of visibleSubs) {
      const exp = areaBounties[AREA_SUB_META[subId].storeKey].expiryMs
      if (exp !== null) return exp
    }
    return areaBounties.expiryMs
  }, [visibleSubs, areaBounties])

  const countdownText = formatCountdown(unifiedExpiryMs, nowMs, {
    padHours: false,
  })

  const totalItemsCount = useMemo(
    () =>
      visibleSubs.reduce(
        (sum, subId) =>
          sum + areaBounties[AREA_SUB_META[subId].storeKey].items.length,
        0,
      ),
    [visibleSubs, areaBounties],
  )

  const matchedItemsCount = useMemo(() => {
    if (!hasRewardQuery) return undefined
    let count = 0
    for (const subId of visibleSubs) {
      const items = areaBounties[AREA_SUB_META[subId].storeKey].items
      for (const item of items) {
        if (bountyHasMatchingReward(item.rewards, trimmedRewardQuery)) {
          count += 1
        }
      }
    }
    return count
  }, [hasRewardQuery, trimmedRewardQuery, visibleSubs, areaBounties])

  const isNarrowCard = isGridMode && gridW <= 4
  const dataHealth = useDataSourceHealth()
  const rewardsStatus = dataHealth.rewards.status
  const showRewardsDegradedHint =
    totalItemsCount > 0 &&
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
        title="区域赏金"
        missionOptions={allHeaderMissionOptions}
        selectedMissions={headerSelectedMissions}
        onToggleSelectedMission={(mission) =>
          setHeaderSelectedMissions((prev) => toggleStringInList(prev, mission))
        }
        onClearSelectedMissions={() => setHeaderSelectedMissions([])}
        highlightedMissions={parentHighlightedMissions}
        onToggleHighlightedMission={(mission) =>
          setAreaBountiesHighlightedMissions(
            toggleStringInList(parentHighlightedMissions, mission),
          )
        }
        onClearHighlightedMissions={() =>
          setAreaBountiesHighlightedMissions([])
        }
        disabled={isEditMode && isGridMode}
      />

      <BountyHeaderRewardSearch
        id="area-bounties-reward-filter"
        name="areaBountiesRewardFilter"
        value={rewardQuery}
        onChange={setRewardQuery}
        ariaLabel="筛选区域赏金奖励"
        clearAriaLabel="清空区域赏金奖励筛选"
        isNarrowCard={isNarrowCard}
        matchCount={matchedItemsCount}
      />

      <span title="区域赏金刷新倒计时" className="wf-header-timer">
        <Clock
          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
          aria-hidden="true"
        />
        <span>{countdownText}</span>
      </span>
    </div>
  )

  const renderBountyRow = (
    item: AreaBountyItem,
    isHex: boolean,
    inAnimatedList: boolean,
    subFilter: AreaBountySubFilter,
    maxInlineCount: number,
    wrapInline: boolean,
    isHighlightedMission: boolean,
    maxInlineLines?: number,
    itemPadYDeltaPx = 0,
  ) => {
    const levelText = item.levelRangeText
    const showNodeName =
      !isHex && Boolean(item.nodeName) && item.nodeName !== item.missionType
    const challengeText = item.challengeDescription.trim()
    const showChallengeRow =
      config.showChallengeDetails && challengeText.length > 0
    const rewardSubtitle = `基础 ${item.rewardStandingText} · 钢铁 ${item.steelPathStandingText}`
    const hasBoostedReward =
      subFilter.focusRewards.length > 0 &&
      bountyHasFocusedReward(item.rewards, subFilter)

    const isDefaultCompactPad = !showChallengeRow || isCompactH || !isAllRewardMode
    const tileHeightClass = showChallengeRow
      ? isCompactH || !isAllRewardMode
        ? 'min-h-[46px] justify-center gap-1 px-2.5 py-1.5'
        : 'min-h-[52px] justify-center gap-1 px-3 py-2'
      : 'min-h-[38px] justify-center gap-1 px-2.5 py-1.5'

    const surfaceClass = isHighlightedMission
      ? hasBoostedReward
        ? 'wf-mission-highlight-card border-l-[2.5px] border-l-[var(--accent)]'
        : item.isAntivirus
          ? 'wf-mission-highlight-card border-l-[2.5px] border-l-[var(--highlight)]'
          : 'wf-mission-highlight-card'
      : hasBoostedReward
        ? 'border-[var(--accent-border)] border-l-[2.5px] border-l-[var(--accent)] bg-[var(--bg-item)]'
        : item.isAntivirus
          ? 'border-[var(--border-hairline)] border-l-[2.5px] border-l-[var(--highlight)] bg-[var(--bg-item)]'
          : inAnimatedList
            ? 'border-[var(--border-hairline)] bg-[var(--bg-item)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-item)] hover:border-[var(--accent-border)]'

    return (
      <div
        style={
          isDefaultCompactPad && itemPadYDeltaPx > 0
            ? { paddingBlock: `${6 + itemPadYDeltaPx}px` }
            : undefined
        }
        className={`flex min-w-0 flex-col rounded-[var(--radius-item)] border transition-colors ${surfaceClass} ${tileHeightClass}`}
      >
        {/* 第 1 行：左 [阶位标] + 主任务名(含节点) + 特殊徽章，右 纯净加粗等宽声望/虚空刺翎 */}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={`wf-micro inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                item.isAntivirus
                  ? 'bg-[var(--highlight-soft)] text-[var(--highlight-text)]'
                  : 'bg-[var(--bg-panel)] text-[var(--text-secondary)]'
              }`}
            >
              {item.tierIndex}
            </span>

            <span
              className={`wf-title-item truncate ${
                isHighlightedMission
                  ? 'text-[var(--accent-text)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {item.missionType}
            </span>

            {isHighlightedMission && (
              <Star
                className="h-3 w-3 shrink-0 fill-current text-[var(--accent)]"
                aria-hidden="true"
              />
            )}

            {showNodeName && (
              <span className="wf-meta truncate text-[var(--text-secondary)]">
                {item.nodeName}
              </span>
            )}

            {item.isAntivirus ? (
              <span className="wf-badge bg-[var(--highlight-soft)] text-[var(--highlight-text)]">
                杀毒赏金
              </span>
            ) : (
              item.allyName && (
                <span className="wf-badge bg-[var(--bg-panel)] font-normal text-[var(--text-secondary)]">
                  {item.allyName}
                </span>
              )
            )}

            {/* 关闭挑战条件时，将 Lv 静默元信息并入第 1 行，绝不浪费空行 */}
            {!showChallengeRow && levelText && (
              <span className="wf-meta-tag shrink-0">{levelText}</span>
            )}
          </div>

          <span
            title={rewardSubtitle}
            className={`shrink-0 text-right text-[12.5px] font-normal tabular-nums ${
              item.isAntivirus
                ? 'text-[var(--highlight-text)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {item.rewardStandingText}
          </span>
        </div>

        {/* 第 2 行：左 挑战条件，右 Lv 静默元信息 */}
        {showChallengeRow && (
          <div className="flex min-w-0 items-center justify-between gap-2">
            <p
              title={challengeText}
              className="wf-body min-w-0 flex-1 whitespace-normal text-[var(--text-secondary)]"
            >
              {challengeText}
            </p>

            {levelText && (
              <span className="wf-meta-tag shrink-0">{levelText}</span>
            )}
          </div>
        )}

        {/* 奖励区：默认均衡（1999 单行 / 扎里曼&圣所最多 2 行封顶）| 仅重要奖励 | 展开全部三档，并叠加子模块筛选 */}
        <BountyRewardsInlineList
          rewards={item.rewards}
          title={`${item.tierIndex} 阶 · ${item.missionType}`}
          displayMode={rewardDisplayMode}
          maxInlineCount={maxInlineCount}
          wrapInline={wrapInline}
          maxInlineLines={maxInlineLines}
          showRare={config.showRareRewards}
          showUncommon={config.showUncommonRewards}
          showCommon={config.showCommonRewards}
          highlightQuery={trimmedRewardQuery}
          subFilter={subFilter}
          disabled={isEditMode && isGridMode}
        />
      </div>
    )
  }

  return (
    <CardShell
      title="区域赏金"
      iconId="module-area-bounties"
      headerRight={headerRight}
      bodyClassName={
        isSingleRow
          ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
          : undefined
      }
      editConfig={{
        label: '区域赏金子模块与显示设置',
        popoverTitle: '区域赏金设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <DragReorderList<AreaBountySubId>
              items={config.order}
              getItemKey={(id) => id}
              onReorder={setAreaBountiesOrder}
              className="space-y-1.5"
              itemClassName="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1.5"
              renderItem={(subId, { isDragging, dragHandleProps }) => {
                const meta = AREA_SUB_META[subId]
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
                        setAreaBountySubVisible(subId, checked)
                      }
                      ariaLabel={`切换${meta.title}显示状态`}
                    />
                  </div>
                )
              }}
            />

            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
              <span className="wf-body font-semibold text-[var(--text-primary)]">
                显示挑战条件
              </span>
              <FlipSwitch
                size="sm"
                checked={config.showChallengeDetails}
                onChange={setAreaBountiesShowChallenge}
                ariaLabel="切换显示挑战条件"
              />
            </div>

            <div className="space-y-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-2">
              <span className="block wf-body font-semibold text-[var(--text-primary)]">
                奖励显示
              </span>
              <RubberSegment<AreaBountyRewardDisplayMode>
                items={REWARD_DISPLAY_MODE_ITEMS}
                value={rewardDisplayMode}
                onChange={setAreaBountiesRewardDisplayMode}
                size="sm"
                radius={999}
                inset={2}
                stretch={70}
                squash={2}
                fullWidth
                equalSlots
                aria-label="选择区域赏金奖励显示模式"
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
                    onChange={setAreaBountiesShowRareRewards}
                    ariaLabel="切换显示区域赏金稀有奖励"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
                  <span className="wf-body font-semibold text-[var(--text-primary)]">
                    显示罕见奖励
                  </span>
                  <FlipSwitch
                    size="sm"
                    checked={config.showUncommonRewards}
                    onChange={setAreaBountiesShowUncommonRewards}
                    ariaLabel="切换显示区域赏金罕见奖励"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
                  <span className="wf-body font-semibold text-[var(--text-primary)]">
                    显示普通奖励
                  </span>
                  <FlipSwitch
                    size="sm"
                    checked={config.showCommonRewards}
                    onChange={setAreaBountiesShowCommonRewards}
                    ariaLabel="切换显示区域赏金普通奖励"
                  />
                </div>
              </>
            )}

            <QuickAddAlertButton
              preset={{ category: 'areaBounty' }}
              onBeforeOpen={close}
            />

            <HideModuleButton
              onHide={() => {
                close()
                setCardVisible('areaBounties', false)
              }}
            />
          </div>
        ),
      }}
      isLoading={isInitialLoading && totalItemsCount === 0}
      error={totalItemsCount === 0 ? bountyCycleError : null}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
    >
      <div
        className={`grid gap-3 ${BOUNTY_GRID_COLS_CLASS[cols]} ${
          isSingleRow ? 'min-h-0 flex-1 grid-rows-[minmax(0,1fr)]' : ''
        }`}
      >
        {visibleSubs.map((subId, index) => {
          const meta = AREA_SUB_META[subId]
          const hub = areaBounties[meta.storeKey]
          const isZariman = subId === 'zariman'
          const isHex = subId === 'hex'

          // 2 列下含 3 个子模块时，末项自动横跨 2 列并按整行宽度排布，杜绝留白空洞
          const isTrailingSpanTwo =
            cols === 2 && visibleSubs.length === 3 && index === 2
          const panelSubSpan = isTrailingSpanTwo ? gridW : subSpan
          const useTwoColGrid = panelSubSpan >= 8
          const subFilter =
            config.subFilters?.[subId] ?? createDefaultAreaBountySubFilter()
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
            hub.items.map((i) => i.missionType).filter(Boolean),
          )
          const subMissionOptions = sortMissionTypeLabels(
            [
              ...activeMissionSet,
              ...effectiveSelectedMissions,
              ...effectiveHighlightedMissions,
            ],
            activeMissionSet,
          )

          const filteredItems = hub.items.filter((item) => {
            if (
              effectiveSelectedMissions.length > 0 &&
              !effectiveSelectedMissions.includes(item.missionType)
            ) {
              return false
            }
            if (!bountyMatchesSubFilter(item.rewards, subFilter)) return false
            if (
              hasRewardQuery &&
              !bountyHasMatchingReward(item.rewards, trimmedRewardQuery)
            ) {
              return false
            }
            return true
          })

          // 动态均衡守门条件：3 列并排含 1999 + 默认奖励模式 + 无搜索/过滤 + 未压缩；
          // 扎里曼/圣所（5 条）收敛至最多 2 行奖励（上限 5 项且严禁 +N 孤立掉第 3 行），
          // 三列各自在面板内通过有上限弹性微调（py +3px / 行距 12px）实时吸收剩余像素差，落差过大自动退场
          const isThreeColDynamicBalanced =
            rewardDisplayMode === 'default' &&
            cols === 3 &&
            visibleSubs.length === 3 &&
            visibleSubs.includes('hex') &&
            !useTwoColGrid &&
            (!isFixedGridHeight || pixelHeight >= 600) &&
            !hasRewardQuery &&
            !isOnlySubFocus &&
            effectiveSelectedMissions.length === 0 &&
            !isCompactH &&
            filteredItems.length > 0 &&
            filteredItems.length === hub.items.length

          const isAreaTwoLineRewards =
            !isHex &&
            isThreeColDynamicBalanced &&
            filteredItems.length <= 5 &&
            hexVisibleItemCount > filteredItems.length

          const inlineMaxCount = isAreaTwoLineRewards ? 5 : 3
          const wrapInline = isAreaTwoLineRewards
          const maxInlineLines = isAreaTwoLineRewards ? 2 : undefined
          const balanceResetKey = `${config.showChallengeDetails ? 'c1' : 'c0'}-${rewardDisplayMode}-${cols}-${visibleSubs.join(',')}-${hexVisibleItemCount}`

          return (
            <div
              key={subId}
              className={`wf-area-sub-panel flex min-w-0 flex-col rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5 ${
                isSingleRow ? 'h-full min-h-0 overflow-hidden' : ''
              } ${isTrailingSpanTwo ? 'col-span-2' : ''}`}
            >
              {/* 子模块极简顶栏：左 完整中文名+容器自适应括号副标（有自定义图时显图标），右 派系徽章+独立奖励筛选器 */}
              <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {resolveCustomGameIcon(meta.iconId) !== null && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-chip)] bg-[var(--bg-card)] text-[var(--accent)]">
                      {meta.renderIcon('h-3.5 w-3.5')}
                    </span>
                  )}
                  <div className="flex min-w-0 items-baseline gap-0.5">
                    <h3 className="wf-title-sub shrink-0 whitespace-nowrap text-[var(--text-primary)]">
                      {meta.title}
                    </h3>
                    <span
                      data-sub={subId}
                      className="wf-area-sub-subtitle wf-meta shrink-0 whitespace-nowrap font-normal text-[var(--text-secondary)]"
                    >
                      {meta.subtitle}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {isHex && (
                    <button
                      type="button"
                      data-no-drag="true"
                      disabled={isEditMode && isGridMode}
                      onClick={() => focusCard('calendar1999')}
                      title="跳转到长期信息页的 1999 月历卡片"
                      className="wf-meta inline-flex h-6 shrink-0 cursor-pointer items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)] disabled:pointer-events-none disabled:opacity-50"
                    >
                      <span>1999 月历</span>
                      <ArrowUpRight
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  )}

                  {isZariman && hub.activeFaction && (
                    <span
                      data-sem-tone={
                        hub.activeFaction === 'Grineer'
                          ? 'crimson'
                          : hub.activeFaction === 'Corpus'
                            ? 'steel'
                            : 'slate'
                      }
                      className="wf-badge wf-sem-badge font-semibold"
                    >
                      {hub.activeFaction}
                    </span>
                  )}

                  <AreaBountySubFilterPopover
                    subId={subId}
                    title={meta.title}
                    items={hub.items}
                    filter={subFilter}
                    onChange={(patch) => updateAreaBountySubFilter(subId, patch)}
                    onReset={() => resetAreaBountySubFilter(subId)}
                    disabled={isEditMode && isGridMode}
                    extraFilter={{
                      missionOptions: subMissionOptions,
                      selectedMissions: effectiveSelectedMissions,
                      isMissionFilterOverridden:
                        missionFilterState.isOverridden,
                      isMissionFilterInheriting:
                        missionFilterState.isInheritingParent,
                      onToggleMission: (mission) =>
                        updateAreaBountySubFilter(subId, {
                          selectedMissions: toggleStringInList(
                            effectiveSelectedMissions,
                            mission,
                          ),
                        }),
                      onRestoreInheritedMissionFilter: () =>
                        updateAreaBountySubFilter(subId, {
                          selectedMissions: [],
                        }),
                      highlightedMissions: effectiveHighlightedMissions,
                      isMissionHighlightOverridden:
                        missionHighlightState.isOverridden,
                      isMissionHighlightInheriting:
                        missionHighlightState.isInheritingParent,
                      onToggleHighlightMission: (mission) =>
                        updateAreaBountySubFilter(subId, {
                          highlightedMissions: toggleStringInList(
                            effectiveHighlightedMissions,
                            mission,
                          ),
                        }),
                      onRestoreInheritedMissionHighlight: () =>
                        updateAreaBountySubFilter(subId, {
                          highlightedMissions: null,
                        }),
                    }}
                  />
                </div>
              </div>

              {hub.items.length === 0 ? (
                <div className="wf-body flex flex-1 items-center justify-center rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]/60 py-6 text-center text-[var(--text-secondary)]">
                  暂无{meta.title}实时赏金数据
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="wf-meta flex flex-1 flex-col items-center justify-center gap-2 rounded-[var(--radius-item)] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)]/45 px-3 py-6 text-center text-[var(--text-muted)]">
                  <span>
                    {hasRewardQuery
                      ? `无含「${trimmedRewardQuery}」的赏金`
                      : '当前筛选下无匹配赏金'}
                  </span>
                  {isOnlySubFocus && (
                    <button
                      type="button"
                      onClick={() => resetAreaBountySubFilter(subId)}
                      className="wf-meta cursor-pointer rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
                    >
                      重置{meta.title}筛选
                    </button>
                  )}
                </div>
              ) : useTwoColGrid ? (
                <BountySubGridScrollArea enabled={isSingleRow}>
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 ${
                      isCompactH ? 'gap-1.5' : 'gap-2'
                    }`}
                  >
                    {filteredItems.map((item, idx) => {
                      const isOddLast =
                        filteredItems.length % 2 === 1 &&
                        idx === filteredItems.length - 1
                      return (
                        <div
                          key={item.id}
                          className={isOddLast ? 'sm:col-span-2' : undefined}
                        >
                          {renderBountyRow(
                            item,
                            isHex,
                            false,
                            subFilter,
                            inlineMaxCount,
                            wrapInline,
                            highlightedMissionSet.has(item.missionType),
                          )}
                        </div>
                      )
                    })}
                  </div>
                </BountySubGridScrollArea>
              ) : (
                <BalancedAreaBountyList
                  listKey={`${subId}-${config.showChallengeDetails ? 'desc' : 'min'}-${rewardDisplayMode}-${config.showRareRewards ? 'r' : ''}${config.showUncommonRewards ? 'u' : ''}${config.showCommonRewards ? 'c' : ''}-${isSingleRow ? 'row' : 'stack'}`}
                  items={filteredItems}
                  isSingleRow={isSingleRow}
                  balanceEnabled={isThreeColDynamicBalanced}
                  resetKey={balanceResetKey}
                  ariaLabel={`${meta.title}赏金列表`}
                  renderItem={(item, itemPadYDeltaPx) =>
                    renderBountyRow(
                      item,
                      isHex,
                      true,
                      subFilter,
                      inlineMaxCount,
                      wrapInline,
                      highlightedMissionSet.has(item.missionType),
                      maxInlineLines,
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
