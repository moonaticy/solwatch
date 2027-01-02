import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { computeFloatingRect } from '../../utils/floatingPosition'
import {
  TOOLTIP_COLD_DELAY_MS,
  TOOLTIP_EXIT_DURATION_MS,
  getTooltipHoverDelay,
  markTooltipClosed,
  markTooltipOpen,
} from '../../utils/tooltipWarmup'

export interface FloatingTooltipProps {
  /** 气泡标题 */
  title: string
  /** 可选副标题行（如钢铁之路加成 / 奖励总声望提示） */
  subtitle?: ReactNode
  /** 可选分类角标（如「偏差」「风险变量」「个人修饰」） */
  badge?: string
  /** 可选头部右侧交互插槽（如周期切换按钮） */
  headerAction?: ReactNode
  /** 气泡正文内容 */
  content: ReactNode
  /** 自定义气泡宽度类名（默认 18rem） */
  widthClassName?: string
  /** 气泡内是否包含可交互元素（按钮/滚动区），为 true 时允许移入交互；默认 false 保持 pointer-events-none 防闪烁 */
  interactive?: boolean
  /** 气泡打开/关闭回调（可用于重置内部视图状态） */
  onOpenChange?: (open: boolean) => void
  /** 是否禁用交互与浮层（例如全局编辑布局态） */
  disabled?: boolean
  /** 悬停触发延迟（毫秒，默认 0；设 100ms 可防鼠标划过误触闪窗） */
  openDelayMs?: number
  /** 外部容器滚动时是否立即关闭浮层（浮层自身内部滚动不受影响） */
  closeOnScroll?: boolean
  /** 触发元素（支持悬停 / 键盘聚焦 / 点击按需查阅） */
  triggerClassName?: string
  /** 浮层开启期间附加在触发器上的激活态样式类名 */
  activeTriggerClassName?: string
  /** 是否点击触发器切换固定展开（默认为 true，适合词条胶囊；若触发器自身承担点击动作则设为 false） */
  toggleOnClick?: boolean
  /** 若触发器本身有点击行为（如个人修饰豁免切换、1×1 打卡按钮），在此传入回调 */
  onTriggerClick?: () => void
  ariaLabel?: string
  ariaPressed?: boolean
  /** 触发器内部内容 */
  children: ReactNode
}

interface TooltipCoords {
  top: number
  left: number
  arrowLeft: number
  placement: 'top' | 'bottom'
  ready: boolean
}

const VIEWPORT_PADDING = 12
const GAP_PX = 8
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

/**
 * 视口边界防裁切的纯色锐利悬浮气泡（遵循 Modern Web Guidance & WCAG 1.4.13）：
 * - 渲染至 document.body（在支持原生 Popover API 的浏览器中自动提升至 Top Layer），
 *   彻底脱离卡片 overflow-hidden 与动态边缘渐隐遮罩（mask-image），绝不裁切或干扰滚动；
 * - 非交互提示态外层严格保持 pointer-events-none 物理杜绝悬停乒乓闪烁；
 * - 纯色不透明 bg-[var(--bg-card)] + border-[var(--border-subtle)] + shadow-[var(--shadow-elevated)] 消除透底叠字；
 * - 全坐标 Math.round() 整像素对齐、静止态零残留 transform / will-change，保障 Windows 高分屏文字刀锋级锐利。
 */
export function FloatingTooltip({
  title,
  subtitle,
  badge,
  headerAction,
  content,
  widthClassName = 'w-[min(18rem,calc(100vw-24px))]',
  interactive = false,
  onOpenChange,
  disabled = false,
  openDelayMs = TOOLTIP_COLD_DELAY_MS,
  closeOnScroll = false,
  triggerClassName = '',
  activeTriggerClassName = '',
  toggleOnClick = true,
  onTriggerClick,
  ariaLabel,
  ariaPressed,
  children,
}: FloatingTooltipProps) {
  const tooltipId = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const bubbleRef = useRef<HTMLDivElement | null>(null)
  const openTimerRef = useRef<number | null>(null)
  const closeTimerRef = useRef<number | null>(null)
  const exitTimerRef = useRef<number | null>(null)

  const [isOpen, setIsOpen] = useState<boolean>(false)
  const [isMounted, setIsMounted] = useState<boolean>(false)
  const [isPinned, setIsPinned] = useState<boolean>(false)
  const [coords, setCoords] = useState<TooltipCoords>({
    top: 0,
    left: 0,
    arrowLeft: 24,
    placement: 'top',
    ready: false,
  })

  const clearOpenTimer = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
  }, [])

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current)
      exitTimerRef.current = null
    }
  }, [])

  const openBubble = useCallback(() => {
    clearExitTimer()
    setIsMounted(true)
    setIsOpen(true)
    markTooltipOpen(tooltipId)
  }, [clearExitTimer, tooltipId])

  const beginClose = useCallback(
    (immediate = false) => {
      clearOpenTimer()
      clearCloseTimer()
      setIsOpen(false)
      setIsPinned(false)
      markTooltipClosed(tooltipId)
      clearExitTimer()
      if (immediate || prefersReducedMotion()) {
        setIsMounted(false)
        return
      }
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null
        setIsMounted(false)
      }, TOOLTIP_EXIT_DURATION_MS)
    },
    [clearOpenTimer, clearCloseTimer, clearExitTimer, tooltipId],
  )

  const closeImmediately = useCallback(() => {
    beginClose(true)
  }, [beginClose])

  const scheduleClose = useCallback(() => {
    clearOpenTimer()
    clearCloseTimer()
    if (!interactive) {
      beginClose(false)
      return
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null
      beginClose(false)
    }, 120)
  }, [clearOpenTimer, clearCloseTimer, interactive, beginClose])

  useEffect(
    () => () => {
      clearOpenTimer()
      clearCloseTimer()
      clearExitTimer()
      markTooltipClosed(tooltipId)
    },
    [clearOpenTimer, clearCloseTimer, clearExitTimer, tooltipId],
  )

  useEffect(() => {
    onOpenChange?.(isOpen)
  }, [isOpen, onOpenChange])

  useEffect(() => {
    if (disabled && isOpen) {
      closeImmediately()
    }
  }, [disabled, isOpen, closeImmediately])

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current
    const bubbleEl = bubbleRef.current
    if (!triggerEl || !bubbleEl) return

    const triggerRect = triggerEl.getBoundingClientRect()
    // 若触发器已完全滚出视口可视区，自动关闭避免浮空残留
    if (
      triggerRect.bottom < 0 ||
      triggerRect.top > window.innerHeight ||
      triggerRect.right < 0 ||
      triggerRect.left > window.innerWidth
    ) {
      closeImmediately()
      return
    }

    const bubbleRect = bubbleEl.getBoundingClientRect()
    const {
      top: clampedTop,
      left: clampedLeft,
      arrowLeft,
      placement,
    } = computeFloatingRect({
      anchorRect: triggerRect,
      floatingWidth: bubbleRect.width || 240,
      floatingHeight: bubbleRect.height || 72,
      preferredPlacement: 'top',
      flipStrategy: 'prefer-larger',
      align: 'center',
      gap: GAP_PX,
      viewportPadding: VIEWPORT_PADDING,
      arrowInset: 14,
    })

    setCoords((prev) => {
      if (
        prev.ready &&
        prev.top === clampedTop &&
        prev.left === clampedLeft &&
        prev.arrowLeft === arrowLeft &&
        prev.placement === placement
      ) {
        return prev
      }
      return {
        top: clampedTop,
        left: clampedLeft,
        arrowLeft,
        placement,
        ready: true,
      }
    })
  }, [closeImmediately])

  // 提升至原生 Top Layer（支持 Popover API 的浏览器）并同步精准整像素定位
  useLayoutEffect(() => {
    if (!isMounted) return
    const bubbleEl = bubbleRef.current
    if (!bubbleEl) return

    const useNativeTopLayer = supportsNativePopover()
    if (useNativeTopLayer) {
      try {
        if (!bubbleEl.matches(':popover-open')) {
          bubbleEl.showPopover()
        }
      } catch {
        // 降级为 Portal fixed z-[70] 展示
      }
    }

    updatePosition()

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updatePosition()
      })
      resizeObserver.observe(bubbleEl)
    }

    return () => {
      resizeObserver?.disconnect()
      if (useNativeTopLayer) {
        try {
          if (bubbleEl.matches(':popover-open')) {
            bubbleEl.hidePopover()
          }
        } catch {
          // 静默忽略已卸载节点
        }
      }
    }
  }, [isMounted, updatePosition, title, subtitle, badge, headerAction, content])

  // 监听 Esc 关闭、外部点击关闭以及滚动/缩放时实时重算或关闭
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeImmediately()
      }
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (
        triggerRef.current?.contains(target) ||
        (interactive && bubbleRef.current?.contains(target))
      ) {
        return
      }
      closeImmediately()
    }

    const handleViewportChange = (event: Event) => {
      if (closeOnScroll && event.type === 'scroll') {
        const target = event.target
        if (
          interactive &&
          target instanceof Node &&
          bubbleRef.current?.contains(target)
        ) {
          return
        }
        closeImmediately()
        return
      }
      updatePosition()
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, true)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('scroll', handleViewportChange, true)
    }
  }, [isOpen, interactive, closeOnScroll, closeImmediately, updatePosition])

  const openFromHover = () => {
    if (disabled) return
    clearCloseTimer()
    clearExitTimer()
    if (isOpen) return
    const delay = getTooltipHoverDelay(openDelayMs)
    if (delay > 0) {
      clearOpenTimer()
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null
        openBubble()
      }, delay)
    } else {
      openBubble()
    }
  }

  const openFromFocus = () => {
    if (disabled) return
    clearOpenTimer()
    clearCloseTimer()
    openBubble()
  }

  const handleMouseLeave = () => {
    clearOpenTimer()
    if (isPinned) return
    scheduleClose()
  }

  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    if (isPinned) return
    const nextFocused = event.relatedTarget
    if (
      nextFocused instanceof Node &&
      (triggerRef.current?.contains(nextFocused) ||
        (interactive && bubbleRef.current?.contains(nextFocused)))
    ) {
      return
    }
    scheduleClose()
  }

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (onTriggerClick) {
      onTriggerClick()
      return
    }
    if (!toggleOnClick) return
    event.stopPropagation()
    clearOpenTimer()
    clearCloseTimer()
    if (isPinned && isOpen) {
      beginClose(false)
    } else {
      setIsPinned(true)
      openBubble()
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        data-no-drag={disabled ? undefined : 'true'}
        aria-label={ariaLabel}
        aria-pressed={ariaPressed}
        aria-expanded={toggleOnClick && !onTriggerClick ? isOpen : undefined}
        aria-describedby={isOpen ? tooltipId : undefined}
        onMouseEnter={openFromHover}
        onMouseLeave={handleMouseLeave}
        onFocus={openFromFocus}
        onBlur={handleBlur}
        onClick={handleClick}
        className={`${triggerClassName}${isOpen && activeTriggerClassName ? ` ${activeTriggerClassName}` : ''}`}
      >
        {children}
      </button>

      {isMounted &&
        !disabled &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={bubbleRef}
            id={tooltipId}
            role={interactive ? 'dialog' : 'tooltip'}
            aria-label={interactive ? title : undefined}
            {...(supportsNativePopover() ? { popover: 'manual' as const } : {})}
            data-placement={coords.placement}
            data-state={isOpen ? 'open' : 'closing'}
            onMouseEnter={interactive ? clearCloseTimer : undefined}
            onMouseLeave={interactive ? handleMouseLeave : undefined}
            onBlur={interactive ? handleBlur : undefined}
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              opacity: coords.ready ? 1 : 0,
            }}
            className={`wf-floating-tooltip fixed z-[70] m-0 ${widthClassName} overflow-visible border-0 bg-transparent p-0 text-left ${
              interactive ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            <div className="relative rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-[var(--text-primary)] shadow-[var(--shadow-elevated)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[13px] font-bold leading-snug text-[var(--text-primary)]">
                    {title}
                  </span>
                  {badge && (
                    <span className="wf-badge h-[18px] bg-[var(--accent-soft)] px-1.5 text-[11px] font-semibold text-[var(--accent-text)]">
                      {badge}
                    </span>
                  )}
                </div>
                {headerAction && (
                  <div className="shrink-0">{headerAction}</div>
                )}
              </div>
              {subtitle && (
                <div className="mt-1 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                  {subtitle}
                </div>
              )}
              <div className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                {content}
              </div>

              {/* 指向触发器中心的整像素纯色小箭头 */}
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
    </>
  )
}
