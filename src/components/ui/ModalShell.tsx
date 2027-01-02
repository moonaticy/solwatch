import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { X } from 'lucide-react'

const MODAL_EXIT_DURATION_MS = 160

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * 为原生模态 <dialog> 提供关闭/卸载后的触发元素焦点回还（Focus Restore）：
 * - 在调用 showModal() 前调用 captureTrigger() 捕获触发元素；
 * - 在 dialog.close()、原生 close 事件或组件卸载时调用 restoreFocus()，待浏览器解除 inert 后把焦点平稳还给触发元素；
 * - 若触发元素已被移除（如删除预设行），则在仍有其他打开的 <dialog> 时将焦点交还给顶层弹窗，防止焦点跌落至 body。
 */
export function useDialogFocusRestore(
  dialogRef: RefObject<HTMLDialogElement | null>,
) {
  const triggerRef = useRef<HTMLElement | null>(null)

  const captureTrigger = useCallback(() => {
    if (typeof document === 'undefined') return
    const active = document.activeElement
    if (
      active instanceof HTMLElement &&
      active !== document.body &&
      active !== document.documentElement &&
      (!dialogRef.current || !dialogRef.current.contains(active))
    ) {
      triggerRef.current = active
    }
  }, [dialogRef])

  const restoreFocus = useCallback(() => {
    const trigger = triggerRef.current
    triggerRef.current = null
    if (!trigger || typeof document === 'undefined') return

    queueMicrotask(() => {
      const active = document.activeElement
      const closingDialog = dialogRef.current
      const activeModal =
        active instanceof HTMLElement ? active.closest('dialog:modal') : null
      if (activeModal && activeModal !== closingDialog) {
        return
      }

      if (trigger.isConnected) {
        if (document.activeElement !== trigger) {
          trigger.focus({ preventScroll: true })
        }
        return
      }

      const openDialogs = Array.from(
        document.querySelectorAll<HTMLDialogElement>('dialog[open]'),
      ).filter((d) => d !== closingDialog)
      const topDialog = openDialogs[openDialogs.length - 1]
      if (topDialog) {
        const fallbackTarget = topDialog.querySelector<HTMLElement>(
          '[data-dialog-close], button:not([disabled]), [tabindex="0"]',
        )
        fallbackTarget?.focus({ preventScroll: true })
      }
    })
  }, [dialogRef])

  useEffect(() => {
    return () => {
      restoreFocus()
    }
  }, [restoreFocus])

  return { captureTrigger, restoreFocus }
}

/**
 * Safari 等暂不支持 <dialog closedby="any"> 浏览器的标准轻点遮罩关闭兜底：
 * - 校验 pointerdown 与 pointerup 均落在 <dialog> 边界框之外，避免框选文本拖出边界误关。
 */
export function useDialogLightDismissFallback(
  open: boolean,
  dialogRef: RefObject<HTMLDialogElement | null>,
) {
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || !open) return
    if ('closedBy' in HTMLDialogElement.prototype) return

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect()
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
    }

    let pressedOutside = false
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e)
    }
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close()
      }
      pressedOutside = false
    }

    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [open, dialogRef])
}

export interface ModalShellProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  subtitle?: ReactNode
  icon?: ReactNode
  headerBadge?: ReactNode
  /** 标题栏下方附加区块（如分段切换栏） */
  headerExtra?: ReactNode
  /** 底部固定操作栏 */
  footer?: ReactNode
  /** 弹窗外层 <dialog> 尺寸覆写类 */
  dialogClassName?: string
  /** 内部纯色面板覆写类（如 max-h） */
  panelClassName?: string
  /** 标题栏内边距覆写类 */
  headerClassName?: string
  /** 标题 <h2> 样式覆写类 */
  titleClassName?: string
  /** 左侧图标盒样式覆写类 */
  iconBoxClassName?: string
  closeLabel?: string
  /** 可选外部 <dialog> ref（供 Top Layer 浮层 portal 挂载使用） */
  dialogRef?: RefObject<HTMLDialogElement | null>
  /** 可选自定义初始焦点元素（未指定时默认聚焦关闭按钮） */
  initialFocusRef?: RefObject<HTMLElement | null>
  /** 渲染在 <dialog> 内、纯色面板 overflow-clip 之外的 Top Layer 附着节点 */
  afterPanel?: ReactNode
  children: ReactNode
}

/**
 * 共享居中原生模态弹窗外壳（Bento v3.0）：
 * - 统一原生 <dialog> + showModal() + closedby="any" + Safari 轻点遮罩兜底；
 * - 统一纯色不透明 --bg-card 面板、<h2> 主标题语义、初始焦点落点与关闭后焦点回还；
 * - 隔离嵌套 <dialog> 的 cancel / close 冒泡，并在关闭后重置 dialog.returnValue。
 */
export function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  icon,
  headerBadge,
  headerExtra,
  footer,
  dialogClassName,
  panelClassName,
  headerClassName,
  titleClassName,
  iconBoxClassName,
  closeLabel = '关闭弹窗',
  dialogRef,
  initialFocusRef,
  afterPanel,
  children,
}: ModalShellProps) {
  const internalDialogRef = useRef<HTMLDialogElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const closeTimerRef = useRef<number | null>(null)
  const [isVisible, setIsVisible] = useState<boolean>(false)
  const headingId = useId()

  const setDialogNode = useCallback(
    (node: HTMLDialogElement | null) => {
      internalDialogRef.current = node
      if (dialogRef) {
        ;(dialogRef as { current: HTMLDialogElement | null }).current = node
      }
    },
    [dialogRef],
  )

  const { captureTrigger, restoreFocus } =
    useDialogFocusRestore(internalDialogRef)

  // M12 受控双阶段开关动效：入场 220ms 轻弹浮起、离场 150ms 利落回落（Esc / 点击遮罩 / 点 X 均完整播放退场）
  useEffect(() => {
    const dialog = internalDialogRef.current
    if (!dialog) return

    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }

    const reduced = prefersReducedMotion()

    if (open) {
      if (!dialog.open) {
        captureTrigger()
        dialog.showModal()
        const focusTarget = initialFocusRef?.current ?? closeBtnRef.current
        focusTarget?.focus({ preventScroll: true })
      }
      if (reduced) {
        setIsVisible(true)
        return
      }
      const rafId = window.requestAnimationFrame(() => {
        setIsVisible(true)
      })
      return () => {
        window.cancelAnimationFrame(rafId)
      }
    }

    if (dialog.open) {
      setIsVisible(false)
      if (reduced) {
        dialog.close()
        restoreFocus()
        return
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null
        if (dialog.open) {
          dialog.close()
        }
        restoreFocus()
      }, MODAL_EXIT_DURATION_MS)
    } else {
      setIsVisible(false)
    }
  }, [open, captureTrigger, restoreFocus, initialFocusRef])

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
    }
  }, [])

  // 轻点遮罩关闭（统一走 onClose 触发 150ms 退场过渡，避免原生 closedby 瞬间硬切）
  const pressedOutsideRef = useRef<boolean>(false)
  const isPointerOutsidePanel = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = internalDialogRef.current
    if (!dialog) return false
    const r = dialog.getBoundingClientRect()
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
  }

  return (
    <dialog
      ref={setDialogNode}
      aria-labelledby={headingId}
      data-state={isVisible ? 'open' : 'closing'}
      className={
        dialogClassName
          ? `wf-center-dialog ${dialogClassName}`
          : 'wf-center-dialog'
      }
      onPointerDown={(e) => {
        pressedOutsideRef.current = isPointerOutsidePanel(e)
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && isPointerOutsidePanel(e)) {
          onClose()
        }
        pressedOutsideRef.current = false
      }}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
      onClose={(e) => {
        e.stopPropagation()
        if (internalDialogRef.current) {
          internalDialogRef.current.returnValue = ''
        }
        setIsVisible(false)
        restoreFocus()
        onClose()
      }}
    >
      <div
        className={`flex min-h-0 flex-col overflow-clip rounded-[var(--radius-modal)] border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-[var(--shadow-elevated)] ${
          panelClassName ?? 'max-h-[min(84vh,780px)]'
        }`}
      >
        <div
          className={`shrink-0 border-b border-[var(--border-hairline)] ${
            headerClassName ?? 'px-5 py-4'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {icon && (
                <div
                  className={`flex shrink-0 items-center justify-center rounded-[var(--radius-item)] bg-[var(--bg-panel)] text-[var(--accent)] ring-1 ring-[var(--border-hairline)] ${
                    iconBoxClassName ?? 'h-8 w-8'
                  }`}
                >
                  {icon}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id={headingId}
                    className={
                      titleClassName ??
                      'wf-title-card truncate text-[var(--text-primary)]'
                    }
                  >
                    {title}
                  </h2>
                  {headerBadge}
                </div>
                {subtitle}
              </div>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              data-dialog-close=""
              autoFocus={!initialFocusRef}
              onClick={onClose}
              aria-label={closeLabel}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {headerExtra}
        </div>

        {children}

        {footer}
      </div>

      {afterPanel}
    </dialog>
  )
}
