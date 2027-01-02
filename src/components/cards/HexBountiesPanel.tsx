/**
 * 1999（霍瓦尼亚）实时赏金共享渲染组件
 * - 复用 useEndgameDataStore.areaBounties.hex1999 与 useLayoutStore.areaBountiesConfig，严禁重复发起网络请求；
 * - 供 Calendar1999Card 下方内嵌复用（不渲染「1999 日历 ↗」按钮，杜绝套娃跳转），
 *   与 AreaBountiesCard 保持 100% 一致的任务筛选、高亮与奖励展示体验。
 */

import { useMemo } from 'react'
import { Clock, Star } from 'lucide-react'
import {
  resolveInheritedMissionFilter,
  resolveInheritedMissionList,
  sortMissionTypeLabels,
  toggleStringInList,
} from '../../constants/missionTypeOrder'
import {
  createDefaultAreaBountySubFilter,
  type AreaBountyRewardDisplayMode,
} from '../../store/defaultLayouts'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import type { AreaBountyItem } from '../../types/endgame'
import { formatCountdown } from '../../utils/time'
import { AreaBountySubFilterPopover } from '../ui/AreaBountySubFilterPopover'
import {
  BountyRewardsInlineList,
  bountyHasFocusedReward,
  bountyMatchesSubFilter,
} from '../ui/BountyRewardsPopover'

export interface EmbeddedHexBountiesPanelProps {
  nowMs: number
  useTwoCols?: boolean
  disabled?: boolean
}

export function EmbeddedHexBountiesPanel({
  nowMs,
  useTwoCols = true,
  disabled = false,
}: EmbeddedHexBountiesPanelProps) {
  const areaBounties = useEndgameDataStore((s) => s.areaBounties)
  const hub = areaBounties.hex1999

  const config = useLayoutStore((s) => s.areaBountiesConfig)
  const updateAreaBountySubFilter = useLayoutStore(
    (s) => s.updateAreaBountySubFilter,
  )
  const resetAreaBountySubFilter = useLayoutStore(
    (s) => s.resetAreaBountySubFilter,
  )

  const rewardDisplayMode: AreaBountyRewardDisplayMode =
    config.rewardDisplayMode ?? (config.expandAllRewards ? 'all' : 'default')
  const isAllRewardMode = rewardDisplayMode === 'all'

  const subFilter =
    config.subFilters?.hex ?? createDefaultAreaBountySubFilter()
  const parentHighlightedMissions = config.highlightedMissions ?? []

  const missionFilterState = resolveInheritedMissionFilter(
    [],
    subFilter.selectedMissions ?? [],
  )
  const missionHighlightState = resolveInheritedMissionList(
    parentHighlightedMissions,
    subFilter.highlightedMissions,
  )
  const effectiveSelectedMissions = missionFilterState.effective
  const effectiveHighlightedMissions = missionHighlightState.effective
  const highlightedMissionSet = useMemo(
    () => new Set(effectiveHighlightedMissions),
    [effectiveHighlightedMissions],
  )

  const isOnlySubFocus =
    (subFilter.focusRewards.length > 0 && subFilter.focusMode === 'only') ||
    missionFilterState.isOverridden

  const subMissionOptions = useMemo(() => {
    const activeMissionSet = new Set(
      hub.items.map((i) => i.missionType).filter(Boolean),
    )
    return sortMissionTypeLabels(
      [
        ...activeMissionSet,
        ...effectiveSelectedMissions,
        ...effectiveHighlightedMissions,
      ],
      activeMissionSet,
    )
  }, [hub.items, effectiveSelectedMissions, effectiveHighlightedMissions])

  const filteredItems = useMemo(
    () =>
      hub.items.filter((item) => {
        if (
          effectiveSelectedMissions.length > 0 &&
          !effectiveSelectedMissions.includes(item.missionType)
        ) {
          return false
        }
        if (!bountyMatchesSubFilter(item.rewards, subFilter)) return false
        return true
      }),
    [hub.items, effectiveSelectedMissions, subFilter],
  )

  const expiryMs = hub.expiryMs ?? areaBounties.expiryMs
  const countdownText = formatCountdown(expiryMs, nowMs, { padHours: false })

  const renderItem = (item: AreaBountyItem) => {
    const levelText = item.levelRangeText
    const challengeText = item.challengeDescription.trim()
    const showChallengeRow =
      config.showChallengeDetails && challengeText.length > 0
    const rewardSubtitle = `基础 ${item.rewardStandingText} · 钢铁 ${item.steelPathStandingText}`
    const isHighlightedMission = highlightedMissionSet.has(item.missionType)
    const hasBoostedReward =
      subFilter.focusRewards.length > 0 &&
      bountyHasFocusedReward(item.rewards, subFilter)

    const tileHeightClass = showChallengeRow
      ? !isAllRewardMode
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
          : 'border-[var(--border-hairline)] bg-[var(--bg-item)] hover:border-[var(--accent-border)]'

    return (
      <div
        className={`flex min-w-0 flex-col rounded-[var(--radius-item)] border transition-colors ${surfaceClass} ${tileHeightClass}`}
      >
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

        <BountyRewardsInlineList
          rewards={item.rewards}
          title={`${item.tierIndex} 阶 · ${item.missionType}`}
          displayMode={rewardDisplayMode}
          maxInlineCount={3}
          wrapInline={false}
          showRare={config.showRareRewards}
          showUncommon={config.showUncommonRewards}
          showCommon={config.showCommonRewards}
          subFilter={subFilter}
          disabled={disabled}
        />
      </div>
    )
  }

  return (
    <div
      data-no-drag="true"
      className="flex min-w-0 flex-col rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5"
    >
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-1">
          <h3 className="wf-title-sub shrink-0 whitespace-nowrap text-[var(--text-primary)]">
            1999 实时赏金
          </h3>
          <span className="wf-meta hidden truncate font-normal text-[var(--text-secondary)] sm:inline">
            （霍瓦尼亚中央商场）
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {expiryMs !== null && (
            <span
              title="1999 赏金刷新倒计时"
              className="wf-meta inline-flex items-center gap-1 text-[var(--text-secondary)] tabular-nums"
            >
              <Clock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
              <span>{countdownText}</span>
            </span>
          )}

          <AreaBountySubFilterPopover
            subId="hex"
            title="1999"
            items={hub.items}
            filter={subFilter}
            onChange={(patch) => updateAreaBountySubFilter('hex', patch)}
            onReset={() => resetAreaBountySubFilter('hex')}
            disabled={disabled}
            extraFilter={{
              missionOptions: subMissionOptions,
              selectedMissions: effectiveSelectedMissions,
              isMissionFilterOverridden: missionFilterState.isOverridden,
              isMissionFilterInheriting: missionFilterState.isInheritingParent,
              onToggleMission: (mission) =>
                updateAreaBountySubFilter('hex', {
                  selectedMissions: toggleStringInList(
                    effectiveSelectedMissions,
                    mission,
                  ),
                }),
              onRestoreInheritedMissionFilter: () =>
                updateAreaBountySubFilter('hex', { selectedMissions: [] }),
              highlightedMissions: effectiveHighlightedMissions,
              isMissionHighlightOverridden: missionHighlightState.isOverridden,
              isMissionHighlightInheriting:
                missionHighlightState.isInheritingParent,
              onToggleHighlightMission: (mission) =>
                updateAreaBountySubFilter('hex', {
                  highlightedMissions: toggleStringInList(
                    effectiveHighlightedMissions,
                    mission,
                  ),
                }),
              onRestoreInheritedMissionHighlight: () =>
                updateAreaBountySubFilter('hex', { highlightedMissions: null }),
            }}
          />
        </div>
      </div>

      {hub.items.length === 0 ? (
        <div className="wf-body flex items-center justify-center rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]/60 py-5 text-center text-[var(--text-secondary)]">
          暂无 1999 实时赏金数据
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="wf-meta flex flex-col items-center justify-center gap-2 rounded-[var(--radius-item)] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)]/45 px-3 py-5 text-center text-[var(--text-muted)]">
          <span>当前筛选下无匹配 1999 赏金</span>
          {isOnlySubFocus && (
            <button
              type="button"
              onClick={() => resetAreaBountySubFilter('hex')}
              className="wf-meta cursor-pointer rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
            >
              重置 1999 筛选
            </button>
          )}
        </div>
      ) : (
        <div
          className={`grid gap-2 ${
            useTwoCols ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {filteredItems.map((item, idx) => {
            const isOddLast =
              useTwoCols &&
              filteredItems.length % 2 === 1 &&
              idx === filteredItems.length - 1
            return (
              <div
                key={item.id}
                className={isOddLast ? 'sm:col-span-2' : undefined}
              >
                {renderItem(item)}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
