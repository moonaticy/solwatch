import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { computeFloatingRect } from '../../utils/floatingPosition'
import {
  useDialogFocusRestore,
  useDialogLightDismissFallback,
} from './ModalShell'

export interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  /** 可选触发锚点矩形：传入后就近弹出于设置栏对应行上方/下方，未传时回落居中弹出 */
  anchorRect?: DOMRect | null
  onConfirm: () => void
  onCancel: () => void
}

interface AnchoredPosition {
  left: number
  top: number
  width: number
  placement: 'top' | 'bottom'
}

const ANCHOR_GAP_PX = 8
const VIEWPORT_MARGIN_PX = 12
const FALLBACK_CARD_HEIGHT_PX = 148

function computeAnchoredPosition(
  anchorRect: DOMRect,
  cardHeight: number,
): AnchoredPosition {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const width = Math.round(Math.min(316, vw - 32))
  const height = Math.max(80, Math.round(cardHeight))

  const { left, top, placement } = computeFloatingRect({
    anchorRect,
    floatingWidth: width,
    floatingHeight: height,
    viewportWidth: vw,
    viewportHeight: vh,
    preferredPlacement: 'top',
    flipStrategy: 'fit-preferred',
    align: 'end',
    gap: ANCHOR_GAP_PX,
    viewportPadding: VIEWPORT_MARGIN_PX,
  })

  return { left, top, width, placement }
}

/**
 * 通用原生二次确认弹窗（<dialog> + showModal()）：
 * - 在浏览器 Top Layer 渲染，稳稳浮于 SettingsDrawer 等抽屉之上，不被内部滚动容器裁切；
 * - 传入 anchorRect 时就近锚定于触发预设行正上方 8px（空间不足自动翻转至正下方 8px），全整像素定位；
 * - 统一使用当前主题主色 --accent + --accent-on-solid，支持 Escape、closedby="any" 与 Safari 兜底。
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = '确认',
  cancelLabel = '取消',
  anchorRect = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const headingId = useId()
  const descId = useId()
  const isConfirmingRef = useRef(false)
  const [anchoredPos, setAnchoredPos] = useState<AnchoredPosition | null>(null)

  const isAnchored = Boolean(anchorRect)
  const { captureTrigger, restoreFocus } = useDialogFocusRestore(dialogRef)
  useDialogLightDismissFallback(open, dialogRef)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open) {
      isConfirmingRef.current = false
      if (!dialog.open) {
        captureTrigger()
        dialog.showModal()
        cancelBtnRef.current?.focus({ preventScroll: true })
      }
    } else if (dialog.open) {
      dialog.close()
      restoreFocus()
    }
  }, [open, captureTrigger, restoreFocus])

  // 打开或锚点变更时精确测量卡片实高并整像素定位（消除初帧跳动）
  useLayoutEffect(() => {
    if (!open || !anchorRect) {
      setAnchoredPos(null)
      return
    }

    const measureAndPlace = () => {
      const measuredHeight =
        cardRef.current?.getBoundingClientRect().height ||
        FALLBACK_CARD_HEIGHT_PX
      setAnchoredPos(computeAnchoredPosition(anchorRect, measuredHeight))
    }

    measureAndPlace()
    const rafId = window.requestAnimationFrame(measureAndPlace)
    window.addEventListener('resize', measureAndPlace, { passive: true })
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', measureAndPlace)
    }
  }, [open, anchorRect, title, message])

  const handleConfirmClick = () => {
    isConfirmingRef.current = true
    onConfirm()
  }

  const handleCancelClick = () => {
    isConfirmingRef.current = false
    onCancel()
  }

  const dialogStyle =
    isAnchored && anchoredPos
      ? {
          left: `${anchoredPos.left}px`,
          top: `${anchoredPos.top}px`,
          width: `${anchoredPos.width}px`,
        }
      : undefined

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      aria-describedby={descId}
      data-placement={anchoredPos?.placement ?? 'top'}
      style={dialogStyle}
      className={
        isAnchored
          ? 'wf-anchored-confirm-dialog'
          : 'wf-center-dialog !w-[min(360px,calc(100vw-32px))] !max-w-[min(360px,calc(100vw-32px))]'
      }
      onCancel={(e) => {
        e.stopPropagation()
      }}
      onClose={(e) => {
        e.stopPropagation()
        if (dialogRef.current) {
          dialogRef.current.returnValue = ''
        }
        restoreFocus()
        if (isConfirmingRef.current) {
          isConfirmingRef.current = false
          return
        }
        onCancel()
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div
        ref={cardRef}
        className="rounded-[var(--radius-modal)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-[var(--text-primary)] shadow-[var(--shadow-elevated)] sm:p-5"
      >
        <h2
          id={headingId}
          className="wf-title-sub text-[var(--text-primary)]"
        >
          {title}
        </h2>
        <p
          id={descId}
          className="wf-body mt-1.5 text-[var(--text-secondary)]"
        >
          {message}
        </p>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            ref={cancelBtnRef}
            type="button"
            autoFocus
            onClick={handleCancelClick}
            className="wf-body inline-flex h-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-hover)]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirmClick}
            className="wf-body inline-flex h-8 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-solid)] px-4 font-semibold text-[var(--accent-on-solid)] shadow-2xs transition hover:bg-[var(--accent-solid-hover)]"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
