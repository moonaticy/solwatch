import { useCallback, useEffect, useState } from 'react'
import { ArrowRightLeft, Fish, PawPrint } from 'lucide-react'
import {
  getWorldCycleEcologyPhase,
  isEcologyWorldId,
  resolveCycleKeyFromStateLabel,
  resolveEcologyTerm,
} from '../../data/worldCycleEcology'
import {
  getStoredZhDict,
  subscribeZhDictLoaded,
  type ZhDictMap,
} from '../../services/api/staticCache'
import type { OpenWorldId } from '../../services/parsers/types'
import { FloatingTooltip } from './ModifierTooltip'

export interface WorldEcologyPopoverProps {
  worldId: OpenWorldId
  worldName: string
  stateLabel: string
  isReady: boolean
  disabled?: boolean
  compact?: boolean
}

/**
 * 开放世界当前周期限定生态微角标 + 原生 Top Layer 磨砂气泡（鱼类 + 保育动物 + 下一周期预览切换）
 * - 仅在 夜灵平野 / 奥布山谷 / 魔胎之境 显示，双衍王境与扎里曼不渲染。
 */
export function WorldEcologyPopover({
  worldId,
  worldName,
  stateLabel,
  isReady,
  disabled = false,
  compact = false,
}: WorldEcologyPopoverProps) {
  const [zhDict, setZhDict] = useState<ZhDictMap | null>(() => getStoredZhDict())
  const [previewNext, setPreviewNext] = useState<boolean>(false)

  useEffect(() => {
    return subscribeZhDictLoaded((dict) => {
      setZhDict(dict)
    })
  }, [])

  const handleOpenChange = useCallback((open: boolean) => {
    if (!open) {
      setPreviewNext(false)
    }
  }, [])

  if (!isReady || !isEcologyWorldId(worldId)) {
    return null
  }

  const currentCycleKey = resolveCycleKeyFromStateLabel(stateLabel)
  const currentPhase = getWorldCycleEcologyPhase(worldId, currentCycleKey)
  if (!currentPhase) return null

  const nextPhase = getWorldCycleEcologyPhase(worldId, currentPhase.nextCycleKey)
  const displayPhase = previewNext && nextPhase ? nextPhase : currentPhase

  const fishCount = currentPhase.fish.length
  const animalBadgeText =
    currentPhase.animals.length > 0
      ? String(currentPhase.animals.length)
      : '全'

  const headerAction = nextPhase ? (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        setPreviewNext((prev) => !prev)
      }}
      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
    >
      <ArrowRightLeft className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
      <span>
        {previewNext
          ? `返回当前 ${currentPhase.cycleLabel}`
          : `预览 ${nextPhase.cycleLabel}`}
      </span>
    </button>
  ) : undefined

  const content = (
    <div className="wf-scroll-area max-h-[270px] space-y-2.5 overflow-y-auto pr-0.5">
      {/* 周期限定鱼类 */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-[10.5px] font-semibold text-[var(--text-primary)]">
            <Fish className="h-3 w-3 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span>周期限定鱼类</span>
          </div>
          <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
            {displayPhase.fish.length} 种
          </span>
        </div>

        <ul className="space-y-1">
          {displayPhase.fish.map((fish) => {
            const fishName = resolveEcologyTerm(fish.name, fish.dictKey, zhDict)
            const baitName = fish.bait
              ? resolveEcologyTerm(fish.bait, fish.baitDictKey, zhDict)
              : null

            return (
              <li
                key={fish.id}
                className="flex flex-wrap items-center justify-between gap-1.5 rounded-[var(--radius-chip)] bg-[var(--bg-panel)]/70 px-2 py-1"
              >
                <span className="text-[11.5px] font-semibold text-[var(--text-primary)]">
                  {fishName}
                </span>
                <div className="flex flex-wrap items-center justify-end gap-1">
                  <span className="inline-flex h-4 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 text-[10px] text-[var(--text-secondary)]">
                    {fish.habitat}
                  </span>
                  {baitName && (
                    <span className="inline-flex h-4 items-center rounded-full border border-[var(--highlight-border)] bg-[var(--highlight-soft)] px-1.5 text-[10px] font-semibold text-[var(--highlight-text)]">
                      {baitName}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {/* 保育动物 */}
      <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-[10.5px] font-semibold text-[var(--text-primary)]">
            <PawPrint className="h-3 w-3 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span>保育动物</span>
          </div>
          {displayPhase.animals.length > 0 && (
            <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
              {displayPhase.animals.length} 种
            </span>
          )}
        </div>

        {displayPhase.animals.length > 0 ? (
          <ul className="space-y-1">
            {displayPhase.animals.map((animal) => {
              const animalName = resolveEcologyTerm(
                animal.name,
                animal.dictKey,
                zhDict,
              )
              return (
                <li
                  key={animal.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-chip)] bg-[var(--bg-panel)]/70 px-2 py-1"
                >
                  <span className="shrink-0 text-[11.5px] font-semibold text-[var(--text-primary)]">
                    {animalName}
                  </span>
                  <span className="truncate text-[10.5px] text-[var(--text-secondary)]">
                    {animal.hint}
                  </span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="rounded-[var(--radius-chip)] bg-[var(--bg-panel)]/70 px-2 py-1.5 text-[11px] leading-snug text-[var(--text-secondary)]">
            {displayPhase.animalNote ?? '全周期可用回声诱饵呼叫'}
          </p>
        )}
      </div>
    </div>
  )

  return (
    <FloatingTooltip
      title={`${worldName} · ${displayPhase.cycleLabel}`}
      badge={previewNext ? '下轮预览' : '当前周期'}
      headerAction={headerAction}
      content={content}
      interactive
      disabled={disabled}
      onOpenChange={handleOpenChange}
      widthClassName="w-[min(21.5rem,calc(100vw-24px))]"
      ariaLabel={`查看${worldName}${currentPhase.cycleLabel}限定鱼类与保育动物`}
      triggerClassName={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] disabled:cursor-default disabled:opacity-50 tabular-nums ${
        compact
          ? 'h-[18px] px-1.5 text-[10px]'
          : 'h-5 px-2 text-[10.5px]'
      }`}
    >
      <span className="inline-flex items-center gap-0.5">
        <Fish className="h-2.5 w-2.5 shrink-0 opacity-85" aria-hidden="true" />
        <span>{fishCount}</span>
      </span>
      <span className="opacity-35" aria-hidden="true">
        ·
      </span>
      <span className="inline-flex items-center gap-0.5">
        <PawPrint className="h-2.5 w-2.5 shrink-0 opacity-85" aria-hidden="true" />
        <span>{animalBadgeText}</span>
      </span>
    </FloatingTooltip>
  )
}
