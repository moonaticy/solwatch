import type { ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import { SlidingNumber } from '../ui/SlidingNumber'

export const BOUNTY_GRID_COLS_CLASS: Record<1 | 2 | 3, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
}

export function BountySubGridScrollArea({
  enabled,
  children,
}: {
  enabled: boolean
  children: ReactNode
}) {
  const scrollFadeRef = useScrollEdgeFade<HTMLDivElement>(enabled)
  if (!enabled) {
    return <div>{children}</div>
  }
  return (
    <div
      ref={scrollFadeRef}
      className="wf-scroll-area wf-scroll-fade min-h-0 flex-1 overflow-y-auto pr-1"
    >
      {children}
    </div>
  )
}

export interface BountyHeaderRewardSearchProps {
  id: string
  name: string
  value: string
  onChange: (nextValue: string) => void
  ariaLabel: string
  clearAriaLabel: string
  placeholder?: string
  isNarrowCard?: boolean
  /** 当搜索词非空时展示的命中赏金条数（M12.5 SlidingNumber 里程表滚数） */
  matchCount?: number
}

/**
 * 区域赏金与熔城赏金共享顶栏奖励搜索框（唯一 id/name/aria-label，零 Chrome Issues）
 */
export function BountyHeaderRewardSearch({
  id,
  name,
  value,
  onChange,
  ariaLabel,
  clearAriaLabel,
  placeholder = '筛选奖励...',
  isNarrowCard = false,
  matchCount,
}: BountyHeaderRewardSearchProps) {
  const hasQuery = value.trim().length > 0
  const showMatchCount = hasQuery && typeof matchCount === 'number'

  return (
    <div
      data-no-drag="true"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className={`relative flex h-7 items-center rounded-full border transition-colors ${
        isNarrowCard ? 'w-28 sm:w-36' : 'w-36 sm:w-48'
      } ${
        hasQuery
          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] focus-within:border-[var(--accent-border)]'
      }`}
    >
      <Search
        className={`pointer-events-none ml-2.5 h-[13px] w-[13px] shrink-0 ${
          hasQuery ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
        }`}
        aria-hidden="true"
      />
      <input
        id={id}
        name={name}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`wf-meta h-full min-w-0 flex-1 bg-transparent pl-1.5 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] ${
          showMatchCount ? 'pr-12' : 'pr-6'
        }`}
      />
      {showMatchCount && (
        <span
          aria-live="polite"
          title={`当前匹配 ${matchCount} 条赏金`}
          className="wf-micro pointer-events-none absolute right-6 inline-flex h-4 min-w-[18px] items-center justify-center rounded-full bg-[var(--bg-card)] px-1 text-[var(--accent-text)] shadow-2xs"
        >
          <SlidingNumber value={matchCount} />
        </span>
      )}
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={clearAriaLabel}
          title="清空筛选"
          className="absolute right-1 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
