import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react'

export interface AutoHeightProps {
  /** 是否启用平滑高度插值（自由拼图 RGL 模式务必传 false 退场透传） */
  enabled?: boolean
  /** 过渡时长（默认对齐 --motion-duration-control: 220ms） */
  durationMs?: number
  className?: string
  children: ReactNode
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * M12.5 轻量原生 AutoHeight 容器（零外部依赖，基于 ResizeObserver）：
 * - 处理「非零高度 A ↔ 非零高度 B」平滑过渡；
 * - 动画结束或禁用时立即清除内联 height / overflow / will-change，严格保住 Windows 高分屏文字锐利度；
 * - prefers-reduced-motion: reduce 或 enabled=false 时直接透传零干预。
 */
export function AutoHeight({
  enabled = true,
  durationMs = 220,
  className = '',
  children,
}: AutoHeightProps) {
  const outerRef = useRef<HTMLDivElement | null>(null)
  const innerRef = useRef<HTMLDivElement | null>(null)
  const prevHeightRef = useRef<number | null>(null)
  const settleTimerRef = useRef<number | null>(null)

  const clearInlineStyles = () => {
    const outer = outerRef.current
    if (!outer) return
    outer.style.height = ''
    outer.style.overflow = ''
    outer.style.transition = ''
    outer.style.willChange = ''
  }

  useLayoutEffect(() => {
    if (!enabled) {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current)
        settleTimerRef.current = null
      }
      prevHeightRef.current = null
      clearInlineStyles()
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    const outer = outerRef.current
    const inner = innerRef.current
    if (!outer || !inner || typeof ResizeObserver === 'undefined') return

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const nextHeight = Math.round(inner.getBoundingClientRect().height)
      const prevHeight = prevHeightRef.current

      if (prevHeight === null) {
        prevHeightRef.current = nextHeight
        return
      }

      if (Math.abs(nextHeight - prevHeight) < 2) {
        return
      }

      prevHeightRef.current = nextHeight

      if (prefersReducedMotion()) {
        clearInlineStyles()
        return
      }

      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current)
        settleTimerRef.current = null
      }

      // 锁定起始高度 -> 强制回流 -> 过渡到目标高度 -> 结束后清零内联样式
      outer.style.overflow = 'hidden'
      outer.style.willChange = 'height'
      outer.style.transition = 'none'
      outer.style.height = `${prevHeight}px`

      void outer.offsetHeight

      outer.style.transition = `height ${durationMs}ms var(--motion-ease-out, cubic-bezier(0.22, 1, 0.36, 1))`
      outer.style.height = `${nextHeight}px`

      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null
        clearInlineStyles()
      }, durationMs + 32)
    })

    ro.observe(inner)
    return () => {
      ro.disconnect()
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current)
        settleTimerRef.current = null
      }
      clearInlineStyles()
    }
  }, [enabled, durationMs])

  if (!enabled) {
    return <div className={className}>{children}</div>
  }

  return (
    <div ref={outerRef} className={className}>
      <div ref={innerRef}>{children}</div>
    </div>
  )
}
