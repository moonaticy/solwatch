import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react'

import './RubberSegment.css'

export interface RubberSegmentItem<T extends string = string> {
  value: T
  label: ReactNode
  icon?: ReactNode
  badge?: ReactNode
  badgeTone?: 'accent' | 'amber' | 'neutral'
  id?: string
  disabled?: boolean
  /** 悬停提示文案（禁用项同样支持悬停展示提示） */
  title?: string
}

export interface RubberSegmentProps<T extends string = string> {
  items: ReadonlyArray<T | RubberSegmentItem<T>>
  value?: T | null
  defaultValue?: T
  onChange?: (value: T, index: number) => void
  trackColor?: string
  thumbColor?: string
  textColor?: string
  activeTextColor?: string
  size?: 'sm' | 'md' | 'lg'
  radius?: number
  inset?: number
  equalSlots?: boolean
  fullWidth?: boolean
  stretch?: number
  squash?: number
  speed?: number
  glide?: number
  draggable?: boolean
  disabled?: boolean
  asTabs?: boolean
  className?: string
  'aria-label'?: string
}

interface SlotBounds {
  l: number
  r: number
}

interface DragState {
  id: number
  x0: number
  slot: number
  onThumb: boolean
  live: boolean
  offset: number
  w: number
  hist: Array<[number, number]>
}

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]
const SPRING_UI = { type: 'spring' as const, duration: 0.3, bounce: 0 }
const SPRING_MOMENTUM = { type: 'spring' as const, duration: 0.4, bounce: 0.2 }
const SPRING_RELAX = { type: 'spring' as const, duration: 0.16, bounce: 0 }
const DILATE = 0.19
const HANDOFF = 0.105
const FLICK = 110
const MAX_VELOCITY = 2000
const DEADZONE = 4
const SLOP = 10
const RUBBER = 0.55

const SIZES = {
  sm: { height: 28, font: 11.5, pad: 10, min: 36 },
  md: { height: 36, font: 12.5, pad: 14, min: 44 },
  lg: { height: 42, font: 13.5, pad: 18, min: 48 },
} as const

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const rubber = (over: number, dim: number): number =>
  (over * dim * RUBBER) / (dim + RUBBER * Math.abs(over))

const project = (v: number, glide: number): number => {
  const d = 1 - 0.1 * Math.pow(0.05, glide / 100)
  return ((v / 1000) * d) / (1 - d)
}

const velocityOf = (hist: ReadonlyArray<[number, number]>, now: number): number => {
  const recent = hist.filter(([t]) => now - t <= 100)
  if (recent.length < 2) return 0
  const [t0, x0] = recent[0]
  const [t1, x1] = recent[recent.length - 1]
  return t1 - t0 >= 8 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0
}

const nearestSlot = (slots: readonly SlotBounds[], x: number): number => {
  let best = 0
  for (let i = 1; i < slots.length; i++) {
    if (
      Math.abs((slots[i].l + slots[i].r) / 2 - x) <
      Math.abs((slots[best].l + slots[best].r) / 2 - x)
    ) {
      best = i
    }
  }
  return best
}

export function RubberSegment<T extends string = string>({
  items,
  value,
  defaultValue,
  onChange,
  trackColor,
  thumbColor,
  textColor,
  activeTextColor,
  size = 'md',
  radius = 999,
  inset = 3,
  equalSlots = true,
  fullWidth = false,
  stretch = 100,
  squash = 3,
  speed = 1,
  glide = 75,
  draggable = true,
  disabled = false,
  asTabs = false,
  className = '',
  'aria-label': ariaLabel = 'Segmented control',
}: RubberSegmentProps<T>) {
  const list: RubberSegmentItem<T>[] = items.map((item) =>
    typeof item === 'string' ? { value: item, label: item } : item,
  )

  const [inner, setInner] = useState<T | undefined>(
    defaultValue ?? list[0]?.value,
  )
  const isControlled = value !== undefined
  const current = isControlled ? value : inner
  const matchedIndex =
    current === null || current === undefined
      ? -1
      : list.findIndex((item) => item.value === current)
  const index = isControlled ? matchedIndex : Math.max(0, matchedIndex)
  const hasSelection = index >= 0
  const reduce = useReducedMotion()

  const trackRef = useRef<HTMLDivElement | null>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const slots = useRef<SlotBounds[]>([])
  const box = useRef<DOMRect | null>(null)
  const committed = useRef<number>(index)
  const handoff = useRef<number | undefined>(undefined)
  const drag = useRef<DragState | null>(null)
  const gen = useRef<number>(0)

  const edgeL = useMotionValue(0)
  const edgeR = useMotionValue(0)
  const innerW = useMotionValue(0)
  const thumbRadius = Math.max(0, radius - inset)
  const clipPath = useTransform(
    () =>
      `inset(0 ${Math.max(0, innerW.get() - edgeR.get())}px 0 ${Math.max(0, edgeL.get())}px round ${thumbRadius}px)`,
  )

  const t = (seconds: number) => seconds / speed

  const jumpTo = (i: number) => {
    if (i < 0) {
      window.clearTimeout(handoff.current)
      gen.current += 1
      return
    }
    const s = slots.current[i]
    if (!s) return
    window.clearTimeout(handoff.current)
    gen.current += 1
    edgeL.jump(s.l)
    edgeR.jump(s.r)
  }

  const measure = () => {
    const track = trackRef.current
    if (!track) return
    const rect = track.getBoundingClientRect()
    if (rect.width <= 0) return
    box.current = rect
    slots.current = list.map((_, i) => {
      const el = itemRefs.current[i]
      if (!el) return { l: 0, r: 0 }
      const r = el.getBoundingClientRect()
      return {
        l: r.left - rect.left - inset,
        r: r.right - rect.left - inset,
      }
    })
    innerW.set(Math.max(0, rect.width - inset * 2))
    jumpTo(committed.current)
  }

  const listKey = list.map((item) => item.value).join('|')
  useLayoutEffect(() => {
    itemRefs.current.length = list.length
    measure()
    const observer = new ResizeObserver(measure)
    if (trackRef.current) observer.observe(trackRef.current)
    if (typeof document !== 'undefined' && document.fonts) {
      void document.fonts.ready.then(measure)
    }
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey, size, inset, equalSlots, fullWidth])

  useEffect(() => {
    if (!drag.current && committed.current !== index) {
      committed.current = index
      jumpTo(index)
    }
  })

  useEffect(
    () => () => {
      window.clearTimeout(handoff.current)
      edgeL.stop()
      edgeR.stop()
    },
    [edgeL, edgeR],
  )

  const commit = (i: number) => {
    if (!list[i] || list[i].disabled) return
    committed.current = i
    if (i === index) return
    if (value === undefined) setInner(list[i].value)
    onChange?.(list[i].value, i)
  }

  const land = (
    to: number,
    v: number | null,
    flick: boolean,
    withSquash: boolean,
  ) => {
    const b = slots.current[to]
    if (!b) return
    const g = ++gen.current
    const dir =
      Math.sign((b.l + b.r) / 2 - (edgeL.get() + edgeR.get()) / 2) || 1
    const [lead, leadTo, trail, trailTo] =
      dir > 0 ? [edgeR, b.r, edgeL, b.l] : [edgeL, b.l, edgeR, b.r]
    const velocityFor = (mv: typeof edgeL) =>
      clamp(v === null ? mv.getVelocity() : v, -MAX_VELOCITY, MAX_VELOCITY)

    animate(lead, leadTo, {
      ...(flick ? SPRING_MOMENTUM : SPRING_UI),
      duration: t(flick ? 0.4 : 0.3),
      velocity: velocityFor(lead),
    })

    const trailVelocity = velocityFor(trail)
    if (!withSquash || squash <= 0) {
      animate(trail, trailTo, {
        ...SPRING_UI,
        duration: t(0.3),
        velocity: trailVelocity,
      })
      return
    }

    void animate(trail, trailTo + dir * squash, {
      ...SPRING_UI,
      duration: t(0.3),
      velocity: trailVelocity,
    }).then(() => {
      if (gen.current === g) {
        animate(trail, trailTo, { ...SPRING_RELAX, duration: t(0.16) })
      }
    })
  }

  const travel = (from: number, to: number) => {
    const a = slots.current[from]
    const b = slots.current[to]
    if (!a || !b) return
    window.clearTimeout(handoff.current)
    gen.current += 1
    if (reduce) {
      edgeL.jump(b.l)
      edgeR.jump(b.r)
      return
    }
    const u = stretch / (100 * Math.sqrt(Math.abs(to - from) || 1))
    const tween = { duration: t(DILATE), ease: EASE_OUT }
    animate(edgeL, b.l + (Math.min(a.l, b.l) - b.l) * u, tween)
    animate(edgeR, b.r + (Math.max(a.r, b.r) - b.r) * u, tween)
    handoff.current = window.setTimeout(
      () => land(to, null, false, true),
      t(HANDOFF) * 1000,
    )
  }

  const localX = (e: PointerEvent<HTMLElement>) =>
    e.clientX - (box.current ? box.current.left : 0) - inset

  const handlePointerDown = (
    e: PointerEvent<HTMLButtonElement>,
    i: number,
  ) => {
    if (disabled || list[i]?.disabled || drag.current || e.button !== 0) return
    if (!trackRef.current) return
    box.current = trackRef.current.getBoundingClientRect()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore unsupported capture
    }
    const x = localX(e)
    const canDrag = draggable && list.length > 1 && committed.current >= 0
    const onThumb = canDrag && x >= edgeL.get() && x <= edgeR.get()
    drag.current = {
      id: e.pointerId,
      x0: x,
      slot: i,
      onThumb,
      live: false,
      offset: 0,
      w: 0,
      hist: [[e.timeStamp, x]],
    }
    if (onThumb) {
      window.clearTimeout(handoff.current)
      gen.current += 1
      edgeL.stop()
      edgeR.stop()
    } else if (!reduce) {
      e.currentTarget.dataset.pressed = ''
    }
  }

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id || !d.onThumb) return
    const x = localX(e)
    d.hist.push([e.timeStamp, x])
    if (d.hist.length > 8) d.hist.shift()
    if (!d.live) {
      if (Math.abs(x - d.x0) < DEADZONE) return
      d.live = true
      d.offset = d.x0 - edgeL.get()
      d.w = edgeR.get() - edgeL.get()
      if (trackRef.current) trackRef.current.dataset.held = ''
    }
    const width = innerW.get()
    const l = x - d.offset
    const maxL = Math.max(0, width - d.w)
    if (reduce) {
      const c = clamp(l, 0, maxL)
      edgeL.set(c)
      edgeR.set(c + d.w)
    } else if (l < 0) {
      edgeL.set(0)
      edgeR.set(d.w - rubber(-l, d.w))
    } else if (l > maxL) {
      edgeR.set(width)
      edgeL.set(maxL + rubber(l - maxL, d.w))
    } else {
      edgeL.set(l)
      edgeR.set(l + d.w)
    }
  }

  const release = (): DragState | null => {
    const d = drag.current
    drag.current = null
    if (trackRef.current) delete trackRef.current.dataset.held
    if (d) {
      const el = itemRefs.current[d.slot]
      if (el) delete el.dataset.pressed
    }
    return d
  }

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    release()
    const x = localX(e)
    if (!d.live) {
      if (
        Math.abs(x - d.x0) <= SLOP &&
        d.slot !== committed.current &&
        !list[d.slot]?.disabled
      ) {
        const from = committed.current
        commit(d.slot)
        if (from < 0) {
          jumpTo(d.slot)
        } else {
          travel(from, d.slot)
        }
      } else if (d.onThumb) {
        if (reduce) jumpTo(committed.current)
        else land(committed.current, null, false, false)
      }
      return
    }
    const v = velocityOf(d.hist, e.timeStamp)
    const flick = Math.abs(v) > FLICK
    let to = nearestSlot(
      slots.current,
      (edgeL.get() + edgeR.get()) / 2 + project(v, glide),
    )
    if (flick && to === committed.current) {
      to = clamp(to + Math.sign(v), 0, list.length - 1)
    }
    if (list[to]?.disabled) {
      to = committed.current
    }
    commit(to)
    if (reduce) jumpTo(to)
    else land(to, v, flick, flick)
  }

  const handlePointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    release()
    if (!d.onThumb) return
    if (reduce) jumpTo(committed.current)
    else land(committed.current, null, false, false)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    const last = list.length - 1
    let step: -1 | 1 | null = null
    let next: number | null = null
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      step = rtl && e.key === 'ArrowRight' ? -1 : 1
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      step = rtl && e.key === 'ArrowLeft' ? 1 : -1
    } else if (e.key === 'Home') {
      next = list.findIndex((item) => !item.disabled)
      if (next < 0) next = null
    } else if (e.key === 'End') {
      for (let i = last; i >= 0; i -= 1) {
        if (!list[i]?.disabled) {
          next = i
          break
        }
      }
    }
    if (step !== null) {
      let candidate = (index < 0 ? (step > 0 ? -1 : list.length) : index) + step
      while (candidate >= 0 && candidate <= last) {
        if (!list[candidate]?.disabled) {
          next = candidate
          break
        }
        candidate += step
      }
    }
    if (next === null) return
    e.preventDefault()
    if (next === index || list[next]?.disabled) return
    commit(next)
    if (index < 0) {
      jumpTo(next)
    } else {
      travel(index, next)
    }
    itemRefs.current[next]?.focus()
  }

  const preset = SIZES[size] || SIZES.md
  const inlineStyle: CSSProperties & Record<`--${string}`, string | undefined> = {
    '--rs-radius': `${radius}px`,
    '--rs-inset': `${inset}px`,
    '--rs-thumb-radius': `${thumbRadius}px`,
    '--rs-h': `${preset.height}px`,
    '--rs-font': `${preset.font}px`,
    '--rs-pad': `${preset.pad}px`,
    '--rs-min': `${preset.min}px`,
  }
  if (trackColor) inlineStyle['--rs-track'] = trackColor
  if (thumbColor) inlineStyle['--rs-thumb'] = thumbColor
  if (textColor) inlineStyle['--rs-ink'] = textColor
  if (activeTextColor) inlineStyle['--rs-ink-active'] = activeTextColor

  const renderContent = (item: RubberSegmentItem<T>) => (
    <>
      {item.icon ? (
        <span className="rubber-segment__icon" aria-hidden="true">
          {item.icon}
        </span>
      ) : null}
      <span className="rubber-segment__label">{item.label}</span>
      {item.badge !== undefined && item.badge !== null ? (
        <span
          className="rubber-segment__badge"
          data-tone={item.badgeTone ?? 'accent'}
        >
          {item.badge}
        </span>
      ) : null}
    </>
  )

  return (
    <div
      ref={trackRef}
      role={asTabs ? 'tablist' : 'radiogroup'}
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      data-equal={equalSlots ? '' : undefined}
      data-full-width={fullWidth ? '' : undefined}
      data-draggable={
        draggable && !disabled && hasSelection && list.length > 1 ? '' : undefined
      }
      data-no-drag="true"
      className={`rubber-segment${className ? ` ${className}` : ''}`}
      style={inlineStyle}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
    >
      {list.map((item, i) => {
        const isCurrent = i === index
        const isItemDisabled = Boolean(disabled || item.disabled)
        const useSoftDisabled = isItemDisabled && Boolean(item.title) && !disabled
        return (
          <button
            key={item.value}
            id={item.id}
            ref={(el) => {
              itemRefs.current[i] = el
            }}
            type="button"
            role={asTabs ? 'tab' : 'radio'}
            aria-checked={asTabs ? undefined : isCurrent}
            aria-selected={asTabs ? isCurrent : undefined}
            aria-disabled={isItemDisabled ? 'true' : undefined}
            data-disabled={isItemDisabled ? 'true' : undefined}
            data-tooltip={useSoftDisabled ? item.title : undefined}
            title={item.title}
            tabIndex={
              isItemDisabled
                ? -1
                : isCurrent || (!hasSelection && i === 0)
                  ? 0
                  : -1
            }
            disabled={useSoftDisabled ? undefined : isItemDisabled}
            className="rubber-segment__item"
            onPointerDown={(e) => handlePointerDown(e, i)}
            onKeyDown={handleKeyDown}
            onClick={(e) => {
              if (isItemDisabled) {
                e.preventDefault()
                return
              }
              if (e.detail !== 0 || i === index) return
              commit(i)
              if (index < 0) {
                jumpTo(i)
              } else {
                travel(index, i)
              }
            }}
          >
            {renderContent(item)}
          </button>
        )
      })}
      <div
        className="rubber-segment__thumb-wrap"
        data-empty={!hasSelection ? '' : undefined}
        aria-hidden="true"
      >
        <motion.div className="rubber-segment__thumb" style={{ clipPath }}>
          {list.map((item) => (
            <span
              key={item.value}
              className="rubber-segment__item rubber-segment__copy"
            >
              {renderContent(item)}
            </span>
          ))}
        </motion.div>
      </div>
    </div>
  )
}

export default RubberSegment
