import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'

import './AnimatedList.css'

const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect

export type AnimatedListAnimation = 'pop' | 'slide' | 'fade' | 'none'

export interface AnimatedListProps<T> {
  items: readonly T[]
  getItemKey?: (item: T, index: number) => string | number
  onItemSelect?: (item: T, index: number) => void
  renderItem: (item: T, index: number, isSelected: boolean) => ReactNode
  initialSelectedIndex?: number
  selectOnHover?: boolean
  clearOnLeave?: boolean
  enableArrowNavigation?: boolean
  loop?: boolean
  animation?: AnimatedListAnimation
  animateOnce?: boolean
  stagger?: number
  showGradients?: boolean
  fadeSize?: number
  displayScrollbar?: boolean
  frame?: boolean
  showRim?: boolean
  unstyledItems?: boolean
  columns?: 1 | 2
  fillHeight?: boolean
  accentColor?: string
  radius?: number
  gap?: number
  width?: number | string
  maxHeight?: number | string
  ariaLabel?: string
  className?: string
  viewportClassName?: string
  itemClassName?: string | ((item: T, index: number, isSelected: boolean) => string)
  style?: CSSProperties
}

const HIDDEN: Record<
  Exclude<AnimatedListAnimation, 'none'>,
  { above: string; below: string }
> = {
  pop: {
    above: 'translate3d(0, -12px, 0) scale(0.88)',
    below: 'translate3d(0, 12px, 0) scale(0.88)',
  },
  slide: {
    above: 'translate3d(0, -24px, 0) scale(0.98)',
    below: 'translate3d(0, 24px, 0) scale(0.98)',
  },
  fade: {
    above: 'translate3d(0, -4px, 0)',
    below: 'translate3d(0, 4px, 0)',
  },
}

const SPRING =
  'linear(0, 0.0603, 0.2033, 0.3821, 0.5633, 0.7258, 0.8584, 0.9574, 1.0242, 1.0634, 1.0809, 1.0828, 1.0747, 1.0613, 1.046, 1.0313, 1.0186, 1.0085, 1.0012, 0.9965, 0.994, 0.9931, 0.9933, 0.9941, 0.9953, 0.9966, 0.9978, 0.9988, 1)'

const smootherstep = (t: number): number =>
  t * t * t * (t * (t * 6 - 15) + 10)

const FADE_MASK = (() => {
  const steps = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]
  const top = steps.map(
    (t) =>
      `rgba(0, 0, 0, ${smootherstep(t).toFixed(3)}) calc(var(--al-fade-top) * ${t})`,
  )
  const bottom = [...steps]
    .reverse()
    .map(
      (t) =>
        `rgba(0, 0, 0, ${smootherstep(t).toFixed(3)}) calc(100% - var(--al-fade-bottom) * ${t})`,
    )
  return `linear-gradient(to bottom, ${[...top, ...bottom].join(', ')})`
})()

const toCssSize = (value: number | string | undefined): string | undefined =>
  value === undefined ? undefined : typeof value === 'number' ? `${value}px` : value

interface EngineApi {
  place: (snap: boolean) => void
  syncRing: () => void
  updateFades: () => void
  sync: () => void
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(
    target.closest(
      'button, a, input, select, textarea, label, [role="switch"], [role="button"]',
    ),
  )
}

export function AnimatedList<T>({
  items,
  getItemKey,
  onItemSelect,
  renderItem,
  initialSelectedIndex = -1,
  selectOnHover = true,
  clearOnLeave = false,
  enableArrowNavigation = true,
  loop = false,
  animation = 'pop',
  animateOnce = false,
  stagger = 0.04,
  showGradients = true,
  fadeSize = 36,
  displayScrollbar = false,
  frame = false,
  showRim = false,
  unstyledItems = false,
  columns = 1,
  fillHeight = false,
  accentColor,
  radius = 12,
  gap = 8,
  width = '100%',
  maxHeight,
  ariaLabel,
  className = '',
  viewportClassName = '',
  itemClassName = '',
  style,
}: AnimatedListProps<T>) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const indicatorRef = useRef<HTMLSpanElement | null>(null)
  const ringRef = useRef<HTMLSpanElement | null>(null)
  const itemRefs = useRef<Array<HTMLDivElement | null>>([])
  const engineRef = useRef<EngineApi | null>(null)
  const keyboardRef = useRef(false)
  const navigatingRef = useRef(false)
  const [selected, setSelected] = useState<number>(initialSelectedIndex)
  const baseId = useId()

  const showRing = columns === 1

  const settingsRef = useRef({
    items,
    onItemSelect,
    selected,
    selectOnHover,
    enableArrowNavigation,
    loop,
    animation,
    animateOnce,
    stagger,
    showGradients,
    fadeSize,
    showRing,
    clearOnLeave,
  })
  settingsRef.current = {
    items,
    onItemSelect,
    selected,
    selectOnHover,
    enableArrowNavigation,
    loop,
    animation,
    animateOnce,
    stagger,
    showGradients,
    fadeSize,
    showRing,
    clearOnLeave,
  }

  useEffect(() => {
    if (selected >= items.length) {
      setSelected(-1)
    }
  }, [items.length, selected])

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current
    const viewport = viewportRef.current
    const track = trackRef.current
    const indicator = indicatorRef.current
    const ring = ringRef.current
    if (!root || !viewport || !track || !indicator || !ring) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const springEase = CSS.supports?.('transition-timing-function', 'linear(0, 1)')
      ? SPRING
      : 'cubic-bezier(0.34, 1.4, 0.64, 1)'
    const transition = `transform 580ms ${springEase}, opacity 280ms cubic-bezier(0.22, 1, 0.36, 1)`
    const motionState = {
      y: 0,
      h: 0,
      vy: 0,
      vh: 0,
      ty: 0,
      th: 0,
      ready: false,
    }
    const fades = { top: '', bottom: '' }
    let current: AnimatedListAnimation | null = null
    let entered = false
    let engaged = false
    let pointer: [number, number] = [0, 0]
    let raf = 0
    let last = 0

    const mode = (): AnimatedListAnimation => {
      const chosen = settingsRef.current.animation
      if (chosen === 'none' || !(chosen in HIDDEN)) return 'none'
      return reduced ? 'fade' : chosen
    }

    const applyPose = (element: HTMLElement, state: 'in' | 'above' | 'below') => {
      element.dataset.state = state
      const pose =
        current && current !== 'none' && state !== 'in'
          ? HIDDEN[current][state]
          : ''
      element.style.transform = pose
      element.style.opacity = pose ? '0' : ''
    }

    const syncRing = () => {
      const s = settingsRef.current
      if (!s.showRing) return
      const item = itemRefs.current[s.selected]
      if (!item) return
      const state = (item.dataset.state as 'in' | 'above' | 'below') || 'in'
      if (state === ring.dataset.state) return
      ring.style.transitionDelay = item.style.transitionDelay
      applyPose(ring, state)
    }

    const writeIndicator = (snapped = false) => {
      const y = snapped ? Math.round(motionState.y) : motionState.y
      const h = snapped ? Math.round(motionState.h) : motionState.h
      indicator.style.transform = `translate3d(0, ${snapped ? y : y.toFixed(2)}px, 0)`
      indicator.style.height = `${snapped ? h : h.toFixed(2)}px`
    }

    const stepFrame = (now: number) => {
      raf = 0
      const dt = Math.min(0.05, (now - last) / 1000 || 0)
      last = now
      const omega = 30
      const zeta = 0.78
      const steps = Math.max(1, Math.ceil(dt / (1 / 240)))
      const h = dt / steps
      for (let i = 0; i < steps; i++) {
        motionState.vy +=
          (omega * omega * (motionState.ty - motionState.y) -
            2 * zeta * omega * motionState.vy) *
          h
        motionState.vh +=
          (omega * omega * (motionState.th - motionState.h) -
            2 * zeta * omega * motionState.vh) *
          h
        motionState.y += motionState.vy * h
        motionState.h += motionState.vh * h
      }
      const moving =
        Math.abs(motionState.ty - motionState.y) > 0.05 ||
        Math.abs(motionState.th - motionState.h) > 0.05 ||
        Math.abs(motionState.vy) + Math.abs(motionState.vh) > 0.5
      if (!moving) {
        motionState.y = motionState.ty
        motionState.h = motionState.th
        motionState.vy = 0
        motionState.vh = 0
      }
      writeIndicator(!moving)
      if (moving) raf = requestAnimationFrame(stepFrame)
    }

    const place = (snap: boolean) => {
      const s = settingsRef.current
      const item = s.showRing ? itemRefs.current[s.selected] : null
      if (!item) {
        indicator.style.opacity = '0'
        motionState.ready = false
        return
      }
      indicator.style.opacity = '1'
      motionState.ty = item.offsetTop
      motionState.th = item.offsetHeight
      if (snap || reduced || !motionState.ready) {
        motionState.y = motionState.ty
        motionState.h = motionState.th
        motionState.vy = 0
        motionState.vh = 0
        motionState.ready = true
        writeIndicator(true)
        return
      }
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(stepFrame)
      }
    }

    const updateFades = () => {
      const s = settingsRef.current
      const span = Math.max(1, s.fadeSize)
      const { scrollTop, scrollHeight, clientHeight } = viewport
      const hasOverflow = scrollHeight - clientHeight > 2
      const top =
        s.showGradients && hasOverflow
          ? Math.min(span, Math.max(0, scrollTop))
          : 0
      const bottom =
        s.showGradients && hasOverflow
          ? Math.min(span, Math.max(0, scrollHeight - clientHeight - scrollTop))
          : 0
      const nextTop = `${top.toFixed(1)}px`
      const nextBottom = `${bottom.toFixed(1)}px`
      if (nextTop !== fades.top) {
        fades.top = nextTop
        viewport.style.setProperty('--al-fade-top', nextTop)
      }
      if (nextBottom !== fades.bottom) {
        fades.bottom = nextBottom
        viewport.style.setProperty('--al-fade-bottom', nextBottom)
      }
    }

    const reveal = (entrance: boolean) => {
      if (!entered) return
      const s = settingsRef.current
      let order = 0
      itemRefs.current.forEach((item) => {
        if (!item) return
        if (item.dataset.state === 'in') return
        const delay =
          entrance && current !== 'none'
            ? (Math.min(order++, 10) * Math.max(0, s.stagger)).toFixed(3)
            : ''
        item.style.transitionDelay = delay ? `${delay}s, ${delay}s` : ''
        item.dataset.seen = 'true'
        applyPose(item, 'in')
      })
      syncRing()
    }

    const sync = () => {
      const s = settingsRef.current
      itemRefs.current.length = s.items.length
      const mountedItems = itemRefs.current.filter(
        (el): el is HTMLDivElement => el !== null,
      )
      const next = mode()
      const changed = next !== current
      const restyle = changed
        ? mountedItems
        : mountedItems.filter((item) => !item.dataset.state)
      current = next
      if (current === 'none') entered = true
      if (restyle.length) {
        const elements: HTMLElement[] = changed ? [...restyle, ring] : restyle
        for (const element of elements) element.style.transition = 'none'
        for (const item of restyle) {
          const existing = item.dataset.state as 'in' | 'above' | 'below' | undefined
          applyPose(item, current === 'none' ? 'in' : existing || 'below')
        }
        if (changed) {
          const selState =
            (itemRefs.current[s.selected]?.dataset.state as
              | 'in'
              | 'above'
              | 'below'
              | undefined) || 'in'
          applyPose(ring, selState)
        }
        void root.offsetHeight
        for (const element of elements) element.style.transition = transition
      }
      reveal(restyle.length > 0)
      updateFades()
    }

    sync()

    let fallbackTimer = 0
    const triggerEnter = () => {
      if (entered) return
      entered = true
      if (fallbackTimer) {
        window.clearTimeout(fallbackTimer)
        fallbackTimer = 0
      }
      gate?.disconnect()
      reveal(true)
    }

    const gate =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            (entries) => {
              if (!entries.some((entry) => entry.isIntersecting)) return
              triggerEnter()
            },
            { rootMargin: '240px 0px 240px 0px', threshold: 0 },
          )

    if (!entered) {
      const rect = root.getBoundingClientRect()
      const nearViewport =
        rect.height > 0 &&
        rect.top < window.innerHeight + 240 &&
        rect.bottom > -240
      if (!gate || nearViewport) {
        triggerEnter()
      } else {
        gate.observe(root)
        // 安全兜底：防止长页底部的列表在未滚动或整页截图时永久停留在 opacity: 0
        fallbackTimer = window.setTimeout(triggerEnter, 260)
      }
    }

    const resizeObserver = new ResizeObserver(() => {
      place(true)
      updateFades()
    })
    resizeObserver.observe(viewport)
    resizeObserver.observe(track)

    const onScroll = () => {
      updateFades()
    }

    const onKey = (event: KeyboardEvent) => {
      const s = settingsRef.current
      if (!s.enableArrowNavigation || event.defaultPrevented) return
      if (event.altKey || event.ctrlKey || event.metaKey) return
      const active = document.activeElement
      const focused = active === viewport
      const idle =
        !active || active === document.body || active === document.documentElement
      if (!focused && !(engaged && idle)) return
      const count = s.items.length
      if (!count) return
      const index = s.selected
      let next: number | null = null
      if (event.key === 'ArrowDown') next = index < 0 ? 0 : index + 1
      else if (event.key === 'ArrowUp') next = index < 0 ? count - 1 : index - 1
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = count - 1
      else if (
        (event.key === 'Enter' || (focused && event.key === ' ')) &&
        index >= 0 &&
        index < count
      ) {
        if (s.onItemSelect) {
          event.preventDefault()
          s.onItemSelect(s.items[index], index)
        }
        return
      }
      if (next === null) return
      event.preventDefault()
      next = s.loop
        ? (next + count) % count
        : Math.min(count - 1, Math.max(0, next))
      keyboardRef.current = true
      navigatingRef.current = true
      setSelected(next)
    }

    const onPointerMove = (event: PointerEvent) => {
      const moved = event.clientX !== pointer[0] || event.clientY !== pointer[1]
      pointer = [event.clientX, event.clientY]
      if (!navigatingRef.current || !moved) return
      navigatingRef.current = false
      const item =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('[data-index]')
          : null
      if (item && root.contains(item) && settingsRef.current.selectOnHover) {
        setSelected(Number(item.dataset.index))
      }
    }

    const onEnter = () => {
      engaged = true
    }
    const onLeave = () => {
      engaged = false
      if (settingsRef.current.clearOnLeave) {
        setSelected(-1)
      }
    }

    viewport.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', onLeave)
    root.addEventListener('pointerenter', onEnter)
    root.addEventListener('pointerleave', onLeave)
    root.addEventListener('pointermove', onPointerMove)

    updateFades()
    place(true)
    syncRing()

    engineRef.current = { place, syncRing, updateFades, sync }

    return () => {
      cancelAnimationFrame(raf)
      if (fallbackTimer) window.clearTimeout(fallbackTimer)
      gate?.disconnect()
      resizeObserver.disconnect()
      viewport.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onLeave)
      root.removeEventListener('pointerenter', onEnter)
      root.removeEventListener('pointerleave', onLeave)
      root.removeEventListener('pointermove', onPointerMove)
      engineRef.current = null
    }
  }, [])

  useIsomorphicLayoutEffect(() => {
    engineRef.current?.sync()
  }, [items, animation, columns])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    engine.place(false)
    engine.syncRing()
    if (!keyboardRef.current) return
    keyboardRef.current = false
    const viewport = viewportRef.current
    const track = trackRef.current
    const item = itemRefs.current[selected]
    if (!viewport || !track || !item) return
    const top = track.offsetTop + item.offsetTop
    const bottom = top + item.offsetHeight
    const room = Math.max(0, (viewport.clientHeight - item.offsetHeight) / 2)
    const margin = Math.min(showGradients ? Math.max(12, fadeSize) : 12, room)
    if (top < viewport.scrollTop + margin) {
      viewport.scrollTo({ top: Math.max(0, top - margin), behavior: 'smooth' })
    } else if (bottom > viewport.scrollTop + viewport.clientHeight - margin) {
      viewport.scrollTo({
        top: bottom - viewport.clientHeight + margin,
        behavior: 'smooth',
      })
    }
  }, [selected, fadeSize, showGradients, columns])

  useEffect(() => {
    engineRef.current?.updateFades()
  }, [showGradients, fadeSize, maxHeight, gap, columns])

  const hover = (index: number) => {
    if (!navigatingRef.current) setSelected(index)
  }

  const choose = (
    event: MouseEvent<HTMLDivElement>,
    item: T,
    index: number,
  ) => {
    if (isInteractiveTarget(event.target)) return
    setSelected(index)
    onItemSelect?.(item, index)
  }

  const rootStyle: CSSProperties & Record<`--${string}`, string | undefined> = {
    '--al-radius': `${Math.max(0, radius)}px`,
    '--al-gap': `${Math.max(0, gap)}px`,
    '--al-width': toCssSize(width),
    ...(accentColor
      ? {
          '--al-accent': accentColor,
          '--al-ring': `color-mix(in srgb, ${accentColor} 44%, transparent)`,
          '--al-ring-fill': `color-mix(in srgb, ${accentColor} 8%, transparent)`,
        }
      : {}),
    ...style,
  }

  return (
    <div
      ref={rootRef}
      className={`animated-list${frame ? ' animated-list--framed' : ''}${
        fillHeight ? ' animated-list--fill' : ''
      } ${className}`.trim()}
      data-animated={animation !== 'none' ? '' : undefined}
      style={rootStyle}
    >
      <div
        ref={viewportRef}
        className={`animated-list__viewport${
          displayScrollbar ? '' : ' animated-list__viewport--bare'
        }${
          !fillHeight && maxHeight === undefined
            ? ' animated-list__viewport--unbounded'
            : ''
        } ${viewportClassName}`.trim()}
        role={onItemSelect ? 'listbox' : 'list'}
        aria-label={ariaLabel}
        tabIndex={enableArrowNavigation ? 0 : undefined}
        aria-activedescendant={
          onItemSelect && selected >= 0 && selected < items.length
            ? `${baseId}-${selected}`
            : undefined
        }
        style={{
          maxHeight: fillHeight ? undefined : toCssSize(maxHeight),
          maskImage: showGradients ? FADE_MASK : undefined,
          WebkitMaskImage: showGradients ? FADE_MASK : undefined,
        }}
      >
        <div
          ref={trackRef}
          className={`animated-list__track${
            columns === 2 ? ' animated-list__track--cols-2' : ''
          }`}
        >
          {items.map((item, index) => {
            const isSelected = index === selected
            const resolvedItemClass =
              typeof itemClassName === 'function'
                ? itemClassName(item, index, isSelected)
                : itemClassName
            const key = getItemKey ? getItemKey(item, index) : index

            return (
              <div
                key={key}
                ref={(element) => {
                  itemRefs.current[index] = element
                }}
                id={`${baseId}-${index}`}
                className={`animated-list__item${
                  unstyledItems ? ' animated-list__item--unstyled' : ''
                }${!onItemSelect ? ' animated-list__item--static' : ''} ${resolvedItemClass}`.trim()}
                role={onItemSelect ? 'option' : 'listitem'}
                aria-selected={onItemSelect ? isSelected : undefined}
                data-index={index}
                data-selected={isSelected ? '' : undefined}
                onPointerEnter={selectOnHover ? () => hover(index) : undefined}
                onClick={
                  onItemSelect ? (e) => choose(e, item, index) : undefined
                }
              >
                {renderItem(item, index, isSelected)}
                {showRim && (
                  <span className="animated-list__rim" aria-hidden="true" />
                )}
              </div>
            )
          })}
          <span
            ref={indicatorRef}
            className="animated-list__indicator"
            aria-hidden="true"
          >
            <span ref={ringRef} className="animated-list__ring" />
          </span>
        </div>
      </div>
      {frame && (
        <span className="animated-list__frame-rim" aria-hidden="true" />
      )}
    </div>
  )
}

export default AnimatedList
