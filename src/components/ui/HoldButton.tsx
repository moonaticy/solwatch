import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'

export interface HoldButtonProps {
  /** 长按蓄满后触发的回调 */
  onConfirm: () => void
  /** 长按蓄力时长（毫秒，默认 660ms） */
  holdDurationMs?: number
  /** 蓄力色系：danger 用于删除/清空/重置类，accent 用于中性高风险确认 */
  tone?: 'danger' | 'accent'
  disabled?: boolean
  title?: string
  ariaLabel?: string
  className?: string
  /** 默认态内容；传函数时可感知 isHolding 状态以微调文案 */
  children: ReactNode | ((state: { isHolding: boolean }) => ReactNode)
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * M12.5 长按蓄力确认按钮（零新增依赖）：
 * - 按住期间从左到右柔和填充语义色进度层，松手立刻弹性回退；
 * - 完整支持鼠标/触屏指针长按与键盘 Space / Enter 长按无障碍操作；
 * - 蓄满即刻触发 onConfirm 并清零进度，绝不残留悬空定时器。
 */
export function HoldButton({
  onConfirm,
  holdDurationMs = 660,
  tone = 'danger',
  disabled = false,
  title,
  ariaLabel,
  className = '',
  children,
}: HoldButtonProps) {
  const [isHolding, setIsHolding] = useState(false)
  const [progress, setProgress] = useState(0)

  const rafRef = useRef<number>(0)
  const startMsRef = useRef<number>(0)
  const holdingRef = useRef<boolean>(false)
  const confirmedRef = useRef<boolean>(false)
  const onConfirmRef = useRef(onConfirm)
  onConfirmRef.current = onConfirm

  const stopHold = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    holdingRef.current = false
    setIsHolding(false)
    setProgress(0)
  }, [])

  useEffect(() => stopHold, [stopHold])

  useEffect(() => {
    if (disabled && holdingRef.current) {
      stopHold()
    }
  }, [disabled, stopHold])

  const startHold = useCallback(() => {
    if (disabled || holdingRef.current) return
    holdingRef.current = true
    confirmedRef.current = false
    setIsHolding(true)
    startMsRef.current = performance.now()

    const effectiveDuration = prefersReducedMotion()
      ? Math.min(360, holdDurationMs)
      : holdDurationMs

    const step = (now: number) => {
      if (!holdingRef.current) return
      const elapsed = now - startMsRef.current
      const ratio = Math.min(1, elapsed / effectiveDuration)
      setProgress(ratio)

      if (ratio >= 1) {
        confirmedRef.current = true
        stopHold()
        onConfirmRef.current()
        return
      }
      rafRef.current = requestAnimationFrame(step)
    }

    rafRef.current = requestAnimationFrame(step)
  }, [disabled, holdDurationMs, stopHold])

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || disabled) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    startHold()
  }

  const handlePointerUpOrCancel = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (holdingRef.current) {
      stopHold()
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat && !holdingRef.current) {
        startHold()
      }
    } else if (e.key === 'Escape' && holdingRef.current) {
      e.preventDefault()
      stopHold()
    }
  }

  const handleKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === ' ' || e.key === 'Enter') && holdingRef.current) {
      e.preventDefault()
      stopHold()
    }
  }

  const fillColorClass =
    tone === 'danger'
      ? 'bg-[color-mix(in_srgb,var(--status-danger-dot)_22%,transparent)]'
      : 'bg-[var(--accent-soft-hover)]'

  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      data-holding={isHolding ? 'true' : undefined}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onLostPointerCapture={() => {
        if (holdingRef.current) stopHold()
      }}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={() => {
        if (holdingRef.current) stopHold()
      }}
      onClick={(e) => {
        // 阻止单击误触发默认提交；确认仅由长按蓄满触发
        if (!confirmedRef.current) {
          e.preventDefault()
        }
        confirmedRef.current = false
      }}
      className={`relative overflow-hidden select-none ${className}`.trim()}
    >
      {/* 长按蓄力柔和填充层 */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 ${fillColorClass} ${
          isHolding ? '' : 'transition-[width] duration-150 ease-out'
        }`}
        style={{ width: `${(progress * 100).toFixed(1)}%` }}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {typeof children === 'function' ? children({ isHolding }) : children}
      </span>
    </button>
  )
}
