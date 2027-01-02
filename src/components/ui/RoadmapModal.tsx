import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Compass } from 'lucide-react'
import { computeFloatingRect } from '../../utils/floatingPosition'
import {
  TOOLTIP_COLD_DELAY_MS,
  TOOLTIP_EXIT_DURATION_MS,
  getTooltipHoverDelay,
  markTooltipClosed,
  markTooltipOpen,
} from '../../utils/tooltipWarmup'
import { ModalShell } from './ModalShell'

function formatBetaBadgeVersion(rawVersion: string): string {
  const match = rawVersion.trim().match(/^(\d+)\.(\d+)/)
  if (match) {
    return `v${match[1]}.${match[2]} Beta`
  }
  return 'v0.2 Beta'
}

export const APP_BETA_VERSION = formatBetaBadgeVersion(
  typeof __SOLWATCH_APP_VERSION__ === 'string'
    ? __SOLWATCH_APP_VERSION__
    : '0.2.0',
)

const ROADMAP_ITEMS = [
  '制作直观的图标以替代现在各模块下的占位符',
  '每个模块能显示更多具体信息，如蓝图需要的材料等',
  '紫卡信息查询和实时洗卡鉴定等',
] as const

const ARROW_HALF_SIZE = 4

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function supportsNativePopover(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    'popover' in HTMLElement.prototype
  )
}

interface HintCoords {
  top: number
  left: number
  arrowLeft: number
  placement: 'top' | 'bottom'
  ready: boolean
}

export interface BetaVersionBadgeProps {
  disabled?: boolean
}

/**
 * 顶栏站点标题后的 Beta 版本徽章：
 * - 悬停 / 键盘聚焦时在 Top Layer 展示单行小字提示「点击查看下一步更新计划」；
 * - 点击打开基于 ModalShell 的原生 <dialog> 下一步更新计划弹窗。
 */
export function BetaVersionBadge({ disabled = false }: BetaVersionBadgeProps) {
  const tooltipId = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const bubbleRef = useRef<HTMLDivElement | null>(null)
  const openTimerRef = useRef<number | null>(null)
  const exitTimerRef = useRef<number | null>(null)

  const [isTooltipOpen, setIsTooltipOpen] = useState<boolean>(false)
  const [isTooltipMounted, setIsTooltipMounted] = useState<boolean>(false)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [coords, setCoords] = useState<HintCoords>({
    top: 0,
    left: 0,
    arrowLeft: 24,
    placement: 'bottom',
    ready: false,
  })

  const clearOpenTimer = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
  }, [])

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current)
      exitTimerRef.current = null
    }
  }, [])

  const openTooltip = useCallback(() => {
    clearExitTimer()
    setIsTooltipMounted(true)
    setIsTooltipOpen(true)
    markTooltipOpen(tooltipId)
  }, [clearExitTimer, tooltipId])

  const closeTooltip = useCallback(
    (immediate = false) => {
      clearOpenTimer()
      setIsTooltipOpen(false)
      markTooltipClosed(tooltipId)
      clearExitTimer()
      if (immediate || prefersReducedMotion()) {
        setIsTooltipMounted(false)
        return
      }
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null
        setIsTooltipMounted(false)
      }, TOOLTIP_EXIT_DURATION_MS)
    },
    [clearOpenTimer, clearExitTimer, tooltipId],
  )

  useEffect(
    () => () => {
      clearOpenTimer()
      clearExitTimer()
      markTooltipClosed(tooltipId)
    },
    [clearOpenTimer, clearExitTimer, tooltipId],
  )

  useEffect(() => {
    if ((disabled || isModalOpen) && (isTooltipOpen || isTooltipMounted)) {
      closeTooltip(true)
    }
  }, [disabled, isModalOpen, isTooltipOpen, isTooltipMounted, closeTooltip])

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current
    const bubbleEl = bubbleRef.current
    if (!triggerEl || !bubbleEl) return

    const triggerRect = triggerEl.getBoundingClientRect()
    const bubbleRect = bubbleEl.getBoundingClientRect()
    const { top, left, arrowLeft, placement } = computeFloatingRect({
      anchorRect: triggerRect,
      floatingWidth: bubbleRect.width || 168,
      floatingHeight: bubbleRect.height || 30,
      preferredPlacement: 'bottom',
      flipStrategy: 'fit-preferred',
      align: 'center',
      gap: 8,
      viewportPadding: 12,
      arrowInset: 12,
    })

    setCoords((prev) => {
      if (
        prev.ready &&
        prev.top === top &&
        prev.left === left &&
        prev.arrowLeft === arrowLeft &&
        prev.placement === placement
      ) {
        return prev
      }
      return { top, left, arrowLeft, placement, ready: true }
    })
  }, [])

  useLayoutEffect(() => {
    if (!isTooltipMounted) return
    const bubbleEl = bubbleRef.current
    if (!bubbleEl) return

    const useNativeTopLayer = supportsNativePopover()
    if (useNativeTopLayer) {
      try {
        if (!bubbleEl.matches(':popover-open')) {
          bubbleEl.showPopover()
        }
      } catch {
        // 降级为 Portal fixed 展示
      }
    }

    updatePosition()

    return () => {
      if (useNativeTopLayer) {
        try {
          if (bubbleEl.matches(':popover-open')) {
            bubbleEl.hidePopover()
          }
        } catch {
          // 忽略已卸载节点
        }
      }
    }
  }, [isTooltipMounted, updatePosition])

  useEffect(() => {
    if (!isTooltipOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeTooltip(true)
      }
    }

    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isTooltipOpen, updatePosition, closeTooltip])

  const handleMouseEnter = () => {
    if (disabled || isModalOpen) return
    clearExitTimer()
    if (isTooltipOpen) return
    const delay = getTooltipHoverDelay(TOOLTIP_COLD_DELAY_MS)
    if (delay > 0) {
      clearOpenTimer()
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null
        openTooltip()
      }, delay)
    } else {
      openTooltip()
    }
  }

  const handleFocus = () => {
    if (disabled || isModalOpen) return
    clearOpenTimer()
    openTooltip()
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={`${APP_BETA_VERSION}，点击查看下一步更新计划`}
        aria-haspopup="dialog"
        aria-expanded={isModalOpen}
        aria-describedby={isTooltipOpen ? tooltipId : undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => closeTooltip(false)}
        onFocus={handleFocus}
        onBlur={() => closeTooltip(false)}
        onClick={() => {
          closeTooltip(true)
          setIsModalOpen(true)
        }}
        className="wf-micro inline-flex h-[20px] shrink-0 cursor-pointer items-center rounded-full border-0 bg-[var(--accent-soft)] px-2 text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-soft-hover)]"
      >
        {APP_BETA_VERSION}
      </button>

      {isTooltipMounted &&
        !disabled &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={bubbleRef}
            id={tooltipId}
            role="tooltip"
            {...(supportsNativePopover() ? { popover: 'manual' as const } : {})}
            data-placement={coords.placement}
            data-state={isTooltipOpen ? 'open' : 'closing'}
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              opacity: coords.ready ? 1 : 0,
            }}
            className="wf-floating-tooltip pointer-events-none fixed z-[70] m-0 overflow-visible border-0 bg-transparent p-0"
          >
            <div className="relative rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-[12px] font-normal leading-none whitespace-nowrap text-[var(--text-secondary)] shadow-[var(--shadow-elevated)]">
              点击查看下一步更新计划
              <span
                aria-hidden="true"
                style={{ left: `${Math.round(coords.arrowLeft - ARROW_HALF_SIZE)}px` }}
                className={`pointer-events-none absolute h-2 w-2 rotate-45 border-[var(--border-subtle)] bg-[var(--bg-card)] ${
                  coords.placement === 'top'
                    ? '-bottom-[4.5px] border-r border-b'
                    : '-top-[4.5px] border-t border-l'
                }`}
              />
            </div>
          </div>,
          document.body,
        )}

      <ModalShell
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="下一步更新计划"
        icon={<Compass className="h-4 w-4" strokeWidth={1.75} />}
        closeLabel="关闭下一步更新计划"
        dialogClassName="!w-[min(460px,calc(100vw-2rem))] !max-w-[min(460px,calc(100vw-2rem))]"
        headerBadge={
          <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">
            {APP_BETA_VERSION}
          </span>
        }
        subtitle={
          <p className="wf-meta mt-0.5 text-[var(--text-secondary)]">
            Solwatch - 观星台
          </p>
        }
      >
        <ol className="space-y-2.5 p-4 sm:p-5">
          {ROADMAP_ITEMS.map((item, idx) => (
            <li
              key={item}
              className="flex items-start gap-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-3"
            >
              <span
                aria-hidden="true"
                className="wf-micro mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]"
              >
                {idx + 1}
              </span>
              <span className="wf-body text-[var(--text-primary)]">{item}</span>
            </li>
          ))}
        </ol>
      </ModalShell>
    </>
  )
}
