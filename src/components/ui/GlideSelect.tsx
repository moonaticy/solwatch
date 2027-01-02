import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { Check, ChevronDown } from 'lucide-react'

import './GlideSelect.css'

export interface GlideSelectOption<T extends string = string> {
  value: T
  label: ReactNode
  textValue?: string
  tag?: ReactNode
}

export interface GlideSelectProps<T extends string = string> {
  id?: string
  options: ReadonlyArray<T | GlideSelectOption<T>>
  value?: T
  defaultValue?: T
  onChange?: (value: T, option: GlideSelectOption<T>) => void
  placeholder?: string
  showTags?: boolean
  accentColor?: string
  surfaceColor?: string
  highlightColor?: string
  textColor?: string
  size?: 'sm' | 'md' | 'lg'
  radius?: number
  menuWidth?: number
  fullWidth?: boolean
  maxMenuHeight?: number
  placement?: 'bottom' | 'top'
  align?: 'left' | 'right'
  popDuration?: number
  glideDuration?: number
  rememberPosition?: boolean
  disabled?: boolean
  ariaLabel?: string
  className?: string
}

const SIZES = {
  sm: { chip: 32, row: 28, font: 12 },
  md: { chip: 36, row: 32, font: 12.5 },
  lg: { chip: 42, row: 38, font: 13.5 },
} as const

const GAP = 1
const MENU_GAP = 6

function norm<T extends string>(o: T | GlideSelectOption<T>): GlideSelectOption<T> {
  return typeof o === 'string' ? { value: o, label: o } : o
}

function textOf<T extends string>(it: GlideSelectOption<T>): string {
  if (it.textValue) return it.textValue
  return typeof it.label === 'string' ? it.label : it.value
}

function typeaheadIndex<T extends string>(
  items: readonly GlideSelectOption<T>[],
  from: number,
  ch: string,
): number {
  const c = ch.toLowerCase()
  const n = items.length
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n
    if (textOf(items[i]).toLowerCase().startsWith(c)) return i
  }
  return from
}

function findScrollBoundary(el: HTMLElement): { top: number; bottom: number } {
  let parent = el.parentElement
  while (
    parent &&
    parent !== document.body &&
    parent !== document.documentElement
  ) {
    const overflowY = window.getComputedStyle(parent).overflowY
    if (
      overflowY === 'auto' ||
      overflowY === 'scroll' ||
      overflowY === 'hidden' ||
      overflowY === 'clip'
    ) {
      const rect = parent.getBoundingClientRect()
      return {
        top: Math.max(0, rect.top),
        bottom: Math.min(window.innerHeight, rect.bottom),
      }
    }
    parent = parent.parentElement
  }
  return { top: 0, bottom: window.innerHeight }
}

export function GlideSelect<T extends string = string>({
  id: triggerId,
  options,
  value,
  defaultValue,
  onChange,
  placeholder = '请选择…',
  showTags = true,
  accentColor,
  surfaceColor,
  highlightColor,
  textColor,
  size = 'md',
  radius = 8,
  menuWidth = 184,
  fullWidth = false,
  maxMenuHeight = 260,
  placement = 'bottom',
  align = 'left',
  popDuration = 180,
  glideDuration = 220,
  rememberPosition = true,
  disabled = false,
  ariaLabel = 'Select',
  className = '',
}: GlideSelectProps<T>) {
  const items = options.map(norm)
  const [inner, setInner] = useState<string>(defaultValue ?? '')
  const current = value ?? inner
  const selected = items.findIndex((it) => it.value === current)
  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>('closed')
  const [active, setActive] = useState<number | null>(null)
  const [side, setSide] = useState<'bottom' | 'top'>(placement)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const pillRef = useRef<HTMLSpanElement | null>(null)
  const instant = useRef(false)
  const closeTimer = useRef<number | undefined>(undefined)
  const scrub = useRef<{ id: number; top: number } | null>(null)
  const id = useId()

  const S = SIZES[size] ?? SIZES.md
  const step = S.row + GAP
  const popOut = Math.round((popDuration * 2) / 3)

  useLayoutEffect(() => {
    if (phase !== 'open') return
    const el = menuRef.current
    const root = rootRef.current
    if (!el || !root) return
    const r = root.getBoundingClientRect()
    const boundary = findScrollBoundary(root)
    const need = el.offsetHeight + MENU_GAP
    setSide(
      placement === 'bottom' &&
        r.bottom + need > boundary.bottom &&
        r.top - boundary.top > boundary.bottom - r.bottom
        ? 'top'
        : placement === 'top' && r.top - need < boundary.top
          ? 'bottom'
          : placement,
    )
    el.style.transitionDuration = instant.current ? '0ms' : ''
    el.dataset.state = 'closed'
    void el.offsetHeight
    el.dataset.state = 'open'
    const p = pillRef.current
    if (p) {
      p.style.transition = 'none'
      p.style.transform = `translateY(${Math.max(0, selected) * step}px)`
      p.style.opacity = '0'
      void p.offsetHeight
      p.style.transition = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  useLayoutEffect(() => {
    const p = pillRef.current
    if (!p || phase !== 'open') return
    if (active === null) {
      p.style.opacity = '0'
      return
    }
    const jump = instant.current || p.style.opacity !== '1'
    p.style.transitionDuration = jump ? '0ms, 0ms, 150ms' : ''
    p.style.transform = `translateY(${active * step}px)`
    p.style.opacity = '1'
    instant.current = false
  }, [active, phase, step])

  const open = (viaKey: boolean) => {
    if (disabled || !items.length) return
    window.clearTimeout(closeTimer.current)
    instant.current = viaKey
    setActive(selected >= 0 ? selected : viaKey ? 0 : null)
    setPhase('open')
  }

  const close = (mode: 'instant' | 'pop') => {
    setActive(null)
    window.clearTimeout(closeTimer.current)
    const el = menuRef.current
    if (mode === 'instant' || !el) {
      setPhase('closed')
      return
    }
    el.style.transitionDuration = ''
    el.dataset.state = 'closed'
    setPhase('closing')
    closeTimer.current = window.setTimeout(
      () => setPhase('closed'),
      popOut + 20,
    )
  }

  const pick = (i: number, viaKey: boolean) => {
    const it = items[i]
    if (!it) {
      close('instant')
      return
    }
    if (it.value !== current) {
      if (value === undefined) setInner(it.value)
      onChange?.(it.value, it)
      if (!viaKey && rootRef.current) rootRef.current.dataset.swap = ''
    }
    close(viaKey ? 'instant' : 'pop')
    triggerRef.current?.focus({ preventScroll: true })
  }

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const k = e.key
    const n = items.length
    const cur = active ?? Math.max(0, selected)
    if (phase !== 'open') {
      if (k === 'Enter' || k === ' ' || k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault()
        open(true)
      }
      return
    }
    const go = (i: number) => {
      e.preventDefault()
      instant.current = true
      setActive(Math.min(n - 1, Math.max(0, i)))
    }
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      go(active === null ? cur : cur + (k === 'ArrowDown' ? 1 : -1))
    } else if (k === 'Home' || k === 'End') {
      go(k === 'Home' ? 0 : n - 1)
    } else if (k === 'Enter' || k === ' ') {
      e.preventDefault()
      pick(cur, true)
    } else if (k === 'Escape' || k === 'Tab') {
      if (k === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
      }
      close('instant')
    } else if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      go(typeaheadIndex(items, cur, k))
    }
  }

  useEffect(() => {
    if (phase === 'closed') return undefined
    const onDown = (e: globalThis.PointerEvent) => {
      if (
        rootRef.current &&
        e.target instanceof Node &&
        !rootRef.current.contains(e.target)
      ) {
        close('pop')
      }
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  useEffect(() => {
    if (disabled && phase !== 'closed') close('instant')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled])

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  const rowAt = (y: number): number | null => {
    const s = scrub.current
    if (!s) return null
    const scrollOffset = listRef.current?.scrollTop ?? 0
    const i = Math.floor((y - s.top + scrollOffset) / step)
    return i >= 0 && i < items.length ? i : null
  }

  const onListDown = (e: PointerEvent<HTMLDivElement>) => {
    if (scrub.current || e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
    scrub.current = {
      id: e.pointerId,
      top: e.currentTarget.getBoundingClientRect().top,
    }
    instant.current = true
    setActive(rowAt(e.clientY))
  }

  const onListMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!scrub.current || scrub.current.id !== e.pointerId) return
    const i = rowAt(e.clientY)
    if (i !== active) setActive(i)
  }

  const onListUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!scrub.current || scrub.current.id !== e.pointerId) return
    const i = e.type === 'pointerup' ? rowAt(e.clientY) : null
    scrub.current = null
    if (i !== null) pick(i, false)
    else if (!rememberPosition) setActive(null)
  }

  const onListOver = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || scrub.current) return
    const row =
      e.target instanceof Element
        ? e.target.closest<HTMLElement>('[data-index]')
        : null
    if (!row) return
    const i = Number(row.dataset.index)
    if (i !== active) setActive(i)
  }

  const origin = `${side === 'bottom' ? 'top' : 'bottom'} ${align}`
  const inlineStyle: CSSProperties & Record<`--${string}`, string | undefined> = {
    '--gs-radius': `${radius}px`,
    '--gs-inner-radius': 'var(--radius-item, 8px)',
    '--gs-chip': `${S.chip}px`,
    '--gs-row': `${S.row}px`,
    '--gs-font': `${S.font}px`,
    '--gs-menu-w': `${menuWidth}px`,
    '--gs-pop': `${popDuration}ms`,
    '--gs-pop-out': `${popOut}ms`,
    '--gs-glide': `${glideDuration}ms`,
    '--gs-origin': origin,
  }
  if (accentColor) inlineStyle['--gs-accent'] = accentColor
  if (surfaceColor) inlineStyle['--gs-surface'] = surfaceColor
  if (highlightColor) inlineStyle['--gs-highlight'] = highlightColor
  if (textColor) inlineStyle['--gs-text'] = textColor

  return (
    <div
      ref={rootRef}
      className={`glide-select${className ? ` ${className}` : ''}`}
      data-size={size}
      data-full-width={fullWidth ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      data-no-drag="true"
      style={inlineStyle}
      onAnimationEnd={(e) => {
        if (e.animationName === 'gs-swap' && rootRef.current) {
          delete rootRef.current.dataset.swap
        }
      }}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={phase === 'open'}
        aria-controls={`${id}-list`}
        aria-activedescendant={active !== null ? `${id}-${active}` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        className="glide-select__trigger"
        onPointerDown={(e) => {
          if (e.button !== 0 || disabled) return
          e.currentTarget.focus({ preventScroll: true })
          if (phase === 'open') close('pop')
          else open(false)
        }}
        onClick={(e) => {
          if (e.detail !== 0) return
          if (phase === 'open') close('instant')
          else open(true)
        }}
        onKeyDown={onTriggerKey}
      >
        <span
          className="glide-select__label"
          key={current}
          data-empty={selected < 0 ? '' : undefined}
        >
          {selected >= 0 ? items[selected].label : placeholder}
        </span>
        <span className="glide-select__chevron" aria-hidden="true">
          <ChevronDown className="h-3.5 w-3.5" strokeWidth={2.1} />
        </span>
      </button>

      {phase !== 'closed' ? (
        <div
          ref={menuRef}
          className="glide-select__menu"
          data-state="open"
          data-side={side}
          data-align={align}
        >
          <div
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-label={ariaLabel}
            className="glide-select__list wf-scroll-area"
            data-live={active !== null ? '' : undefined}
            style={{ maxHeight: `${maxMenuHeight}px` }}
            onPointerOver={onListOver}
            onPointerLeave={() => {
              if (!scrub.current && !rememberPosition) setActive(null)
            }}
            onPointerDown={onListDown}
            onPointerMove={onListMove}
            onPointerUp={onListUp}
            onPointerCancel={onListUp}
            onLostPointerCapture={onListUp}
          >
            <span ref={pillRef} className="glide-select__pill" aria-hidden="true" />
            {items.map((it, i) => (
              <div
                key={it.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === selected}
                onClick={(e) => {
                  if (e.detail === 0) pick(i, true)
                }}
                data-index={i}
                className="glide-select__option"
              >
                <span className="glide-select__name">{it.label}</span>
                {showTags && it.tag ? (
                  <span className="glide-select__tag">{it.tag}</span>
                ) : null}
                <span
                  className="glide-select__check"
                  data-on={i === selected ? '' : undefined}
                  aria-hidden="true"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default GlideSelect
