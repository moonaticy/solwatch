/**
 * Copyright (c) 2026 PROJECT Y/O. Effect Atlas License 1.0 (effectatlas.com/license)
 * Pure React + rAF adaptation for Moonrona CardShell top-right corner settings menu.
 */

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { AnimatedSlidersIcon } from '../icons/AnimatedToolIcons'
import './CornerExpandMenu.css'

export interface CornerExpandMenuProps {
  title: string
  ariaLabel: string
  /** 受控外部强制关闭信号（如进入全局编辑态、隐藏编辑按钮或打开右侧设置抽屉时） */
  forceClose?: boolean
  /** 是否允许鼠标悬停展开（默认 false，防止高密度看板鼠标路过误触） */
  openOnHover?: boolean
  /** 展开或动画进行中状态变化回调，供 CardShell 提升层级与临时放开 overflow */
  onActiveChange?: (active: boolean) => void
  /** 渲染卡内设置表单内容 */
  renderContent: (helpers: { close: () => void }) => ReactNode
  className?: string
}

type MenuPhase = 'closed' | 'opening' | 'open' | 'closing'

const TRIGGER_SIZE = 28
const RADIUS_CLOSED = 8
const RADIUS_OPEN = 16
const MAX_PANEL_WIDTH = 308
const MIN_PANEL_WIDTH = 224
const MAX_PANEL_HEIGHT = 420
const MAX_PANEL_VH_RATIO = 0.7

const PANEL_OPEN_MS = 280
const CLOSE_SPEED_MULTIPLIER = 1.6
const PANEL_CLOSE_MS = Math.round(PANEL_OPEN_MS / CLOSE_SPEED_MULTIPLIER)
const CONTENT_DELAY_MS = 25
const CONTENT_DURATION_MS = 200
const CONTENT_SLIDE_PX = 10
const LINE_FADE_END = 0.25
const CLOSE_ICON_START = 0.2
const CLOSE_ICON_SPAN = 0.45

function expo(n: number): number {
  return n === 1 ? 1 : 1 - Math.pow(2, -13 * n)
}

function clamp(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function isInsideExcludedOverlay(event: Event): boolean {
  const selector =
    '[popover], .wf-floating-tooltip, .wf-searchable-menu, .glide-select__menu, [role="listbox"]'
  if (typeof event.composedPath === 'function') {
    for (const node of event.composedPath()) {
      if (node instanceof Element && node.matches(selector)) {
        return true
      }
    }
  }
  const target = event.target
  return target instanceof Element ? Boolean(target.closest(selector)) : false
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

export function CornerExpandMenu({
  title,
  ariaLabel,
  forceClose = false,
  openOnHover = false,
  onActiveChange,
  renderContent,
  className = '',
}: CornerExpandMenuProps) {
  const headingId = useId()
  const slotRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const slidersIconRef = useRef<HTMLSpanElement | null>(null)
  const closeIconRef = useRef<HTMLSpanElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const headerRef = useRef<HTMLDivElement | null>(null)
  const bodyRef = useRef<HTMLDivElement | null>(null)

  const [phase, setPhase] = useState<MenuPhase>('closed')
  const [triggerHovered, setTriggerHovered] = useState<boolean>(false)
  const [panelWidth, setPanelWidth] = useState<number>(MAX_PANEL_WIDTH)
  const [maxBodyHeight, setMaxBodyHeight] = useState<number>(360)

  const phaseRef = useRef<MenuPhase>('closed')
  const rafRef = useRef<number>(0)
  const panelProgressRef = useRef<number>(0)
  const targetWidthRef = useRef<number>(MAX_PANEL_WIDTH)
  const targetHeightRef = useRef<number>(180)
  const onActiveChangeRef = useRef(onActiveChange)
  onActiveChangeRef.current = onActiveChange

  const isMounted = phase !== 'closed'

  const setPhaseSync = useCallback((next: MenuPhase) => {
    const prev = phaseRef.current
    phaseRef.current = next
    setPhase(next)
    const wasActive = prev !== 'closed'
    const isActive = next !== 'closed'
    if (wasActive !== isActive) {
      onActiveChangeRef.current?.(isActive)
    }
  }, [])

  const stopRaf = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
  }, [])

  const computeTargetWidth = useCallback((): number => {
    const slotEl = slotRef.current
    const viewportLimit =
      typeof window !== 'undefined' ? window.innerWidth - 24 : MAX_PANEL_WIDTH
    if (!slotEl) {
      return Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, viewportLimit))
    }
    const cardSection = slotEl.closest('section')
    const slotRect = slotEl.getBoundingClientRect()
    const leftRoom = slotRect.right > 0 ? slotRect.right - 12 : viewportLimit

    if (cardSection) {
      const cardRect = cardSection.getBoundingClientRect()
      const rightInset = Math.max(10, Math.round(cardRect.right - slotRect.right))
      const cardInnerWidth = Math.max(
        MIN_PANEL_WIDTH,
        Math.round(cardRect.width - rightInset * 2),
      )
      // 窄卡（quarter w=3 或卡片内宽 <= 336px）：贴齐卡片内宽形成干净整洁的卡内覆层，杜绝左侧露出残缺标题碎边
      if (cardRect.width <= 360) {
        return Math.round(Math.min(viewportLimit, leftRoom, cardInnerWidth))
      }
      const available = Math.min(
        viewportLimit,
        Math.max(cardInnerWidth, MIN_PANEL_WIDTH),
        leftRoom,
      )
      return Math.round(
        Math.max(
          Math.min(MIN_PANEL_WIDTH, available),
          Math.min(MAX_PANEL_WIDTH, available),
        ),
      )
    }

    const available = Math.min(viewportLimit, leftRoom)
    return Math.round(
      Math.max(
        Math.min(MIN_PANEL_WIDTH, available),
        Math.min(MAX_PANEL_WIDTH, available),
      ),
    )
  }, [])

  const computeMaxPanelHeight = useCallback((): number => {
    const vhLimit =
      typeof window !== 'undefined'
        ? Math.floor(window.innerHeight * MAX_PANEL_VH_RATIO)
        : MAX_PANEL_HEIGHT
    return Math.max(160, Math.min(MAX_PANEL_HEIGHT, vhLimit))
  }, [])

  const measureContentHeight = useCallback((): number => {
    const headerEl = headerRef.current
    const bodyEl = bodyRef.current
    const maxH = computeMaxPanelHeight()
    if (!headerEl || !bodyEl) {
      return Math.min(maxH, targetHeightRef.current)
    }
    const headerH = headerEl.offsetHeight || 38
    const bodyScrollH = bodyEl.scrollHeight || 0
    const nextMaxBody = Math.max(80, maxH - headerH - 2)
    setMaxBodyHeight((prev) => (prev === nextMaxBody ? prev : nextMaxBody))
    return Math.max(TRIGGER_SIZE + 40, Math.min(maxH, headerH + bodyScrollH + 2))
  }, [computeMaxPanelHeight])

  const applyVisualState = useCallback(
    (panelProgress: number, contentProgress: number) => {
      const p = clamp(panelProgress)
      const c = clamp(contentProgress)
      panelProgressRef.current = p

      const panel = panelRef.current
      if (panel) {
        const w = TRIGGER_SIZE + (targetWidthRef.current - TRIGGER_SIZE) * p
        const h = TRIGGER_SIZE + (targetHeightRef.current - TRIGGER_SIZE) * p
        const r = RADIUS_CLOSED + (RADIUS_OPEN - RADIUS_CLOSED) * p
        panel.style.width = `${w.toFixed(2)}px`
        panel.style.height = `${h.toFixed(2)}px`
        panel.style.borderRadius = `${r.toFixed(2)}px`
      }

      const trigger = triggerRef.current
      if (trigger) {
        const inset = 6 * p
        trigger.style.top = `${inset.toFixed(2)}px`
        trigger.style.right = `${inset.toFixed(2)}px`
      }

      // 精巧滑杆设置微标原地快速淡隐微缩（前 25% 进度完成）
      const iconFade = clamp(p / LINE_FADE_END)
      const iconOpacity = (1 - iconFade).toFixed(3)
      const iconScale = (1 - 0.18 * iconFade).toFixed(3)
      if (slidersIconRef.current) {
        slidersIconRef.current.style.transform = `scale(${iconScale})`
        slidersIconRef.current.style.opacity = iconOpacity
      }

      // 关闭图标 × 从 20% 进度即开始淡入，至 65% 完全清晰
      const closeIcon = closeIconRef.current
      if (closeIcon) {
        const xOpacity = clamp((p - CLOSE_ICON_START) / CLOSE_ICON_SPAN)
        const xScale = 0.78 + 0.22 * xOpacity
        closeIcon.style.opacity = xOpacity.toFixed(3)
        closeIcon.style.transform = `scale(${xScale.toFixed(3)})`
      }

      const slideX = ((1 - c) * CONTENT_SLIDE_PX).toFixed(2)
      const contentOpacity = c.toFixed(3)
      if (headerRef.current) {
        headerRef.current.style.transform = `translate3d(${slideX}px, 0, 0)`
        headerRef.current.style.opacity = contentOpacity
      }
      if (bodyRef.current) {
        bodyRef.current.style.transform = `translate3d(${slideX}px, 0, 0)`
        bodyRef.current.style.opacity = contentOpacity
      }
    },
    [],
  )

  const runOpenAnimation = useCallback(() => {
    stopRaf()

    if (prefersReducedMotion()) {
      targetHeightRef.current = measureContentHeight()
      applyVisualState(1, 1)
      setPhaseSync('open')
      return
    }

    const startTime = performance.now()
    const totalDuration = Math.max(
      PANEL_OPEN_MS,
      CONTENT_DELAY_MS + CONTENT_DURATION_MS,
    )

    const tick = (now: number) => {
      const elapsed = now - startTime
      const panelProgress = expo(clamp(elapsed / PANEL_OPEN_MS))
      const contentT = clamp((elapsed - CONTENT_DELAY_MS) / CONTENT_DURATION_MS)
      const contentProgress = expo(contentT)

      targetHeightRef.current = measureContentHeight()
      applyVisualState(panelProgress, contentProgress)

      if (elapsed < totalDuration) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = 0
        applyVisualState(1, 1)
        setPhaseSync('open')
      }
    }

    rafRef.current = requestAnimationFrame(tick)
  }, [stopRaf, measureContentHeight, applyVisualState, setPhaseSync])

  const closeMenu = useCallback(
    (immediate = false, returnFocus = false) => {
      stopRaf()

      if (phaseRef.current === 'closed') return

      if (immediate || prefersReducedMotion()) {
        applyVisualState(0, 0)
        setPhaseSync('closed')
        if (returnFocus) triggerRef.current?.focus()
        return
      }

      setPhaseSync('closing')
      const startProgress = Math.max(panelProgressRef.current, 0.01)
      const shrinkDuration = Math.max(
        60,
        Math.round(PANEL_CLOSE_MS * startProgress),
      )
      const startTime = performance.now()

      const tick = (now: number) => {
        const elapsed = now - startTime
        if (elapsed < shrinkDuration) {
          const t = clamp(elapsed / shrinkDuration)
          const p = startProgress * (1 - expo(t))
          applyVisualState(p, p)
          rafRef.current = requestAnimationFrame(tick)
          return
        }

        rafRef.current = 0
        applyVisualState(0, 0)
        setPhaseSync('closed')
        if (returnFocus) triggerRef.current?.focus()
      }

      rafRef.current = requestAnimationFrame(tick)
    },
    [stopRaf, applyVisualState, setPhaseSync],
  )

  const openMenu = useCallback(() => {
    if (phaseRef.current === 'opening' || phaseRef.current === 'open') return
    const nextW = computeTargetWidth()
    targetWidthRef.current = nextW
    setPanelWidth(nextW)
    setPhaseSync('opening')
  }, [computeTargetWidth, setPhaseSync])

  const handleToggle = useCallback(() => {
    if (phaseRef.current === 'open' || phaseRef.current === 'opening') {
      closeMenu(false, false)
    } else {
      openMenu()
    }
  }, [closeMenu, openMenu])

  // 当切入 opening 且内容已挂载时，同步测量并启动 rAF 展开时间轴
  useLayoutEffect(() => {
    if (phase !== 'opening') return
    targetHeightRef.current = measureContentHeight()
    applyVisualState(0, 0)
    runOpenAnimation()
  }, [phase, measureContentHeight, applyVisualState, runOpenAnimation])

  // 实时监听内部设置表单高度变化（如切换开关增减行）并平滑同步面板高度
  useEffect(() => {
    if (!isMounted) return
    const contentEl = contentRef.current
    const bodyEl = bodyRef.current
    if (!contentEl || !bodyEl || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(() => {
      const nextH = measureContentHeight()
      if (Math.abs(nextH - targetHeightRef.current) < 1) return
      targetHeightRef.current = nextH
      if (phaseRef.current === 'open') {
        applyVisualState(1, 1)
      }
    })

    observer.observe(contentEl)
    observer.observe(bodyEl)
    return () => observer.disconnect()
  }, [isMounted, measureContentHeight, applyVisualState])

  // 响应外部强制关闭信号（全局编辑布局 / 隐藏编辑按钮 / 打开右侧设置抽屉）
  useEffect(() => {
    if (forceClose && phaseRef.current !== 'closed') {
      closeMenu(true, false)
    }
  }, [forceClose, closeMenu])

  // 卸载时清理 rAF 与重置外部 active 状态
  useEffect(() => {
    return () => {
      stopRaf()
      if (phaseRef.current !== 'closed') {
        onActiveChangeRef.current?.(false)
      }
    }
  }, [stopRaf])

  // 点击菜单外部或按 Escape 关闭（排除原生 Top Layer / 下拉浮层，防止操作下拉框时误关）
  useEffect(() => {
    if (!isMounted) return

    const handlePointerDown = (event: PointerEvent) => {
      if (
        eventTouchesElement(event, panelRef.current) ||
        isInsideExcludedOverlay(event)
      ) {
        return
      }
      closeMenu(false, false)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      closeMenu(false, true)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMounted, closeMenu])

  const handleCloseFromContent = useCallback(() => {
    closeMenu(false, true)
  }, [closeMenu])

  return (
    <div
      ref={slotRef}
      className={`wf-corner-menu-slot ${className}`.trim()}
      data-no-drag="true"
      onMouseEnter={openOnHover ? openMenu : undefined}
      onMouseLeave={openOnHover ? () => closeMenu(false, false) : undefined}
    >
      <div
        ref={panelRef}
        className="wf-corner-menu"
        data-phase={phase}
        role={isMounted ? 'dialog' : undefined}
        aria-labelledby={isMounted ? headingId : undefined}
      >
        <button
          ref={triggerRef}
          type="button"
          className="wf-corner-menu__trigger"
          onClick={handleToggle}
          onMouseEnter={() => setTriggerHovered(true)}
          onMouseLeave={() => setTriggerHovered(false)}
          aria-expanded={phase === 'open' || phase === 'opening'}
          aria-label={isMounted ? `关闭${title}` : ariaLabel}
          title={isMounted ? `关闭${title}` : ariaLabel}
        >
          <span
            ref={slidersIconRef}
            className="wf-corner-menu__sliders"
            aria-hidden="true"
          >
            <AnimatedSlidersIcon
              size={14}
              strokeWidth={1.75}
              active={!isMounted && triggerHovered}
            />
          </span>
          <span
            ref={closeIconRef}
            className="wf-corner-menu__close"
            aria-hidden="true"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 13 13"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
            >
              <path d="M2.75 2.75L10.25 10.25M10.25 2.75L2.75 10.25" />
            </svg>
          </span>
        </button>

        {isMounted && (
          <div
            ref={contentRef}
            className="wf-corner-menu__content"
            style={{ width: `${panelWidth}px` }}
          >
            <div ref={headerRef} className="wf-corner-menu__header">
              <h3
                id={headingId}
                className="wf-body truncate font-semibold text-[var(--text-primary)]"
              >
                {title}
              </h3>
            </div>
            <div
              ref={bodyRef}
              className={`wf-corner-menu__body wf-scroll-area ${
                phase === 'closing' ? 'pointer-events-none' : ''
              }`}
              style={{ maxHeight: `${maxBodyHeight}px` }}
            >
              {renderContent({ close: handleCloseFromContent })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
