import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import {
  getIncarnonMaterials,
  type IncarnonMaterialItem,
} from '../../data/incarnonMaterials'
import { computeFloatingRect } from '../../utils/floatingPosition'
import {
  TOOLTIP_COLD_DELAY_MS,
  getTooltipHoverDelay,
  markTooltipClosed,
  markTooltipOpen,
} from '../../utils/tooltipWarmup'

export interface ActiveIncarnonTooltipTarget {
  weaponKey: string
  weaponName: string
  materials: readonly IncarnonMaterialItem[]
  anchorEl: HTMLElement
}

interface TooltipPosition {
  top: number
  left: number
  placement: 'top' | 'bottom'
  ready: boolean
}

const VIEWPORT_PAD = 12
const GAP_PX = 8

/**
 * 灵化武器安装材料轻浮层控制器：
 * - 单实例共享渲染，鼠标在多把武器间滑动时零闪烁、零多余 DOM；
 * - 滚动（scroll）、窗口缩放、按下 Esc 或卸载时立即隐藏，绝不残留鬼影；
 * - 支持传入 portalContainerRef（在原生 <dialog> 内传入 dialogRef，确保浮层处于 Top Layer 之上不被遮挡）。
 */
const INCARNON_TOOLTIP_ID = 'wf-incarnon-materials-tooltip'

export function useIncarnonMaterialsTooltip(disabled = false) {
  const [active, setActive] = useState<ActiveIncarnonTooltipTarget | null>(null)
  const openTimerRef = useRef<number | null>(null)

  const clearOpenTimer = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
  }, [])

  const hide = useCallback(() => {
    clearOpenTimer()
    setActive(null)
    markTooltipClosed(INCARNON_TOOLTIP_ID)
  }, [clearOpenTimer])

  const show = useCallback(
    (weaponKey: string, weaponName: string, anchorEl: HTMLElement) => {
      clearOpenTimer()
      if (disabled) return
      const materials = getIncarnonMaterials(weaponKey)
      if (!materials || materials.length === 0) {
        setActive(null)
        markTooltipClosed(INCARNON_TOOLTIP_ID)
        return
      }
      const nextTarget: ActiveIncarnonTooltipTarget = {
        weaponKey,
        weaponName,
        materials,
        anchorEl,
      }
      const delay = getTooltipHoverDelay(TOOLTIP_COLD_DELAY_MS)
      if (delay <= 0) {
        setActive(nextTarget)
        markTooltipOpen(INCARNON_TOOLTIP_ID)
        return
      }
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null
        setActive(nextTarget)
        markTooltipOpen(INCARNON_TOOLTIP_ID)
      }, delay)
    },
    [disabled, clearOpenTimer],
  )

  useEffect(() => {
    return () => {
      clearOpenTimer()
      markTooltipClosed(INCARNON_TOOLTIP_ID)
    }
  }, [clearOpenTimer])

  useEffect(() => {
    if (disabled && active) {
      clearOpenTimer()
      setActive(null)
      markTooltipClosed(INCARNON_TOOLTIP_ID)
    }
  }, [disabled, active, clearOpenTimer])

  // 任意滚动、窗口缩放或 Esc 立即隐藏，杜绝悬停浮层残留
  useEffect(() => {
    if (!active) return

    const handleScrollOrResize = () => {
      setActive(null)
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActive(null)
      }
    }

    window.addEventListener('scroll', handleScrollOrResize, true)
    window.addEventListener('resize', handleScrollOrResize)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true)
      window.removeEventListener('resize', handleScrollOrResize)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [active])

  return { active, show, hide }
}

export interface IncarnonMaterialsTooltipProps {
  active: ActiveIncarnonTooltipTarget | null
  /**
   * 挂载容器引用：
   * - 主界面卡片不传（默认挂载至 document.body，避开 CardShell 的 overflow-clip）；
   * - 轮换日历原生 <dialog> 内传入 dialogRef，挂载至 <dialog> 顶层节点确保浮在弹窗之上。
   */
  portalContainerRef?: RefObject<HTMLElement | null>
}

function supportsNativePopover(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    'popover' in HTMLElement.prototype
  )
}

export function IncarnonMaterialsTooltip({
  active,
  portalContainerRef,
}: IncarnonMaterialsTooltipProps) {
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<TooltipPosition>({
    top: 0,
    left: 0,
    placement: 'top',
    ready: false,
  })
  const useNativePopover = supportsNativePopover()

  useLayoutEffect(() => {
    if (!active) {
      setPos((prev) => (prev.ready ? { ...prev, ready: false } : prev))
      return
    }

    const boxEl = boxRef.current
    if (!boxEl) return

    let inTopLayerPopover = false
    if (useNativePopover && typeof boxEl.showPopover === 'function') {
      try {
        if (!boxEl.matches(':popover-open')) {
          boxEl.showPopover()
        }
        inTopLayerPopover = boxEl.matches(':popover-open')
      } catch {
        inTopLayerPopover = false
      }
    }

    const anchorRect = active.anchorEl.getBoundingClientRect()
    const boxRect = boxEl.getBoundingClientRect()
    const tipW = boxRect.width || 228
    const tipH = boxRect.height || 124

    // 原生 Top Layer popover="manual" 始终以视口为包含块（0, 0），彻底免疫居中 <dialog> 过渡期 transform 偏移；
    // 非 popover 兜底环境下，由浮层实测视口坐标与当前内联坐标反推真实包含块原点。
    let cbLeft = 0
    let cbTop = 0
    if (!inTopLayerPopover) {
      const appliedLeft = Number.parseFloat(boxEl.style.left) || 0
      const appliedTop = Number.parseFloat(boxEl.style.top) || 0
      cbLeft = boxRect.left - appliedLeft
      cbTop = boxRect.top - appliedTop
    }

    const { top, left, placement } = computeFloatingRect({
      anchorRect,
      floatingWidth: tipW,
      floatingHeight: tipH,
      preferredPlacement: 'top',
      flipStrategy: 'fit-preferred',
      align: 'center',
      gap: GAP_PX,
      viewportPadding: VIEWPORT_PAD,
      offsetX: cbLeft,
      offsetY: cbTop,
    })

    setPos({
      top,
      left,
      placement,
      ready: true,
    })
  }, [active, portalContainerRef, useNativePopover])

  if (!active || typeof document === 'undefined') return null

  const portalTarget = portalContainerRef?.current ?? document.body

  return createPortal(
    <div
      ref={boxRef}
      role="tooltip"
      {...(useNativePopover ? { popover: 'manual' as const } : {})}
      style={{
        top: `${pos.top}px`,
        left: `${pos.left}px`,
        opacity: pos.ready ? 1 : 0,
      }}
      className="pointer-events-none fixed inset-auto z-[80] m-0 w-[228px] select-none rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-left text-[var(--text-primary)] shadow-[var(--shadow-elevated)] transition-opacity duration-120 ease-out"
    >
      {/* 顶部标题行 */}
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-bold leading-snug text-[var(--text-primary)]">
          {active.weaponName}
        </span>
        <span className="wf-meta-tag shrink-0">灵化材料</span>
      </div>

      {/* 分隔线与安装材料清单 */}
      <div className="mt-2 space-y-1 border-t border-[var(--border-hairline)] pt-2">
        {active.materials.map((mat) => (
          <div
            key={mat.name}
            className={`flex items-center justify-between gap-2 rounded-[var(--radius-chip)] px-2 py-1 ${
              mat.isClamp
                ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            <span
              className={`truncate text-[12px] leading-tight ${
                mat.isClamp ? 'font-semibold' : 'font-normal'
              }`}
            >
              {mat.name}
            </span>
            <span
              className={`shrink-0 text-[12px] font-semibold leading-tight tabular-nums ${
                mat.isClamp
                  ? 'text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              ×{mat.count}
            </span>
          </div>
        ))}
      </div>
    </div>,
    portalTarget,
  )
}
