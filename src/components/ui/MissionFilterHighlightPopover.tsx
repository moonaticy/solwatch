import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { Filter, RotateCcw, Star, X } from 'lucide-react'
import { computeFloatingRect } from '../../utils/floatingPosition'
import { SelectChip } from './SelectChip'

export type MissionPopoverTriggerMode = 'bountyHeader' | 'fissureHighlight'

export interface MissionFilterHighlightPopoverProps {
  mode: MissionPopoverTriggerMode
  title: string
  missionOptions: readonly string[]
  /** 仅显示任务（bountyHeader 模式支持，临时态） */
  selectedMissions?: readonly string[]
  onToggleSelectedMission?: (mission: string) => void
  onClearSelectedMissions?: () => void
  /** 高亮任务（全模式支持，持久化） */
  highlightedMissions: readonly string[]
  onToggleHighlightedMission: (mission: string) => void
  onClearHighlightedMissions: () => void
  disabled?: boolean
}

function supportsNativePopover(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    'popover' in HTMLElement.prototype
  )
}

function eventTouchesElement(
  event: Event,
  element: HTMLElement | null,
): boolean {
  if (!element) return false
  if (typeof event.composedPath === 'function') {
    if (event.composedPath().includes(element)) return true
  }
  const target = event.target
  return target instanceof Node ? element.contains(target) : false
}

/**
 * 紧凑任务筛选与高亮 Top Layer 浮层：
 * - `bountyHeader`：三大赏金大模块顶栏 `任务` 胶囊（含「仅显示任务（临时）」+「高亮任务（持久）」）
 * - `fissureHighlight`：虚空裂缝纪元行右侧紧凑星标按钮（含「高亮任务（持久）」）
 */
export function MissionFilterHighlightPopover({
  mode,
  title,
  missionOptions,
  selectedMissions = [],
  onToggleSelectedMission,
  onClearSelectedMissions,
  highlightedMissions,
  onToggleHighlightedMission,
  onClearHighlightedMissions,
  disabled = false,
}: MissionFilterHighlightPopoverProps) {
  const headingId = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  const showFilterSection =
    mode === 'bountyHeader' && Boolean(onToggleSelectedMission)
  const filterCount = showFilterSection ? selectedMissions.length : 0
  const highlightCount = highlightedMissions.length
  const totalActiveCount = filterCount + highlightCount

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current
    const panelEl = panelRef.current
    if (!triggerEl || !panelEl) return
    const tRect = triggerEl.getBoundingClientRect()
    const pRect = panelEl.getBoundingClientRect()
    const next = computeFloatingRect({
      anchorRect: tRect,
      floatingWidth: Math.max(240, Math.round(pRect.width)),
      floatingHeight: Math.max(120, Math.round(pRect.height)),
      preferredPlacement: 'bottom',
      align: 'end',
      gap: 6,
      viewportPadding: 12,
    })
    setPos({
      left: Math.round(next.left),
      top: Math.round(next.top),
    })
  }, [])

  useEffect(() => {
    if (disabled && open) {
      setOpen(false)
    }
  }, [disabled, open])

  useLayoutEffect(() => {
    if (!open) return
    const panel = panelRef.current
    if (!panel) return

    const useNative = supportsNativePopover()
    if (useNative) {
      try {
        if (!panel.matches(':popover-open')) {
          panel.showPopover()
        }
      } catch {
        // 降级为 Portal fixed z-[65]
      }
    }

    updatePosition()

    return () => {
      if (useNative) {
        try {
          if (panel.matches(':popover-open')) {
            panel.hidePopover()
          }
        } catch {
          // 忽略已卸载节点
        }
      }
    }
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return
    const panel = panelRef.current
    if (!panel || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      updatePosition()
    })
    observer.observe(panel)
    return () => observer.disconnect()
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (
        eventTouchesElement(event, triggerRef.current) ||
        eventTouchesElement(event, panelRef.current)
      ) {
        return
      }
      setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
    const handleScrollOrResize = () => {
      updatePosition()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleScrollOrResize, true)
    window.addEventListener('resize', handleScrollOrResize)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleScrollOrResize, true)
      window.removeEventListener('resize', handleScrollOrResize)
    }
  }, [open, updatePosition])

  const summaryTitle = useMemo(() => {
    if (mode === 'fissureHighlight') {
      return highlightCount > 0
        ? `高亮任务：${highlightedMissions.join('、')}`
        : '设置高亮任务类型（不隐藏其他裂缝）'
    }
    if (totalActiveCount === 0) {
      return `按任务类型筛选或高亮${title}`
    }
    const parts: string[] = []
    if (filterCount > 0) parts.push(`仅显示 ${filterCount} 项`)
    if (highlightCount > 0) parts.push(`高亮 ${highlightCount} 项`)
    return `${title}任务：${parts.join(' · ')}`
  }, [
    filterCount,
    highlightCount,
    highlightedMissions,
    mode,
    title,
    totalActiveCount,
  ])

  const handleResetAll = () => {
    onClearSelectedMissions?.()
    onClearHighlightedMissions()
  }

  return (
    <>
      {mode === 'bountyHeader' ? (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          data-no-drag={disabled ? undefined : 'true'}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            setOpen((prev) => !prev)
          }}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={summaryTitle}
          title={summaryTitle}
          className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[12px] leading-none transition-colors disabled:cursor-default disabled:opacity-50 ${
            totalActiveCount > 0 || open
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-soft-hover)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]'
          }`}
        >
          <Filter className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>任务</span>
          {totalActiveCount > 0 && (
            <span className="wf-micro inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-solid)] px-1 text-[var(--accent-on-solid)]">
              {totalActiveCount}
            </span>
          )}
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          data-no-drag={disabled ? undefined : 'true'}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            setOpen((prev) => !prev)
          }}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={summaryTitle}
          title={summaryTitle}
          className={`inline-flex h-6 shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded-full border transition-colors disabled:cursor-default disabled:opacity-50 ${
            highlightCount > 0 ? 'px-1.5' : 'w-6'
          } ${
            highlightCount > 0 || open
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-soft-hover)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]'
          }`}
        >
          <Star
            className={`h-3 w-3 shrink-0 ${
              highlightCount > 0 ? 'fill-current' : ''
            }`}
            aria-hidden="true"
          />
          {highlightCount > 0 && (
            <span className="wf-micro leading-none">{highlightCount}</span>
          )}
        </button>
      )}

      {open &&
        !disabled &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-labelledby={headingId}
            data-no-drag="true"
            {...(supportsNativePopover() ? { popover: 'manual' as const } : {})}
            style={
              pos
                ? { left: `${pos.left}px`, top: `${pos.top}px` }
                : { left: '-9999px', top: '-9999px' }
            }
            className="wf-list-fade-in fixed inset-auto z-[65] m-0 box-border w-[308px] max-w-[calc(100vw-24px)] rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0 text-left text-[var(--text-primary)] shadow-[var(--shadow-elevated)]"
          >
            {/* 顶栏 */}
            <div className="flex min-h-[38px] items-center justify-between gap-2 border-b border-[var(--border-hairline)] py-2 pl-3.5 pr-2">
              <h3
                id={headingId}
                className="wf-body truncate font-bold text-[var(--text-primary)]"
              >
                {mode === 'fissureHighlight'
                  ? '虚空裂缝 · 高亮任务'
                  : `${title} · 总栏任务控制`}
              </h3>
              <div className="flex shrink-0 items-center gap-1">
                {totalActiveCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="wf-meta inline-flex h-6 cursor-pointer items-center gap-1 rounded-full px-2 font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-soft)]"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>{mode === 'fissureHighlight' ? '清空' : '重置'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    triggerRef.current?.focus()
                  }}
                  aria-label="关闭任务浮层"
                  className="inline-flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-[var(--radius-item)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 主体 */}
            <div className="max-h-[min(70vh,420px)] space-y-3 overflow-y-auto p-3 wf-scroll-area">
              {missionOptions.length === 0 ? (
                <p className="wf-meta py-3 text-center text-[var(--text-secondary)]">
                  暂无可用任务类型
                </p>
              ) : (
                <>
                  {showFilterSection && (
                    <div className="space-y-1.5 border-b border-[var(--border-hairline)] pb-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="wf-meta font-semibold text-[var(--text-primary)]">
                            仅显示任务
                          </span>
                          <span className="wf-micro rounded-full bg-[var(--bg-panel)] px-1.5 py-0.5 font-normal text-[var(--text-secondary)]">
                            临时
                          </span>
                        </div>
                        {filterCount > 0 && onClearSelectedMissions && (
                          <button
                            type="button"
                            onClick={onClearSelectedMissions}
                            className="wf-micro cursor-pointer text-[var(--accent-text)] hover:underline"
                          >
                            已选 {filterCount} · 清空
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {missionOptions.map((mission) => {
                          const selected = selectedMissions.includes(mission)
                          return (
                            <SelectChip
                              key={`filter-${mission}`}
                              size="sm"
                              selected={selected}
                              onClick={() => onToggleSelectedMission?.(mission)}
                              className="!h-6 !px-2.5 !text-[11.5px]"
                            >
                              {mission}
                            </SelectChip>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="wf-meta font-semibold text-[var(--text-primary)]">
                          高亮任务
                        </span>
                        <span className="wf-micro rounded-full bg-[var(--bg-panel)] px-1.5 py-0.5 font-normal text-[var(--text-secondary)]">
                          持久
                        </span>
                      </div>
                      {highlightCount > 0 && (
                        <button
                          type="button"
                          onClick={onClearHighlightedMissions}
                          className="wf-micro cursor-pointer text-[var(--accent-text)] hover:underline"
                        >
                          已亮 {highlightCount} · 清空
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {missionOptions.map((mission) => {
                        const active = highlightedMissions.includes(mission)
                        return (
                          <SelectChip
                            key={`hl-${mission}`}
                            size="sm"
                            selected={active}
                            onClick={() => onToggleHighlightedMission(mission)}
                            className="!h-6 !px-2.5 !text-[11.5px]"
                          >
                            <span className="inline-flex items-center gap-1">
                              {active && (
                                <Star
                                  className="h-2.5 w-2.5 shrink-0 fill-current"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{mission}</span>
                            </span>
                          </SelectChip>
                        )
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
