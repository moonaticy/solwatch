import { useId, useMemo } from 'react'
import { FilterX, RotateCcw, Star } from 'lucide-react'
import { sortMissionTypeLabels } from '../../constants/missionTypeOrder'
import { VOID_TIER_LIST, type VoidTierCode } from '../../i18n/zh-CN'
import type {
  FissureCategory,
  FissureItem,
  FissuresData,
} from '../../services/parsers/types'
import {
  ALL_FISSURE_CATEGORIES,
  COMMON_FISSURE_MISSION_TYPES,
} from '../../store/defaultLayouts'
import { useLayoutStore } from '../../store/useLayoutStore'
import { formatCountdown } from '../../utils/time'
import { GameIcon } from '../icons/GameIcon'
import {
  resolveCustomGameIcon,
  type GameIconId,
} from '../icons/iconRegistry'
import { AnimatedList } from '../ui/AnimatedList'
import { MissionFilterHighlightPopover } from '../ui/MissionFilterHighlightPopover'
import {
  RubberSegment,
  type RubberSegmentItem,
} from '../ui/RubberSegment'
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '../ui/SearchableSelect'
import { SelectChip } from '../ui/SelectChip'
import { SlidingNumber } from '../ui/SlidingNumber'
import { HideModuleButton, QuickAddAlertButton } from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface FissuresCardProps {
  data: FissuresData
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

export const FISSURE_CATEGORY_TABS: ReadonlyArray<{
  key: FissureCategory
  label: string
}> = [
  { key: 'normal', label: '普通' },
  { key: 'steel-path', label: '钢铁' },
  { key: 'void-storm', label: '虚空风暴' },
]

/**
 * 6 个遗物纪元映射至 OKLCH 编辑级游戏语义色（贴合遗物直觉，按 semanticToneMode 动态呈现 vivid / harmonized / minimal）：
 * 古纪（copper 赤铜）/ 前纪（emerald 翠绿）/ 中纪（steel 银蓝钢蓝）/ 后纪（gold 明金）/ 安魂（crimson 绯红）/ 全能（omnia 虚空珍珠微光）
 */
const TIER_SEMANTIC_TONE: Record<VoidTierCode, string> = {
  VoidT1: 'copper',
  VoidT2: 'emerald',
  VoidT3: 'steel',
  VoidT4: 'gold',
  VoidT5: 'crimson',
  VoidT6: 'omnia',
}

const VOID_TIER_ICON_MAP: Record<VoidTierCode, GameIconId> = {
  VoidT1: 'relic-lith',
  VoidT2: 'relic-meso',
  VoidT3: 'relic-neo',
  VoidT4: 'relic-axi',
  VoidT5: 'relic-requiem',
  VoidT6: 'relic-omnia',
}

/** 四分之一宽度下裂缝纪元单字缩写（拉回二分之一宽度 w >= 6 时自动复原完整名称） */
const VOID_TIER_SHORT_LABELS: Record<VoidTierCode, string> = {
  VoidT1: '古',
  VoidT2: '前',
  VoidT3: '中',
  VoidT4: '后',
  VoidT5: '魂',
  VoidT6: '全',
}

export function FissuresCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: FissuresCardProps) {
  const defaultMissionSelectId = useId()
  const {
    gridW,
    heightTier,
    isRowAlignBrowse,
    isAnchoredScrollCard,
    soloScrollMaxHeightPx,
  } = useCardLayout()
  const isTwoColList = gridW >= 8
  const isCompactTierLabels = isGridMode && gridW <= 4
  const placeTabsInHeader = isGridMode && gridW >= 6
  const isSoloScrollMode =
    isRowAlignBrowse && !isAnchoredScrollCard && soloScrollMaxHeightPx !== null
  const useFillScrollLayout = isGridMode && !isSoloScrollMode
  const isSpaciousHeight =
    !isGridMode || isRowAlignBrowse || heightTier === 'l' || heightTier === 'xl'

  const {
    activeTab,
    selectedTier,
    selectedMission,
    visibleCategories,
    defaultTab,
    defaultTier,
    defaultMission,
    highlightedMissions,
  } = useLayoutStore((s) => s.fissurePrefs)

  const setFissureTab = useLayoutStore((s) => s.setFissureTab)
  const setFissureTier = useLayoutStore((s) => s.setFissureTier)
  const setFissureMission = useLayoutStore((s) => s.setFissureMission)
  const toggleFissureCategoryVisible = useLayoutStore(
    (s) => s.toggleFissureCategoryVisible,
  )
  const setFissureDefaultTab = useLayoutStore((s) => s.setFissureDefaultTab)
  const setFissureDefaultTier = useLayoutStore((s) => s.setFissureDefaultTier)
  const setFissureDefaultMission = useLayoutStore(
    (s) => s.setFissureDefaultMission,
  )
  const setFissureHighlightedMissions = useLayoutStore(
    (s) => s.setFissureHighlightedMissions,
  )
  const toggleFissureHighlightedMission = useLayoutStore(
    (s) => s.toggleFissureHighlightedMission,
  )
  const clearFissureRuntimeFilters = useLayoutStore(
    (s) => s.clearFissureRuntimeFilters,
  )
  const resetFissureFilters = useLayoutStore((s) => s.resetFissureFilters)
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const safeVisibleCategories =
    visibleCategories.length > 0 ? visibleCategories : ALL_FISSURE_CATEGORIES

  const allowedTabs = useMemo(
    () =>
      FISSURE_CATEGORY_TABS.filter((tab) =>
        safeVisibleCategories.includes(tab.key),
      ),
    [safeVisibleCategories],
  )

  const effectiveActiveTab: FissureCategory = safeVisibleCategories.includes(
    activeTab,
  )
    ? activeTab
    : safeVisibleCategories[0]

  // 组件渲染层二次实时剔除过期裂缝（确保倒计时归零瞬间立即移除，绝无负数或僵尸裂缝）
  const liveNormal = useMemo(
    () => data.normal.filter((f) => f.expiryMs > nowMs),
    [data.normal, nowMs],
  )
  const liveSteelPath = useMemo(
    () => data.steelPath.filter((f) => f.expiryMs > nowMs),
    [data.steelPath, nowMs],
  )
  const liveVoidStorms = useMemo(
    () => data.voidStorms.filter((f) => f.expiryMs > nowMs),
    [data.voidStorms, nowMs],
  )

  const currentTabList: FissureItem[] =
    effectiveActiveTab === 'steel-path'
      ? liveSteelPath
      : effectiveActiveTab === 'void-storm'
        ? liveVoidStorms
        : liveNormal

  // 合并常用任务类型、当前活跃任务类型与已持久化的筛选/高亮任务，统一按「好任务优先」排序
  const missionOptions = useMemo(() => {
    const activeSet = new Set<string>()
    currentTabList.forEach((item) => {
      if (item.missionType) activeSet.add(item.missionType)
    })

    const combined = new Set<string>(COMMON_FISSURE_MISSION_TYPES)
    activeSet.forEach((m) => combined.add(m))
    if (selectedMission !== 'ALL') {
      combined.add(selectedMission)
    }
    if (defaultMission !== 'ALL') {
      combined.add(defaultMission)
    }
    highlightedMissions.forEach((m) => combined.add(m))

    return sortMissionTypeLabels(combined, activeSet)
  }, [currentTabList, selectedMission, defaultMission, highlightedMissions])

  const highlightedMissionSet = useMemo(
    () => new Set(highlightedMissions),
    [highlightedMissions],
  )

  const missionFilterSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: 'ALL', label: '全部任务' },
      ...missionOptions.map((m) => ({ value: m, label: m })),
    ],
    [missionOptions],
  )

  const defaultMissionSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: 'ALL', label: '全部任务类型' },
      ...missionOptions.map((m) => ({ value: m, label: m })),
    ],
    [missionOptions],
  )

  const tabAndMissionList = useMemo(() => {
    if (selectedMission === 'ALL') return currentTabList
    return currentTabList.filter((item) => item.missionType === selectedMission)
  }, [currentTabList, selectedMission])

  const tierCounts = useMemo(() => {
    const counts: Record<VoidTierCode | 'ALL', number> = {
      ALL: tabAndMissionList.length,
      VoidT1: 0,
      VoidT2: 0,
      VoidT3: 0,
      VoidT4: 0,
      VoidT5: 0,
      VoidT6: 0,
    }
    for (const item of tabAndMissionList) {
      if (item.tierCode in counts) {
        counts[item.tierCode] += 1
      }
    }
    return counts
  }, [tabAndMissionList])

  const filteredList = useMemo(() => {
    if (selectedTier === 'ALL') return tabAndMissionList
    return tabAndMissionList.filter((item) => item.tierCode === selectedTier)
  }, [tabAndMissionList, selectedTier])

  const countByTab: Record<FissureCategory, number> = {
    normal: liveNormal.length,
    'steel-path': liveSteelPath.length,
    'void-storm': liveVoidStorms.length,
  }

  const hasActiveFilters = selectedTier !== 'ALL' || selectedMission !== 'ALL'

  const hasCustomDefaultPrefs =
    safeVisibleCategories.length < ALL_FISSURE_CATEGORIES.length ||
    defaultTab !== 'normal' ||
    defaultTier !== 'ALL' ||
    defaultMission !== 'ALL' ||
    highlightedMissions.length > 0

  const visibleFissureCount = safeVisibleCategories.reduce(
    (sum, cat) => sum + countByTab[cat],
    0,
  )

  const categorySegmentItems = useMemo<RubberSegmentItem<FissureCategory>[]>(
    () =>
      allowedTabs.map((tab) => ({
        value: tab.key,
        label: (
          <span className="inline-flex items-center gap-0.5 tabular-nums">
            <span>
              {!placeTabsInHeader && tab.key === 'void-storm'
                ? '风暴'
                : tab.label}
            </span>
            <span className="wf-micro opacity-65">
              <SlidingNumber value={countByTab[tab.key]} />
            </span>
          </span>
        ),
      })),
    [
      allowedTabs,
      placeTabsInHeader,
      countByTab.normal,
      countByTab['steel-path'],
      countByTab['void-storm'],
    ],
  )

  const defaultCategorySegmentItems = useMemo<
    RubberSegmentItem<FissureCategory>[]
  >(
    () =>
      FISSURE_CATEGORY_TABS.map((tab) => ({
        value: tab.key,
        label: tab.label,
        disabled: !safeVisibleCategories.includes(tab.key),
      })),
    [safeVisibleCategories],
  )

  const filterTransitionKey = `${effectiveActiveTab}-${selectedTier}-${selectedMission}`
  const placeFiltersWithTabs = !placeTabsInHeader

  const missionFilterControls = (
    <div className="flex shrink-0 items-center gap-1">
      {hasActiveFilters && placeFiltersWithTabs && (
        <button
          type="button"
          onClick={clearFissureRuntimeFilters}
          onDoubleClick={resetFissureFilters}
          aria-label="重置纪元与任务筛选条件"
          title="清空纪元与任务筛选条件"
          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
        >
          <FilterX className="h-3 w-3" />
        </button>
      )}

      <SearchableSelect
        size="sm"
        compact
        active={selectedMission !== 'ALL'}
        triggerLabel={selectedMission === 'ALL' ? '任务' : undefined}
        popoverAlign="end"
        popoverClassName="min-w-[164px]"
        value={selectedMission}
        options={missionFilterSelectOptions}
        onChange={setFissureMission}
        placeholder="任务"
        ariaLabel="按任务类型筛选裂缝"
        emptyText="无匹配"
        className={
          placeFiltersWithTabs
            ? 'min-w-[54px] max-w-[78px] shrink-0'
            : 'min-w-[68px] max-w-[96px] shrink-0'
        }
      />

      <MissionFilterHighlightPopover
        mode="fissureHighlight"
        title="虚空裂缝"
        missionOptions={missionOptions}
        highlightedMissions={highlightedMissions}
        onToggleHighlightedMission={toggleFissureHighlightedMission}
        onClearHighlightedMissions={() => setFissureHighlightedMissions([])}
        disabled={isEditMode && isGridMode}
      />

      {hasActiveFilters && !placeFiltersWithTabs && (
        <button
          type="button"
          onClick={clearFissureRuntimeFilters}
          onDoubleClick={resetFissureFilters}
          aria-label="重置纪元与任务筛选条件"
          title="清空纪元与任务筛选条件"
          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
        >
          <FilterX className="h-3 w-3" />
        </button>
      )}
    </div>
  )

  return (
    <CardShell
      title="虚空裂缝"
      iconId="module-fissures"
      titleExtra={
        <span
          title={`当前共 ${visibleFissureCount} 个活跃虚空裂缝`}
          aria-label={`当前共 ${visibleFissureCount} 个活跃虚空裂缝`}
          className="wf-micro inline-flex h-[18px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[var(--bg-panel)] px-1.5 text-[var(--text-secondary)] tabular-nums"
        >
          <SlidingNumber value={visibleFissureCount} />
        </span>
      }
      headerRight={
        placeTabsInHeader && allowedTabs.length > 1 ? (
          <RubberSegment<FissureCategory>
            items={categorySegmentItems}
            value={effectiveActiveTab}
            onChange={(nextTab) => setFissureTab(nextTab)}
            asTabs
            size="sm"
            radius={999}
            inset={2}
            stretch={70}
            squash={2}
            disabled={isEditMode}
            draggable={!isEditMode}
            aria-label="虚空裂缝分类切换"
            className="[--rs-h:28px] [--rs-font:12px] [--rs-pad:10px] [--rs-min:40px]"
          />
        ) : undefined
      }
      editConfig={{
        label: '虚空裂缝分类与默认筛选设置',
        popoverTitle: '虚空裂缝设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3.5">
            {/* 允许显示的分类（至少保留 1 项） */}
            <div className="space-y-1.5">
              <span className="wf-body block font-semibold text-[var(--text-primary)]">
                显示分类
              </span>
              <div className="flex flex-wrap gap-1.5">
                {FISSURE_CATEGORY_TABS.map((tab) => {
                  const checked = safeVisibleCategories.includes(tab.key)
                  const isLastRemaining =
                    checked && safeVisibleCategories.length <= 1
                  return (
                    <SelectChip
                      key={tab.key}
                      size="sm"
                      selected={checked}
                      disabled={isLastRemaining}
                      onClick={() => toggleFissureCategoryVisible(tab.key)}
                    >
                      {tab.label}
                    </SelectChip>
                  )
                })}
              </div>
            </div>

            {/* 优先显示 */}
            <div className="space-y-1.5">
              <span className="wf-body block font-semibold text-[var(--text-primary)]">
                优先显示
              </span>
              <RubberSegment<FissureCategory>
                items={defaultCategorySegmentItems}
                value={defaultTab}
                onChange={setFissureDefaultTab}
                size="sm"
                radius={999}
                inset={2}
                stretch={70}
                squash={2}
                fullWidth
                equalSlots
                aria-label="优先显示"
                className="[--rs-h:30px] [--rs-font:12px] [--rs-pad:6px]"
              />
            </div>

            {/* 默认纪元 */}
            <div className="space-y-1.5">
              <span className="wf-body block font-semibold text-[var(--text-primary)]">
                默认纪元
              </span>
              <div className="flex flex-wrap gap-1.5">
                <SelectChip
                  size="sm"
                  selected={defaultTier === 'ALL'}
                  onClick={() => setFissureDefaultTier('ALL')}
                >
                  全部
                </SelectChip>
                {VOID_TIER_LIST.map((tier) => {
                  const active = defaultTier === tier.code
                  return (
                    <SelectChip
                      key={tier.code}
                      size="sm"
                      selected={active}
                      onClick={() =>
                        setFissureDefaultTier(active ? 'ALL' : tier.code)
                      }
                    >
                      {tier.name}
                    </SelectChip>
                  )
                })}
              </div>
            </div>

            {/* 默认任务类型 */}
            <div className="space-y-1.5">
              <label
                htmlFor={defaultMissionSelectId}
                className="wf-body block font-semibold text-[var(--text-primary)]"
              >
                默认任务类型
              </label>
              <SearchableSelect
                id={defaultMissionSelectId}
                size="sm"
                value={defaultMission}
                options={defaultMissionSelectOptions}
                onChange={setFissureDefaultMission}
                placeholder="全部任务类型"
                ariaLabel="默认任务类型"
                emptyText="无匹配任务类型"
              />
            </div>

            {hasCustomDefaultPrefs && (
              <button
                type="button"
                onClick={resetFissureFilters}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-text)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>恢复默认配置</span>
              </button>
            )}

            <QuickAddAlertButton
              preset={{ category: 'fissure' }}
              onBeforeOpen={close}
            />

            <HideModuleButton
              onHide={() => {
                close()
                setCardVisible('fissures', false)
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
      bodyClassName={
        useFillScrollLayout
          ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
          : undefined
      }
    >
      <div
        className={`flex flex-col gap-2.5 ${
          useFillScrollLayout ? 'h-full min-h-0 flex-1' : ''
        }`}
      >
        {/* 顶部控制区固定不随列表滚走（相对定位并抬升 z-20，确保任务筛选浮层始终盖在纪元行与列表上方） */}
        <div className="relative z-20 shrink-0 space-y-2">
          {/* 窄卡或移动端：左侧紧凑模式切换（普通 / 钢铁 / 风暴 + 裂缝数，自适应占满剩余宽度），右侧紧邻任务筛选与关注 */}
          {placeFiltersWithTabs && (
            <div className="relative z-20 flex items-center justify-between gap-1.5">
              {allowedTabs.length > 1 ? (
                <RubberSegment<FissureCategory>
                  items={categorySegmentItems}
                  value={effectiveActiveTab}
                  onChange={(nextTab) => setFissureTab(nextTab)}
                  asTabs
                  fullWidth
                  equalSlots
                  size="sm"
                  radius={999}
                  inset={2}
                  stretch={70}
                  squash={2}
                  disabled={isEditMode}
                  draggable={!isEditMode}
                  aria-label="虚空裂缝分类切换"
                  className="min-w-0 flex-1 ![--rs-h:26px] ![--rs-font:12px] ![--rs-pad:4px] ![--rs-min:0px] [&_.rubber-segment\_\_item]:!px-1"
                />
              ) : (
                <span />
              )}
              {missionFilterControls}
            </div>
          )}

          {/* 完整纪元（w<=4 缩写为 全/古/前/中/后/魂/全；拉回 w>=6 自动复原完整文案与单行排布） */}
          <div
            className={`relative z-10 flex gap-1.5 ${
              isCompactTierLabels
                ? 'flex-col'
                : 'flex-nowrap items-center justify-between'
            }`}
          >
            <div
              className={
                isCompactTierLabels
                  ? 'grid grid-cols-7 gap-1'
                  : 'flex min-w-0 flex-nowrap items-center gap-[3px]'
              }
            >
              <SelectChip
                size="sm"
                selected={selectedTier === 'ALL'}
                showCheckmark={!isCompactTierLabels}
                title={`全部（${tierCounts.ALL}）`}
                onClick={() => setFissureTier('ALL')}
                className={`!h-6 shrink-0 tabular-nums ${
                  isCompactTierLabels
                    ? 'w-full justify-center !px-0 !text-[12px]'
                    : '!px-[5px] !text-[12px]'
                } ${
                  selectedTier !== 'ALL' && tierCounts.ALL === 0
                    ? 'opacity-55'
                    : ''
                }`}
              >
                {isCompactTierLabels ? (
                  <span>全</span>
                ) : (
                  <span className="inline-flex items-center gap-[2px]">
                    <span>全部</span>
                    <span
                      className={`wf-micro rounded-full px-[3px] ${
                        selectedTier === 'ALL'
                          ? 'bg-[color-mix(in_srgb,var(--accent-on-solid)_20%,transparent)] text-[var(--accent-on-solid)]'
                          : 'bg-black/[0.06] text-[var(--text-secondary)] dark:bg-white/[0.08]'
                      }`}
                    >
                      <SlidingNumber value={tierCounts.ALL} />
                    </span>
                  </span>
                )}
              </SelectChip>
              {VOID_TIER_LIST.map((tier) => {
                const active = selectedTier === tier.code
                const count = tierCounts[tier.code]
                return (
                  <SelectChip
                    key={tier.code}
                    size="sm"
                    selected={active}
                    showCheckmark={!isCompactTierLabels}
                    title={`${tier.name}（${count}）`}
                    onClick={() =>
                      setFissureTier(active ? 'ALL' : tier.code)
                    }
                    className={`!h-6 shrink-0 tabular-nums ${
                      isCompactTierLabels
                        ? 'w-full justify-center !px-0 !text-[12px]'
                        : '!px-[5px] !text-[12px]'
                    } ${!active && count === 0 ? 'opacity-55' : ''}`}
                  >
                    {isCompactTierLabels ? (
                      <span>{VOID_TIER_SHORT_LABELS[tier.code]}</span>
                    ) : (
                      <span className="inline-flex items-center gap-[2px]">
                        <span>{tier.name}</span>
                        <span
                          className={`wf-micro rounded-full px-[3px] ${
                            active
                              ? 'bg-[color-mix(in_srgb,var(--accent-on-solid)_20%,transparent)] text-[var(--accent-on-solid)]'
                              : 'bg-black/[0.06] text-[var(--text-secondary)] dark:bg-white/[0.08]'
                          }`}
                        >
                          <SlidingNumber value={count} />
                        </span>
                      </span>
                    )}
                  </SelectChip>
                )
              })}
            </div>

            {!placeFiltersWithTabs && missionFilterControls}
          </div>
        </div>

        {/* 裂缝列表（切换分类/纪元/任务时轻微淡入上浮过渡，收紧行距展示更多条目） */}
        {filteredList.length === 0 ? (
          <div
            key={filterTransitionKey}
            className="wf-list-fade-in wf-body rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 py-8 text-center text-[var(--text-secondary)]"
          >
            <p>
              {hasActiveFilters
                ? '当前筛选条件下暂无活跃虚空裂缝'
                : '当前分类暂无活跃虚空裂缝'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFissureRuntimeFilters}
                className="mt-2 cursor-pointer font-semibold text-[var(--accent-text)] hover:underline"
              >
                清空纪元与任务筛选
              </button>
            )}
          </div>
        ) : (
          <AnimatedList<FissureItem>
            key={filterTransitionKey}
            items={filteredList}
            getItemKey={(item) => item.id}
            frame={false}
            unstyledItems
            displayScrollbar={isGridMode}
            fillHeight={useFillScrollLayout}
            maxHeight={
              isSoloScrollMode
                ? Math.max(240, soloScrollMaxHeightPx - 148)
                : isGridMode
                  ? undefined
                  : 420
            }
            columns={isTwoColList ? 2 : 1}
            animation="pop"
            stagger={0.028}
            fadeSize={34}
            radius={8}
            gap={isSpaciousHeight ? 8 : 6}
            selectOnHover={!isTwoColList}
            clearOnLeave
            enableArrowNavigation={!isTwoColList}
            ariaLabel="活跃虚空裂缝列表"
            renderItem={(item) => {
              const semTone = TIER_SEMANTIC_TONE[item.tierCode] ?? 'neutral'
              const tierIconId = VOID_TIER_ICON_MAP[item.tierCode] ?? 'relic-lith'
              const hasCustomTierIcon = resolveCustomGameIcon(tierIconId) !== null
              const isHighlightedMission = highlightedMissionSet.has(
                item.missionType,
              )

              return (
                <div
                  className={`flex items-center justify-between gap-2 rounded-[var(--radius-item)] border transition-colors ${
                    isHighlightedMission
                      ? 'wf-mission-highlight-panel'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
                  } ${
                    isTwoColList
                      ? 'hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
                      : ''
                  } ${
                    isCompactTierLabels
                      ? 'px-2.5 py-1.5'
                      : isSpaciousHeight
                        ? 'px-3.5 py-2'
                        : 'px-3 py-1.5'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    {hasCustomTierIcon && (
                      <span
                        data-sem-tone={semTone}
                        className="wf-sem-text flex h-5 w-5 shrink-0 items-center justify-center"
                      >
                        <GameIcon id={tierIconId} size={20} />
                      </span>
                    )}

                    <span
                      data-sem-tone={semTone}
                      title={item.tierName}
                      className={`wf-badge wf-sem-badge shrink-0 ${
                        isCompactTierLabels
                          ? 'min-w-[1.625rem] justify-center !px-1.5'
                          : 'min-w-[2.5rem]'
                      }`}
                    >
                      {isCompactTierLabels
                        ? VOID_TIER_SHORT_LABELS[item.tierCode]
                        : item.tierName}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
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
                        <span className="wf-meta-tag rounded-[var(--radius-chip)] bg-[var(--bg-card)] px-1.5 py-0.5">
                          {item.faction}
                        </span>
                      </div>
                      <p className="wf-body truncate text-[var(--text-secondary)]">
                        {item.planetName} · {item.nodeName}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-1.5 text-right">
                    {item.expiryMs - nowMs > 0 &&
                      item.expiryMs - nowMs < 5 * 60 * 1000 && (
                        <span
                          aria-hidden="true"
                          title="即将过期（剩余不足 5 分钟）"
                          className="wf-urgent-dot"
                        />
                      )}
                    <span
                      className={`wf-time-row ${
                        item.expiryMs - nowMs > 0 &&
                        item.expiryMs - nowMs < 5 * 60 * 1000
                          ? 'text-[var(--sem-warm-text)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatCountdown(item.expiryMs, nowMs, {
                        padHours: false,
                      })}
                    </span>
                  </div>
                </div>
              )
            }}
          />
        )}
      </div>
    </CardShell>
  )
}
