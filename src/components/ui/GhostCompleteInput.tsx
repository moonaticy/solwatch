// Inspired by DawnUI · Instruments · Ghost Complete
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react'

export interface GhostCompleteInputProps {
  id?: string
  value: string
  onChange: (nextValue: string) => void
  suggestions: readonly string[]
  placeholder?: string
  maxLength?: number
  ariaLabel?: string
  className?: string
}

interface SweepAnimationState {
  id: number
  prefix: string
  acceptedSuffix: string
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function GhostCompleteInput({
  id,
  value,
  onChange,
  suggestions,
  placeholder,
  maxLength,
  ariaLabel,
  className = '',
}: GhostCompleteInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const sweepTimerRef = useRef<number | null>(null)
  const sweepSeqRef = useRef<number>(0)

  const [isFocused, setIsFocused] = useState<boolean>(false)
  const [isComposing, setIsComposing] = useState<boolean>(false)
  const [isSuppressed, setIsSuppressed] = useState<boolean>(false)
  const [candidateIndex, setCandidateIndex] = useState<number>(0)
  const [scrollLeft, setScrollLeft] = useState<number>(0)
  const [sweepState, setSweepState] = useState<SweepAnimationState | null>(null)

  const clearSweep = () => {
    if (sweepTimerRef.current !== null) {
      window.clearTimeout(sweepTimerRef.current)
      sweepTimerRef.current = null
    }
    setSweepState(null)
  }

  useEffect(() => {
    return () => {
      if (sweepTimerRef.current !== null) {
        window.clearTimeout(sweepTimerRef.current)
      }
    }
  }, [])

  // 去重并按前缀不区分大小写匹配候选（输入为空且聚焦时允许一键 Tab 采纳首位默认候选）
  const matchedSuggestions = useMemo(() => {
    const unique: string[] = []
    const seen = new Set<string>()
    for (const raw of suggestions) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      const capped =
        typeof maxLength === 'number' ? trimmed.slice(0, maxLength) : trimmed
      const lowerKey = capped.toLowerCase()
      if (seen.has(lowerKey)) continue
      seen.add(lowerKey)
      unique.push(capped)
    }

    if (!value) {
      return unique
    }

    const lowerVal = value.toLowerCase()
    return unique.filter(
      (item) =>
        item.length > value.length && item.toLowerCase().startsWith(lowerVal),
    )
  }, [suggestions, value, maxLength])

  const safeCandidateIndex =
    matchedSuggestions.length > 0
      ? candidateIndex % matchedSuggestions.length
      : 0

  const activeSuggestion =
    isFocused &&
    !isComposing &&
    !isSuppressed &&
    !sweepState &&
    matchedSuggestions.length > 0
      ? matchedSuggestions[safeCandidateIndex]
      : null

  const ghostSuffix = activeSuggestion
    ? activeSuggestion.slice(value.length)
    : ''

  const hasMultipleCandidates = matchedSuggestions.length > 1

  const acceptSuggestion = (suggestion: string) => {
    const typedPrefix = value
    const acceptedSuffix = suggestion.slice(typedPrefix.length)

    onChange(suggestion)
    setCandidateIndex(0)
    setIsSuppressed(false)

    // 采纳后将光标稳妥定位到末尾
    window.requestAnimationFrame(() => {
      const el = inputRef.current
      if (!el) return
      const len = suggestion.length
      try {
        el.setSelectionRange(len, len)
      } catch {
        // 忽略不支持选区设置的极端环境
      }
      setScrollLeft(el.scrollLeft)
    })

    if (acceptedSuffix && !prefersReducedMotion()) {
      clearSweep()
      sweepSeqRef.current += 1
      setSweepState({
        id: sweepSeqRef.current,
        prefix: typedPrefix,
        acceptedSuffix,
      })
      sweepTimerRef.current = window.setTimeout(() => {
        sweepTimerRef.current = null
        setSweepState(null)
      }, 395)
    }
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextVal = event.target.value
    clearSweep()
    if (nextVal.length > value.length) {
      setIsSuppressed(false)
      setCandidateIndex(0)
    }
    onChange(nextVal)
    setScrollLeft(event.target.scrollLeft)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 中文输入法（IME）组词期间绝不拦截任何快捷键
    if (isComposing || event.nativeEvent.isComposing || event.keyCode === 229) {
      return
    }

    if (event.key === 'Backspace') {
      clearSweep()
      setIsSuppressed(true)
      return
    }

    if (event.key === 'Escape' && activeSuggestion) {
      event.preventDefault()
      event.stopPropagation()
      setIsSuppressed(true)
      return
    }

    if (!activeSuggestion) {
      return
    }

    const el = inputRef.current
    const isCaretAtEnd =
      el !== null &&
      el.selectionStart === value.length &&
      el.selectionEnd === value.length

    if ((event.key === 'Tab' || event.key === 'ArrowRight') && isCaretAtEnd) {
      event.preventDefault()
      acceptSuggestion(activeSuggestion)
      return
    }

    if (hasMultipleCandidates && event.key === 'ArrowDown') {
      event.preventDefault()
      setCandidateIndex((prev) => (prev + 1) % matchedSuggestions.length)
      return
    }

    if (hasMultipleCandidates && event.key === 'ArrowUp') {
      event.preventDefault()
      setCandidateIndex(
        (prev) =>
          (prev - 1 + matchedSuggestions.length) % matchedSuggestions.length,
      )
    }
  }

  const rightPaddingClass = activeSuggestion
    ? hasMultipleCandidates
      ? 'pr-[7.5rem]'
      : 'pr-[4.75rem]'
    : 'pr-3'

  return (
    <div
      className={`relative min-w-0 w-full rounded-[var(--radius-item)] bg-[var(--bg-card)] ${className}`}
    >
      {/* 镜像幽灵补全与扫色层（与真实 <input> 严格对齐字体、字号与内边距） */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-0 flex items-center overflow-hidden rounded-[var(--radius-item)] border border-transparent py-2 pl-3 text-xs font-normal leading-normal ${rightPaddingClass}`}
      >
        <span
          className="inline-block whitespace-pre"
          style={
            scrollLeft > 0
              ? { transform: `translateX(-${scrollLeft}px)` }
              : undefined
          }
        >
          {sweepState ? (
            <>
              <span className="text-[var(--text-primary)]">
                {sweepState.prefix}
              </span>
              <span key={sweepState.id} className="wf-ghost-sweep">
                {sweepState.acceptedSuffix}
              </span>
            </>
          ) : activeSuggestion && ghostSuffix ? (
            <>
              <span className="invisible">{value}</span>
              <span
                key={activeSuggestion}
                className="wf-ghost-suffix text-[var(--text-muted)]"
              >
                {ghostSuffix}
              </span>
            </>
          ) : null}
        </span>
      </div>

      {/* 真实原生 <input>（完整支持中文 IME 与标准表单语义） */}
      <input
        ref={inputRef}
        id={id}
        type="text"
        value={value}
        maxLength={maxLength}
        aria-label={ariaLabel}
        placeholder={activeSuggestion ? '' : placeholder}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
        onFocus={() => {
          setIsFocused(true)
          setIsSuppressed(false)
        }}
        onBlur={() => {
          setIsFocused(false)
          clearSweep()
        }}
        onCompositionStart={() => {
          setIsComposing(true)
          clearSweep()
        }}
        onCompositionEnd={(e) => {
          setIsComposing(false)
          setScrollLeft(e.currentTarget.scrollLeft)
        }}
        className={`relative z-10 min-w-0 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-transparent py-2 pl-3 text-xs font-normal leading-normal outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] ${rightPaddingClass} ${
          sweepState
            ? 'text-transparent caret-[var(--text-primary)]'
            : 'text-[var(--text-primary)]'
        }`}
      />

      {/* 极简动态按键提示：仅在聚焦且存在幽灵候选时显示，支持鼠标点击直接采纳 */}
      {activeSuggestion && (
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault()
          }}
          onClick={() => acceptSuggestion(activeSuggestion)}
          aria-label={`采纳建议名称：${activeSuggestion}`}
          className="absolute top-1/2 right-1.5 z-20 inline-flex -translate-y-1/2 cursor-pointer items-center gap-1 rounded-[var(--radius-chip)] border border-[var(--border-subtle)] bg-[var(--bg-card)]/92 px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] tabular-nums"
        >
          <kbd className="rounded-[var(--radius-chip)] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-1 py-0 text-[10px] font-semibold leading-tight text-[var(--text-primary)]">
            Tab
          </kbd>
          <span>接受</span>
          {hasMultipleCandidates && (
            <span className="opacity-80">
              · ↑↓ {safeCandidateIndex + 1}/{matchedSuggestions.length}
            </span>
          )}
        </button>
      )}
    </div>
  )
}
