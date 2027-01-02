// Inspired by DawnUI · Essentials · Drag Reorder
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'

export interface DragHandleBindProps {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  'aria-label': string
  title: string
}

export interface DragReorderItemContext {
  index: number
  isDragging: boolean
  isLifted: boolean
  dragHandleProps: DragHandleBindProps
}

export interface DragReorderListProps<T> {
  items: readonly T[]
  getItemKey: (item: T) => string
  onReorder: (nextItems: T[]) => void
  renderItem: (item: T, ctx: DragReorderItemContext) => ReactNode
  className?: string
  itemClassName?: string
  disabled?: boolean
}

interface MeasuredSlot {
  top: number
  bottom: number
  height: number
  midY: number
}

interface ActiveDragState {
  pointerId: number
  draggedKey: string
  startIndex: number
  targetIndex: number
  startClientY: number
  deltaY: number
  phase: 'dragging' | 'settling'
  slots: MeasuredSlot[]
  gap: number
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function computeSettleDeltaY(
  slots: readonly MeasuredSlot[],
  gap: number,
  startIndex: number,
  targetIndex: number,
): number {
  if (startIndex === targetIndex) return 0
  if (targetIndex > startIndex) {
    let sum = 0
    for (let k = startIndex + 1; k <= targetIndex; k++) {
      sum += slots[k].height + gap
    }
    return sum
  }
  let sum = 0
  for (let k = targetIndex; k < startIndex; k++) {
    sum -= slots[k].height + gap
  }
  return sum
}

/** 6 点式极简点阵抓手（兼顾桌面鼠标与触屏 touch-action: none） */
export function DragGripHandle({
  dragHandleProps,
  isDragging = false,
  className = '',
}: {
  dragHandleProps: DragHandleBindProps
  isDragging?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      {...dragHandleProps}
      className={`inline-flex h-6 w-5 shrink-0 touch-none select-none items-center justify-center rounded-[var(--radius-chip)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${
        isDragging
          ? 'cursor-grabbing text-[var(--accent)]'
          : 'cursor-grab text-[var(--text-muted)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--accent)] active:cursor-grabbing'
      } ${className}`}
    >
      <svg
        viewBox="0 0 12 16"
        fill="currentColor"
        className="h-3.5 w-3"
        aria-hidden="true"
      >
        <circle cx="3.5" cy="3" r="1.2" />
        <circle cx="8.5" cy="3" r="1.2" />
        <circle cx="3.5" cy="8" r="1.2" />
        <circle cx="8.5" cy="8" r="1.2" />
        <circle cx="3.5" cy="13" r="1.2" />
        <circle cx="8.5" cy="13" r="1.2" />
      </svg>
    </button>
  )
}

export function DragReorderList<T>({
  items,
  getItemKey,
  onReorder,
  renderItem,
  className = 'space-y-1.5',
  itemClassName = '',
  disabled = false,
}: DragReorderListProps<T>) {
  const rowElementsRef = useRef<Map<string, HTMLLIElement>>(new Map())
  const settleTimerRef = useRef<number | null>(null)
  const itemsRef = useRef<readonly T[]>(items)
  const onReorderRef = useRef(onReorder)
  itemsRef.current = items
  onReorderRef.current = onReorder

  const [dragState, setDragState] = useState<ActiveDragState | null>(null)
  const dragStateRef = useRef<ActiveDragState | null>(null)
  dragStateRef.current = dragState

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current)
      }
    }
  }, [])

  // 外部列表长度变化或禁用时安全取消拖拽
  useEffect(() => {
    if (disabled && dragStateRef.current) {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current)
        settleTimerRef.current = null
      }
      setDragState(null)
    }
  }, [disabled])

  useEffect(() => {
    if (!dragState || dragState.phase !== 'dragging') return

    const handlePointerMove = (event: PointerEvent) => {
      const current = dragStateRef.current
      if (
        !current ||
        current.phase !== 'dragging' ||
        event.pointerId !== current.pointerId
      ) {
        return
      }

      const { slots, startIndex, startClientY } = current
      const rawDeltaY = event.clientY - startClientY
      const draggedSlot = slots[startIndex]
      const minDeltaY = slots[0].top - draggedSlot.top - 10
      const maxDeltaY =
        slots[slots.length - 1].bottom - draggedSlot.bottom + 10
      const clampedDeltaY = Math.min(maxDeltaY, Math.max(minDeltaY, rawDeltaY))
      const draggedCenterY = draggedSlot.midY + clampedDeltaY

      let nextTarget = startIndex
      if (clampedDeltaY > 0) {
        for (let k = startIndex + 1; k < slots.length; k++) {
          if (draggedCenterY > slots[k].midY) {
            nextTarget = k
          }
        }
      } else if (clampedDeltaY < 0) {
        for (let k = startIndex - 1; k >= 0; k--) {
          if (draggedCenterY < slots[k].midY) {
            nextTarget = k
          }
        }
      }

      setDragState((prev) =>
        prev && prev.phase === 'dragging'
          ? {
              ...prev,
              deltaY: clampedDeltaY,
              targetIndex: nextTarget,
            }
          : prev,
      )
    }

    const finishDrag = (event: PointerEvent) => {
      const current = dragStateRef.current
      if (
        !current ||
        current.phase !== 'dragging' ||
        event.pointerId !== current.pointerId
      ) {
        return
      }

      const { startIndex, targetIndex, slots, gap } = current
      const commitReorder = () => {
        settleTimerRef.current = null
        setDragState(null)
        if (startIndex !== targetIndex) {
          const latestItems = itemsRef.current
          if (
            startIndex >= 0 &&
            startIndex < latestItems.length &&
            targetIndex >= 0 &&
            targetIndex < latestItems.length
          ) {
            const next = [...latestItems]
            const [moved] = next.splice(startIndex, 1)
            next.splice(targetIndex, 0, moved)
            onReorderRef.current(next)
          }
        }
      }

      if (prefersReducedMotion()) {
        commitReorder()
        return
      }

      const settleDeltaY = computeSettleDeltaY(
        slots,
        gap,
        startIndex,
        targetIndex,
      )

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              phase: 'settling',
              deltaY: settleDeltaY,
            }
          : null,
      )

      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current)
      }
      settleTimerRef.current = window.setTimeout(commitReorder, 225)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', finishDrag)
    window.addEventListener('pointercancel', finishDrag)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', finishDrag)
      window.removeEventListener('pointercancel', finishDrag)
    }
  }, [dragState?.phase, dragState?.pointerId])

  const startDrag = (
    index: number,
    key: string,
    event: ReactPointerEvent<HTMLElement>,
  ) => {
    if (disabled || items.length < 2) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (dragStateRef.current) return

    event.stopPropagation()
    event.preventDefault()

    const slots: MeasuredSlot[] = []
    for (const item of items) {
      const k = getItemKey(item)
      const el = rowElementsRef.current.get(k)
      if (!el) return
      const rect = el.getBoundingClientRect()
      slots.push({
        top: rect.top,
        bottom: rect.bottom,
        height: rect.height,
        midY: rect.top + rect.height / 2,
      })
    }

    const gap =
      slots.length >= 2 ? Math.max(0, slots[1].top - slots[0].bottom) : 6

    setDragState({
      pointerId: event.pointerId,
      draggedKey: key,
      startIndex: index,
      targetIndex: index,
      startClientY: event.clientY,
      deltaY: 0,
      phase: 'dragging',
      slots,
      gap,
    })
  }

  return (
    <ul className={`relative ${className}`}>
      {items.map((item, index) => {
        const key = getItemKey(item)
        const isDragged = dragState !== null && dragState.draggedKey === key
        const isLifted = isDragged && dragState.phase === 'dragging'
        const reduceMotion = prefersReducedMotion()

        let roleAttr: 'idle' | 'dragging' | 'settling' | 'sibling' = 'idle'
        let transformStyle: CSSProperties | undefined

        if (dragState) {
          if (isDragged) {
            roleAttr = dragState.phase
            const scalePart =
              dragState.phase === 'dragging' && !reduceMotion
                ? ' scale(1.02)'
                : ''
            transformStyle = {
              transform: `translate3d(0, ${dragState.deltaY}px, 0)${scalePart}`,
            }
          } else {
            roleAttr = 'sibling'
            const { startIndex, targetIndex, slots, gap } = dragState
            const draggedStride = slots[startIndex].height + gap
            let shiftY = 0
            if (startIndex < targetIndex) {
              if (index > startIndex && index <= targetIndex) {
                shiftY = -draggedStride
              }
            } else if (startIndex > targetIndex) {
              if (index >= targetIndex && index < startIndex) {
                shiftY = draggedStride
              }
            }
            transformStyle = {
              transform:
                shiftY !== 0 ? `translate3d(0, ${shiftY}px, 0)` : 'translate3d(0, 0, 0)',
            }
          }
        }

        const dragHandleProps: DragHandleBindProps = {
          onPointerDown: (event) => startDrag(index, key, event),
          'aria-label': '拖动调整排序',
          title: '拖动排序',
        }

        return (
          <li
            key={key}
            ref={(el) => {
              if (el) {
                rowElementsRef.current.set(key, el)
              } else {
                rowElementsRef.current.delete(key)
              }
            }}
            data-drag-role={roleAttr}
            style={transformStyle}
            className={`wf-drag-item ${itemClassName} ${
              isLifted ? 'wf-drag-item-lifted' : ''
            }`}
          >
            {renderItem(item, {
              index,
              isDragging: isDragged,
              isLifted,
              dragHandleProps,
            })}
          </li>
        )
      })}
    </ul>
  )
}
