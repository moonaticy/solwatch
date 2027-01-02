import { useMemo, useState, type ReactNode } from 'react'
import { Clock, Star } from 'lucide-react'
import {
  resolveInheritedMissionFilter,
  resolveInheritedMissionList,
  sortMissionTypeLabels,
  toggleStringInList,
} from '../../constants/missionTypeOrder'
import {
  createDefaultFornaxBountySubFilter,
  resolveAggregateSubGrid,
  type FornaxBountySubFilter,
  type FornaxBountySubId,
  type FornaxRewardDisplayMode,
} from '../../store/defaultLayouts'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import type { FornaxBountyItem } from '../../types/endgame'
import { formatCountdown } from '../../utils/time'
import {
  FornaxCasinoBountyIcon,
  FornaxDocksBountyIcon,
  FornaxJunkyardBountyIcon,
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

export interface FornaxBountiesCardProps {
  nowMs: number
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

interface FornaxSubMeta {
  id: FornaxBountySubId
  iconId: BountyIconId
  title: string
  renderIcon: (className?: string) => ReactNode
}

const FORNAX_SUB_META: Record<FornaxBountySubId, FornaxSubMeta> = {
  casino: {
    id: 'casino',
    iconId: 'bounty-fornax-casino',
    title: '终绽休息室',
    renderIcon: (className = 'h-3.5 w-3.5') => (
      <GameIcon
        id="bounty-fornax-casino"
        size={className.includes('h-3 w-3') ? 12 : 14}
        fallback={<FornaxCasinoBountyIcon className={className} />}
      />
    ),
  },
  docks: {
    id: 'docks',
    iconId: 'bounty-fornax-docks',
    title: '万生巢 90-BF',
    renderIcon: (className = 'h-3.5 w-3.5') => (
      <GameIcon
        id="bounty-fornax-docks"
        size={className.includes('h-3 w-3') ? 12 : 14}
        fallback={<FornaxDocksBountyIcon className={className} />}
      />
    ),
  },
  junkyard: {
    id: 'junkyard',
    iconId: 'bounty-fornax-junkyard',
    title: '长者锈园',
    renderIcon: (className = 'h-3.5 w-3.5') => (
      <GameIcon
        id="bounty-fornax-junkyard"
        size={className.includes('h-3 w-3') ? 12 : 14}
        fallback={<FornaxJunkyardBountyIcon className={className} />}
      />
    ),
  },
}

const FORNAX_REWARD_MODE_ITEMS: readonly RubberSegmentItem<FornaxRewardDisplayMode>[] =
  [
    { value: 'core', label: '核心' },
    { value: 'all', label: '全部' },
  ]

export function FornaxBountiesCard({
  nowMs,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: FornaxBountiesCardProps) {
  const { gridW, pixelHeight, isFixedGridHeight } = useCardLayout()
  const isCompactH = isFixedGridHeight && pixelHeight <= 320

  const fornaxBounties = useEndgameDataStore((s) => s.fornaxBounties)
  const isInitialLoading = useEndgameDataStore((s) => s.isInitialLoading)
  const fornaxError = useEndgameDataStore(
    (s) => s.bountyCycleError ?? s.parseErrors.fornaxBounties,
  )

  const config = useLayoutStore((s) => s.fornaxBountiesConfig)
  const setFornaxBountiesOrder = useLayoutStore((s) => s.setFornaxBountiesOrder)
  const setFornaxBountySubVisible = useLayoutStore(
    (s) => s.setFornaxBountySubVisible,
  )
  const setFornaxBountiesShowChallenge = useLayoutStore(
    (s) => s.setFornaxBountiesShowChallenge,
  )
  const setFornaxBountiesRewardDisplayMode = useLayoutStore(
    (s) => s.setFornaxBountiesRewardDisplayMode,
  )
  const setFornaxBountiesHighlightedMissions = useLayoutStore(
    (s) => s.setFornaxBountiesHighlightedMissions,
  )
  const updateFornaxBountySubFilter = useLayoutStore(
    (s) => s.updateFornaxBountySubFilter,
  )
  const resetFornaxBountySubFilter = useLayoutStore(
    (s) => s.resetFornaxBountySubFilter,
  )
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const rewardDisplayMode: FornaxRewardDisplayMode =
    config.rewardDisplayMode ?? 'core'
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

  const unifiedExpiryMs = useMemo(() => {
    for (const subId of visibleSubs) {
      const exp = fornaxBounties[subId].expiryMs
      if (exp !== null) return exp
    }
    return fornaxBounties.expiryMs
  }, [visibleSubs, fornaxBounties])

  const countdownText = formatCountdown(unifiedExpiryMs, nowMs, {
    padHours: false,
  })

  const totalItemsCount = useMemo(
    () =>
      visibleSubs.reduce(
        (sum, subId) => sum + fornaxBounties[subId].items.length,
        0,
      ),
    [visibleSubs, fornaxBounties],
  )

  const allHeaderMissionOptions = useMemo(() => {
    const activeSet = new Set<string>()
    for (const subId of visibleSubs) {
      for (const item of fornaxBounties[subId].items) {
        if (item.missionType) activeSet.add(item.missionType)
      }
    }
    return sortMissionTypeLabels(
      [...activeSet, ...headerSelectedMissions, ...parentHighlightedMissions],
      activeSet,
    )
  }, [
    visibleSubs,
    fornaxBounties,
    headerSelectedMissions,
    parentHighlightedMissions,
  ])

  const isNarrowCard = isGridMode && gridW <= 4

  const headerRight = (
    <div className="flex items-center gap-1.5">
      <MissionFilterHighlightPopover
        mode="bountyHeader"
        title="熔城赏金"
        missionOptions={allHeaderMissionOptions}
        selectedMissions={headerSelectedMissions}
        onToggleSelectedMission={(mission) =>
          setHeaderSelectedMissions((prev) => toggleStringInList(prev, mission))
        }
        onClearSelectedMissions={() => setHeaderSelectedMissions([])}
        highlightedMissions={parentHighlightedMissions}
        onToggleHighlightedMission={(mission) =>
          setFornaxBountiesHighlightedMissions(
            toggleStringInList(parentHighlightedMissions, mission),
          )
        }
        onClearHighlightedMissions={() =>
          setFornaxBountiesHighlightedMissions([])
        }
        disabled={isEditMode && isGridMode}
      />

      <BountyHeaderRewardSearch
        id="fornax-bounties-reward-filter"
        name="fornaxBountiesRewardFilter"
        value={rewardQuery}
        onChange={setRewardQuery}
        ariaLabel="筛选熔城赏金奖励"
        clearAriaLabel="清空熔城赏金奖励筛选"
        isNarrowCard={isNarrowCard}
      />

      <span title="熔城赏金刷新倒计时" className="wf-header-timer">
        <Clock
          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
          aria-hidden="true"
        />
        <span>{countdownText}</span>
      </span>
    </div>
  )

  const renderBountyRow = (
    item: FornaxBountyItem,
    inAnimatedList: boolean,
    subFilter: FornaxBountySubFilter,
    isHighlightedMission: boolean,
  ) => {
    const challengeName = item.challengeName.trim()
    const challengeDesc = item.challengeDescription.trim()
    const showChallengeRow =
      config.showChallengeDetails &&
      (challengeName.length > 0 || challengeDesc.length > 0)
    const rewardSubtitle = `基础 ${item.rewardStandingText} · 钢铁 ${item.steelPathStandingText}`
    const hasBoostedReward =
      subFilter.focusRewards.length > 0 &&
      bountyHasFocusedReward(item.rewards, subFilter)

    const tileHeightClass = showChallengeRow
      ? isCompactH || !isAllRewardMode
        ? 'min-h-[46px] justify-center gap-1 px-2.5 py-1.5'
        : 'min-h-[52px] justify-center gap-1 px-3 py-2'
      : 'min-h-[38px] justify-center gap-1 px-2.5 py-1.5'

    const surfaceClass = isHighlightedMission
      ? hasBoostedReward
        ? 'wf-mission-highlight-card border-l-[2.5px] border-l-[var(--accent)]'
        : 'wf-mission-highlight-card'
      : hasBoostedReward
        ? 'border-[var(--accent-border)] border-l-[2.5px] border-l-[var(--accent)] bg-[var(--bg-item)]'
        : inAnimatedList
          ? 'border-[var(--border-hairline)] bg-[var(--bg-item)]'
          : 'border-[var(--border-hairline)] bg-[var(--bg-item)] hover:border-[var(--accent-border)]'

    return (
      <div
        className={`flex min-w-0 flex-col rounded-[var(--radius-item)] border transition-colors ${surfaceClass} ${tileHeightClass}`}
      >
        {/* 第 1 行：左 [阶位圆标] + 简洁任务类型（不复读节点名与枢纽后缀）+ 阶位等级，右 声望 */}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="wf-micro inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-panel)] text-[var(--text-secondary)]">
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

            {!showChallengeRow && (
              <span className="wf-meta-tag shrink-0">{item.levelRangeText}</span>
            )}
          </div>

          <span
            title={rewardSubtitle}
            className="shrink-0 text-right text-[12.5px] font-normal tabular-nums text-[var(--text-secondary)]"
          >
            {item.rewardStandingText}
          </span>
        </div>

        {/* 第 2 行：左 附加挑战名 + 条件，右 阶位等级 */}
        {showChallengeRow && (
          <div className="flex min-w-0 items-start justify-between gap-2">
            <p
              title={
                challengeName && challengeDesc !== challengeName
                  ? `${challengeName}：${challengeDesc}`
                  : challengeDesc || challengeName
              }
              className="wf-body min-w-0 flex-1 whitespace-normal text-[var(--text-secondary)]"
            >
              {challengeName && challengeDesc && challengeDesc !== challengeName ? (
                <>
                  <span className="text-[var(--text-primary)]">
                    {challengeName}
                  </span>
                  <span className="mx-1 text-[var(--text-muted)]">·</span>
                  <span>{challengeDesc}</span>
                </>
              ) : (
                challengeDesc || challengeName
              )}
            </p>

            <span className="wf-meta-tag shrink-0 pt-0.5">
              {item.levelRangeText}
            </span>
          </div>
        )}

        {/* 第 3 行：核心稀缺奖励芯片（仅 Brysko 三部件蓝图与阿耶精华走 .wf-chip-highlight）+ 单行动态让位 +N 浮层 */}
        <BountyRewardsInlineList
          rewards={item.rewards}
          title={`${item.tierIndex} 阶 · ${item.missionType}`}
          displayMode={isAllRewardMode ? 'all' : 'important'}
          maxInlineCount={4}
          wrapInline={false}
          showRare
          showUncommon
          showCommon
          highlightQuery={trimmedRewardQuery}
          subFilter={subFilter}
          disabled={isEditMode && isGridMode}
        />
      </div>
    )
  }

  return (
    <CardShell
      title="熔城赏金"
      titleExtra={
        !isNarrowCard ? (
          <span className="wf-meta hidden shrink-0 whitespace-nowrap font-normal text-[var(--text-secondary)] sm:inline">
            Tau 星系
          </span>
        ) : undefined
      }
      iconId="module-fornax-bounties"
      headerRight={headerRight}
      bodyClassName={
        isSingleRow
          ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
          : undefined
      }
      editConfig={{
        label: '熔城赏金枢纽与显示设置',
        popoverTitle: '熔城赏金设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <DragReorderList<FornaxBountySubId>
              items={config.order}
              getItemKey={(id) => id}
              onReorder={setFornaxBountiesOrder}
              className="space-y-1.5"
              itemClassName="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1.5"
              renderItem={(subId, { isDragging, dragHandleProps }) => {
                const meta = FORNAX_SUB_META[subId]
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
                        setFornaxBountySubVisible(subId, checked)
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
                onChange={setFornaxBountiesShowChallenge}
                ariaLabel="切换显示熔城赏金挑战条件"
              />
            </div>

            <div className="space-y-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-2">
              <span className="block wf-body font-semibold text-[var(--text-primary)]">
                奖励显示
              </span>
              <RubberSegment<FornaxRewardDisplayMode>
                items={FORNAX_REWARD_MODE_ITEMS}
                value={rewardDisplayMode}
                onChange={setFornaxBountiesRewardDisplayMode}
                size="sm"
                radius={999}
                inset={2}
                stretch={70}
                squash={2}
                fullWidth
                equalSlots
                aria-label="选择熔城赏金奖励显示模式"
                className="[--rs-h:32px] [--rs-font:13px] [--rs-pad:8px]"
              />
            </div>

            <QuickAddAlertButton
              preset={{ category: 'fornaxBounty' }}
              onBeforeOpen={close}
            />

            <HideModuleButton
              onHide={() => {
                close()
                setCardVisible('fornaxBounties', false)
              }}
            />
          </div>
        ),
      }}
      isLoading={isInitialLoading && totalItemsCount === 0}
      error={totalItemsCount === 0 ? fornaxError : null}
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
          const meta = FORNAX_SUB_META[subId]
          const hub = fornaxBounties[subId]

          const isTrailingSpanTwo =
            cols === 2 && visibleSubs.length === 3 && index === 2
          const panelSubSpan = isTrailingSpanTwo ? gridW : subSpan
          const useTwoColGrid = panelSubSpan >= 8
          const subFilter =
            config.subFilters?.[subId] ?? createDefaultFornaxBountySubFilter()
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
          const excludedChallenges = subFilter.excludedChallenges ?? []
          const hasSubFilterConstraint =
            (subFilter.focusRewards.length > 0 &&
              subFilter.focusMode === 'only') ||
            missionFilterState.isOverridden ||
            excludedChallenges.length > 0

          const activeMissionSet = new Set(
            hub.items.map((i) => i.missionType).filter(Boolean),
          )
          const missionOptions = sortMissionTypeLabels(
            [
              ...activeMissionSet,
              ...effectiveSelectedMissions,
              ...effectiveHighlightedMissions,
            ],
            activeMissionSet,
          )
          const challengeOptions = Array.from(
            new Set([
              ...hub.items.map((i) => i.challengeName).filter(Boolean),
              ...excludedChallenges,
            ]),
          )

          const filteredItems = hub.items.filter((item) => {
            if (
              effectiveSelectedMissions.length > 0 &&
              !effectiveSelectedMissions.includes(item.missionType)
            ) {
              return false
            }
            if (
              excludedChallenges.length > 0 &&
              excludedChallenges.includes(item.challengeName)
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

          return (
            <div
              key={subId}
              className={`flex min-w-0 flex-col rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5 ${
                isSingleRow ? 'h-full min-h-0 overflow-hidden' : ''
              } ${isTrailingSpanTwo ? 'col-span-2' : ''}`}
            >
              {/* 枢纽子栏顶栏：左 <h3> 枢纽名（有自定义图时显图标），右 独立任务/挑战/奖励筛选器 */}
              <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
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
                  <AreaBountySubFilterPopover
                    subId={subId}
                    title={meta.title}
                    items={hub.items}
                    filter={subFilter}
                    onChange={(patch) =>
                      updateFornaxBountySubFilter(subId, patch)
                    }
                    onReset={() => resetFornaxBountySubFilter(subId)}
                    disabled={isEditMode && isGridMode}
                    extraFilter={{
                      missionOptions,
                      selectedMissions: effectiveSelectedMissions,
                      isMissionFilterOverridden:
                        missionFilterState.isOverridden,
                      isMissionFilterInheriting:
                        missionFilterState.isInheritingParent,
                      onToggleMission: (mission) =>
                        updateFornaxBountySubFilter(subId, {
                          selectedMissions: toggleStringInList(
                            effectiveSelectedMissions,
                            mission,
                          ),
                        }),
                      onRestoreInheritedMissionFilter: () =>
                        updateFornaxBountySubFilter(subId, {
                          selectedMissions: [],
                        }),
                      highlightedMissions: effectiveHighlightedMissions,
                      isMissionHighlightOverridden:
                        missionHighlightState.isOverridden,
                      isMissionHighlightInheriting:
                        missionHighlightState.isInheritingParent,
                      onToggleHighlightMission: (mission) =>
                        updateFornaxBountySubFilter(subId, {
                          highlightedMissions: toggleStringInList(
                            effectiveHighlightedMissions,
                            mission,
                          ),
                        }),
                      onRestoreInheritedMissionHighlight: () =>
                        updateFornaxBountySubFilter(subId, {
                          highlightedMissions: null,
                        }),
                      challengeOptions,
                      excludedChallenges,
                      onToggleExcludedChallenge: (challenge) =>
                        updateFornaxBountySubFilter(subId, {
                          excludedChallenges: toggleStringInList(
                            excludedChallenges,
                            challenge,
                          ),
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
                  {hasSubFilterConstraint && (
                    <button
                      type="button"
                      onClick={() => resetFornaxBountySubFilter(subId)}
                      className="wf-meta cursor-pointer rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-soft-hover)]"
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
                            false,
                            subFilter,
                            highlightedMissionSet.has(item.missionType),
                          )}
                        </div>
                      )
                    })}
                  </div>
                </BountySubGridScrollArea>
              ) : (
                <AnimatedList<FornaxBountyItem>
                  key={`${subId}-${config.showChallengeDetails ? 'desc' : 'min'}-${rewardDisplayMode}-${isSingleRow ? 'row' : 'stack'}`}
                  items={filteredItems}
                  getItemKey={(item) => item.id}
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
                  ariaLabel={`${meta.title}赏金列表`}
                  renderItem={(item) =>
                    renderBountyRow(
                      item,
                      true,
                      subFilter,
                      highlightedMissionSet.has(item.missionType),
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
