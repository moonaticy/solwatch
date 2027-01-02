// Inspired by DawnUI · Instant · Chip Select
import { useRef, type MouseEvent, type ReactNode } from 'react'

export interface SelectChipProps {
  selected: boolean
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  size?: 'sm' | 'md'
  showCheckmark?: boolean
  disabled?: boolean
  title?: string
  ariaLabel?: string
  className?: string
  children: ReactNode
}

function triggerChipBounce(el: HTMLElement | null): void {
  if (!el || typeof el.animate !== 'function') return
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (prefersReducedMotion) return

  el.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(0.94)' },
      { transform: 'scale(1)' },
    ],
    { duration: 240, easing: 'ease-out' },
  )
}

export function SelectChip({
  selected,
  onClick,
  size = 'md',
  showCheckmark = true,
  disabled = false,
  title,
  ariaLabel,
  className = '',
  children,
}: SelectChipProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) return
    triggerChipBounce(buttonRef.current)
    onClick?.(event)
  }

  const sizeClass =
    size === 'sm'
      ? 'h-7 px-3 text-xs font-semibold leading-none'
      : 'h-8 px-3.5 text-[13px] font-semibold leading-none'

  return (
    <button
      ref={buttonRef}
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      aria-label={ariaLabel}
      title={title}
      data-size={size}
      onClick={handleClick}
      className={`wf-select-chip ${sizeClass} ${className}`}
    >
      {showCheckmark && (
        <span className="wf-select-chip-check" aria-hidden="true">
          <svg
            viewBox="0 0 12 12"
            fill="none"
            className={
              size === 'sm' ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'
            }
            aria-hidden="true"
          >
            <path
              d="M2.25 6.2L4.85 8.8L9.75 3.4"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
      <span className="inline-flex items-center gap-1">{children}</span>
    </button>
  )
}
