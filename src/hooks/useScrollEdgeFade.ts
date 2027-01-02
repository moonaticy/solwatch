import { useCallback, useEffect, useRef } from 'react'

/**
 * 轻量滚动容器边界状态检测 Hook：
 * 监听容器 scroll、ResizeObserver 与直接子元素变更，动态在 DOM 节点上写入
 * `data-fade-top` / `data-fade-bottom`（"true" | "false"）。
 * 仅当顶部已滚出或底部仍有隐藏内容时启用渐隐遮罩；未溢出或已滚到底部时自动关闭，
 * 保证末行文字 100% 清晰且零 React 重渲染开销。
 */
export function useScrollEdgeFade<T extends HTMLElement = HTMLDivElement>(
  enabled = true,
): (node: T | null) => void {
  const nodeRef = useRef<T | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)

  const attach = useCallback(
    (node: T | null) => {
      if (cleanupRef.current) {
        cleanupRef.current()
        cleanupRef.current = null
      }

      if (!node || !enabled) {
        if (node) {
          delete node.dataset.fadeTop
          delete node.dataset.fadeBottom
        }
        return
      }

      const updateFadeState = () => {
        const { scrollTop, scrollHeight, clientHeight } = node
        const hasOverflow = scrollHeight - clientHeight > 2
        const fadeTop = hasOverflow && scrollTop > 2
        const fadeBottom =
          hasOverflow && scrollTop + clientHeight < scrollHeight - 2
        node.dataset.fadeTop = fadeTop ? 'true' : 'false'
        node.dataset.fadeBottom = fadeBottom ? 'true' : 'false'
      }

      let rafId = 0
      const scheduleUpdate = () => {
        if (rafId !== 0) return
        rafId = window.requestAnimationFrame(() => {
          rafId = 0
          updateFadeState()
        })
      }

      const resizeObserver =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(scheduleUpdate)
          : null

      const observeTargets = () => {
        if (!resizeObserver) return
        resizeObserver.disconnect()
        resizeObserver.observe(node)
        for (const child of Array.from(node.children)) {
          resizeObserver.observe(child)
        }
      }

      observeTargets()

      const mutationObserver =
        typeof MutationObserver !== 'undefined'
          ? new MutationObserver(() => {
              observeTargets()
              scheduleUpdate()
            })
          : null

      mutationObserver?.observe(node, { childList: true })
      node.addEventListener('scroll', updateFadeState, { passive: true })
      updateFadeState()
      scheduleUpdate()

      cleanupRef.current = () => {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
        node.removeEventListener('scroll', updateFadeState)
        resizeObserver?.disconnect()
        mutationObserver?.disconnect()
        delete node.dataset.fadeTop
        delete node.dataset.fadeBottom
      }
    },
    [enabled],
  )

  useEffect(() => {
    attach(nodeRef.current)
    return () => {
      if (cleanupRef.current) {
        cleanupRef.current()
        cleanupRef.current = null
      }
    }
  }, [attach])

  return useCallback(
    (node: T | null) => {
      nodeRef.current = node
      attach(node)
    },
    [attach],
  )
}
