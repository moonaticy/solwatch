import { useMemo } from 'react'
import { Clock, Monitor, Users } from 'lucide-react'
import { BASE_SYNDICATE_LIST } from '../../services/parsers/syndicatesParser'
import type {
  BaseSyndicateTag,
  SyndicatesData,
} from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import { formatCountdown, getNextBeijing8amMs } from '../../utils/time'
import { PlanetIcon } from '../icons/PlanetIcon'
import { SelectChip } from '../ui/SelectChip'
import { HideModuleButton } from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface SyndicatesCardProps {
  data: SyndicatesData
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

export function SyndicatesCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: SyndicatesCardProps) {
  const { widthTier } = useCardLayout()
  const isQuarterWidth = widthTier === 'micro' || widthTier === 'quarter'

  const watchedSyndicates = useLayoutStore((s) => s.watchedSyndicates)
  const toggleWatchedSyndicate = useLayoutStore((s) => s.toggleWatchedSyndicate)
  const setWatchedSyndicates = useLayoutStore((s) => s.setWatchedSyndicates)
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const watchedSet = useMemo(
    () => new Set<BaseSyndicateTag>(watchedSyndicates),
    [watchedSyndicates],
  )

  const filteredGroups = useMemo(
    () => data.groups.filter((g) => watchedSet.has(g.tag)),
    [data.groups, watchedSet],
  )

  const resetTargetMs = data.expiryMs ?? getNextBeijing8amMs(nowMs)
  const countdownText = formatCountdown(resetTargetMs, nowMs, {
    padHours: true,
  })

  const allSelected = watchedSyndicates.length === BASE_SYNDICATE_LIST.length

  const handleToggleAll = () => {
    if (allSelected) {
      setWatchedSyndicates([BASE_SYNDICATE_LIST[0].tag])
    } else {
      setWatchedSyndicates(BASE_SYNDICATE_LIST.map((s) => s.tag))
    }
  }

  return (
    <CardShell
      title="集团任务"
      headerRight={
        !data.isUnsupportedSource ? (
          <span
            title="每日集团任务重置倒计时（北京时间）"
            className={`wf-header-timer ${isQuarterWidth ? '!text-[12px]' : ''}`}
          >
            {!isQuarterWidth && (
              <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
            )}
            <span>{countdownText}</span>
          </span>
        ) : undefined
      }
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
      editConfig={{
        label: '集团任务卡片设置',
        popoverTitle: '集团任务设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="wf-body font-semibold text-[var(--text-primary)]">
                关注集团
              </span>
              <button
                type="button"
                onClick={handleToggleAll}
                className="wf-meta cursor-pointer font-semibold text-[var(--accent-text)] hover:underline"
              >
                {allSelected ? '仅留 1 个' : '全选六大集团'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BASE_SYNDICATE_LIST.map((syn) => (
                <SelectChip
                  key={syn.tag}
                  selected={watchedSet.has(syn.tag)}
                  onClick={() => toggleWatchedSyndicate(syn.tag)}
                  size="sm"
                >
                  {syn.name}
                </SelectChip>
              ))}
            </div>
            <div className="border-t border-[var(--border-hairline)] pt-2">
              <HideModuleButton
                onHide={() => {
                  close()
                  setCardVisible('syndicates', false)
                }}
              />
            </div>
          </div>
        ),
      }}
    >
      {data.isUnsupportedSource ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-5 text-center">
          <Monitor
            className="h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="wf-body text-[var(--text-secondary)]">
            当前纯网页环境暂不支持该实时源，使用桌面端可获取完整数据
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* 顶部紧凑 6 集团筛选胶囊 */}
          <div className="flex flex-wrap items-center gap-1">
            {BASE_SYNDICATE_LIST.map((syn) => (
              <SelectChip
                key={syn.tag}
                selected={watchedSet.has(syn.tag)}
                onClick={() => toggleWatchedSyndicate(syn.tag)}
                size="sm"
                title={syn.name}
              >
                {isQuarterWidth ? syn.shortName : syn.name}
              </SelectChip>
            ))}
          </div>

          {filteredGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-4 text-center">
              <Users
                className="h-4 w-4 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <p className="wf-meta text-[var(--text-secondary)]">
                请先在上方勾选至少 1 个关注集团
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredGroups.map((group) => (
                <div
                  key={group.tag}
                  className="rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="wf-body font-semibold text-[var(--text-primary)]">
                      {group.name}
                    </span>
                    <span className="wf-meta-tag tabular-nums">
                      {group.missions.length} 个节点
                    </span>
                  </div>

                  {group.missions.length === 0 ? (
                    <p className="wf-meta text-[var(--text-muted)]">
                      暂无活跃节点
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {group.missions.map((m, idx) => (
                        <div
                          key={`${group.tag}-${m.nodeCode}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-item)] px-2 py-1"
                        >
                          <span className="wf-meta inline-flex min-w-0 items-center gap-1 truncate text-[var(--text-primary)] font-semibold">
                            <PlanetIcon name={m.planetName} />
                            <span className="truncate">
                              {m.planetName} · {m.nodeName}
                            </span>
                          </span>
                          <span className="wf-meta-tag shrink-0">
                            {m.missionType}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </CardShell>
  )
}
