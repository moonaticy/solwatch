import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { computeFloatingRect } from '../../utils/floatingPosition'

export interface StripEditPopoverProps {
  anchorEl: HTMLElement | null
  title: string
  onClose: () => void
  widthClassName?: string
  fallbackWidth?: number
  fallbackHeight?: number
  children: ReactNode
}

/**
 * 折叠/极简打卡态（<= 150px）共享视口防裁切栏内编辑浮层：
 * - 供 CircuitCard 与 ArchimedeaGroupCard 折叠态共用，通过 Portal 挂载脱离低高度裁切；
 * - 统一采用 computeFloatingRect 整像素定位与纯色不透明 --bg-card 表面，杜绝透底与高分屏模糊。
 */
export function StripEditPopover({
  anchorEl,
  title,
  onClose,
  widthClassName = 'w-[min(18rem,calc(100vw-24px))]',
  fallbackWidth = 280,
  fallbackHeight = 248,
  children,
}: StripEditPopoverProps) {
  const headingId = useId()
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>(
    { top: 0, left: 0, ready: false },
  )

  const recalc = useCallback(() => {
    if (!anchorEl || !popoverRef.current) return
    const anchorRect = anchorEl.getBoundingClientRect()
    const popRect = popoverRef.current.getBoundingClientRect()
    const { top, left } = computeFloatingRect({
      anchorRect,
      floatingWidth: popRect.width || fallbackWidth,
      floatingHeight: popRect.height || fallbackHeight,
      preferredPlacement: 'bottom',
      flipStrategy: 'fit-preferred',
      align: 'end',
      gap: 8,
      viewportPadding: 12,
    })
    setPos((prev) =>
      prev.ready && prev.top === top && prev.left === left
        ? prev
        : { top, left, ready: true },
    )
  }, [anchorEl, fallbackWidth, fallbackHeight])

  useLayoutEffect(() => {
    recalc()
  }, [recalc])

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (
        popoverRef.current?.contains(target) ||
        anchorEl?.contains(target)
      ) {
        return
      }
      onClose()
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', recalc)
    window.addEventListener('scroll', recalc, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', recalc)
      window.removeEventListener('scroll', recalc, true)
    }
  }, [anchorEl, onClose, recalc])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-labelledby={headingId}
      data-state="open"
      data-no-drag="true"
      style={{
        top: `${pos.top}px`,
        left: `${pos.left}px`,
        opacity: pos.ready ? 1 : 0,
      }}
      className={`wf-card-popover wf-scroll-area fixed z-[65] max-h-[min(28rem,calc(100vh-24px))] ${widthClassName} overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 shadow-[var(--shadow-elevated)]`}
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <h3
          id={headingId}
          className="wf-body font-semibold text-[var(--text-primary)]"
        >
          {title}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭卡片设置"
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {children}
    </div>,
    document.body,
  )
}
