export interface FloatingRectInput {
  anchorRect: Pick<
    DOMRect,
    'top' | 'bottom' | 'left' | 'right' | 'width' | 'height'
  >
  floatingWidth: number
  floatingHeight: number
  viewportWidth?: number
  viewportHeight?: number
  preferredPlacement?: 'top' | 'bottom'
  /**
   * 'fit-preferred'：首选方向放不下即翻转（默认）；
   * 'prefer-larger'：首选方向放得下或空间更大时保持首选，否则翻转。
   */
  flipStrategy?: 'fit-preferred' | 'prefer-larger'
  align?: 'start' | 'center' | 'end'
  gap?: number
  viewportPadding?: number
  arrowInset?: number
  /** 若浮层挂在创建独立 fixed 包含块的祖先节点内，可传入该包含块的视口原点偏移 */
  offsetX?: number
  offsetY?: number
}

export interface FloatingRectResult {
  top: number
  left: number
  placement: 'top' | 'bottom'
  /** 指向锚点水平中心的箭头位置（相对于浮层左边缘，整像素且已钳位） */
  arrowLeft: number
}

/**
 * 轻量零依赖浮层视口定位纯函数：
 * - 统一处理上下翻转、水平对齐与视口安全钳位；
 * - 全量坐标强制 Math.round() 整像素对齐，消除 Windows 高分屏文字亚像素模糊。
 */
export function computeFloatingRect({
  anchorRect,
  floatingWidth,
  floatingHeight,
  viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280,
  viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800,
  preferredPlacement = 'top',
  flipStrategy = 'fit-preferred',
  align = 'center',
  gap = 8,
  viewportPadding = 12,
  arrowInset = 14,
  offsetX = 0,
  offsetY = 0,
}: FloatingRectInput): FloatingRectResult {
  const width = Math.max(1, Math.round(floatingWidth))
  const height = Math.max(1, Math.round(floatingHeight))

  const spaceAbove = anchorRect.top - viewportPadding
  const spaceBelow = viewportHeight - anchorRect.bottom - viewportPadding

  let placement: 'top' | 'bottom' = preferredPlacement
  if (preferredPlacement === 'top') {
    const keepTop =
      flipStrategy === 'prefer-larger'
        ? spaceAbove >= height + gap || spaceAbove >= spaceBelow
        : spaceAbove >= height + gap
    if (!keepTop) {
      placement = 'bottom'
    }
  } else {
    const keepBottom =
      flipStrategy === 'prefer-larger'
        ? spaceBelow >= height + gap || spaceBelow >= spaceAbove
        : spaceBelow >= height + gap
    if (!keepBottom) {
      placement = 'top'
    }
  }

  const rawTop =
    placement === 'top'
      ? anchorRect.top - height - gap
      : anchorRect.bottom + gap
  const maxTop = Math.max(viewportPadding, viewportHeight - height - viewportPadding)
  const vpTop = Math.max(viewportPadding, Math.min(maxTop, rawTop))

  const anchorCenterX = anchorRect.left + anchorRect.width / 2
  const rawLeft =
    align === 'start'
      ? anchorRect.left
      : align === 'end'
        ? anchorRect.right - width
        : anchorCenterX - width / 2
  const maxLeft = Math.max(viewportPadding, viewportWidth - width - viewportPadding)
  const vpLeft = Math.max(viewportPadding, Math.min(maxLeft, rawLeft))

  const top = Math.round(vpTop - offsetY)
  const left = Math.round(vpLeft - offsetX)
  const safeInset = Math.min(arrowInset, Math.floor(width / 2))
  const arrowLeft = Math.round(
    Math.max(safeInset, Math.min(width - safeInset, anchorCenterX - vpLeft)),
  )

  return { top, left, placement, arrowLeft }
}
