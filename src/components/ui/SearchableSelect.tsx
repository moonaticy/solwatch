import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Check, ChevronDown, X } from 'lucide-react'

import './GlideSelect.css'

export interface SearchableSelectOption {
  value: string
  label: string
  /** 可选附加检索关键词（如英文名、别名），忽略大小写匹配 */
  keywords?: string
  /** 可选分组标题 */
  group?: string
}

export interface SearchableSelectProps {
  id?: string
  value: string
  options: readonly SearchableSelectOption[]
  onChange: (nextValue: string) => void
  size?: 'sm' | 'md'
  /** 紧凑胶囊按钮触发器模式：触发器宽度自适应内容并与弹出菜单宽度完全解耦 */
  compact?: boolean
  /** 紧凑模式下是否呈现激活强调态（例如已选中非默认筛选项） */
  active?: boolean
  /** 可选覆盖触发器展示文案（不影响弹出面板内选项文案） */
  triggerLabel?: string
  /** 弹出面板水平对齐方式（end 贴右对齐，防止贴近卡片右缘时溢出） */
  popoverAlign?: 'start' | 'end'
  /** 弹出面板附加样式类（如 min-w-[168px] 解耦面板宽度） */
  popoverClassName?: string
  placeholder?: string
  disabled?: boolean
  ariaLabel?: string
  emptyText?: string
  className?: string
}

function eventTouchesElement(
  event: Event,
  element: HTMLElement | null,
): boolean {
  if (!element) return false
  if (typeof event.composedPath === 'function') {
    if (event.composedPath().includes(element)) return true
  }
  const target = event.target
  return target instanceof Node ? element.contains(target) : false
}

function renderHighlightedLabel(label: string, query: string): ReactNode {
  const trimmed = query.trim()
  if (!trimmed) return label

  const lowerLabel = label.toLowerCase()
  const lowerQuery = trimmed.toLowerCase()
  const idx = lowerLabel.indexOf(lowerQuery)
  if (idx < 0) return label

  const before = label.slice(0, idx)
  const matched = label.slice(idx, idx + trimmed.length)
  const after = label.slice(idx + trimmed.length)

  return (
    <>
      {before}
      <span className="font-semibold text-[var(--accent-text)]">{matched}</span>
      {after}
    </>
  )
}

function findScrollBoundary(el: HTMLElement): { top: number; bottom: number } {
  let parent = el.parentElement
  while (
    parent &&
    parent !== document.body &&
    parent !== document.documentElement
  ) {
    const style = window.getComputedStyle(parent)
    const overflowY = style.overflowY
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

const POP_CLOSE_MS = 135

export function SearchableSelect({
  id,
  value,
  options,
  onChange,
  size = 'md',
  compact = false,
  active = false,
  triggerLabel,
  popoverAlign = 'start',
  popoverClassName = '',
  placeholder = '请选择',
  disabled = false,
  ariaLabel,
  emptyText = '无匹配选项',
  className = '',
}: SearchableSelectProps) {
  const listboxId = useId()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const pillRef = useRef<HTMLSpanElement | null>(null)
  const optionRefs = useRef<Map<number, HTMLButtonElement>>(new Map())
  const closeTimerRef = useRef<number | undefined>(undefined)
  const pillInstantRef = useRef<boolean>(true)

  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>('closed')
  const [query, setQuery] = useState<string>('')
  const [isComposing, setIsComposing] = useState<boolean>(false)
  const [activeIndex, setActiveIndex] = useState<number>(0)
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom')
  const [hoverEngaged, setHoverEngaged] = useState<boolean>(false)

  const isOpen = phase === 'open'

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  )

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    if (!trimmed) return options
    return options.filter((opt) => {
      if (opt.label.toLowerCase().includes(trimmed)) return true
      if (opt.keywords && opt.keywords.toLowerCase().includes(trimmed)) {
        return true
      }
      return false
    })
  }, [options, query])

  const safeActiveIndex =
    filteredOptions.length > 0
      ? Math.min(activeIndex, filteredOptions.length - 1)
      : -1

  const openDropdown = () => {
    if (disabled) return
    window.clearTimeout(closeTimerRef.current)
    const el = containerRef.current
    if (el) {
      const rect = el.getBoundingClientRect()
      const boundary = findScrollBoundary(el)
      const spaceBelow = boundary.bottom - rect.bottom
      const spaceAbove = rect.top - boundary.top
      setPlacement(
        spaceBelow < 235 && spaceAbove > spaceBelow ? 'top' : 'bottom',
      )
    }

    setQuery('')
    const selectedIdx = options.findIndex((opt) => opt.value === value)
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0)
    setHoverEngaged(selectedIdx >= 0)
    pillInstantRef.current = true
    setPhase('open')
  }

  const closeDropdown = (instant = false) => {
    window.clearTimeout(closeTimerRef.current)
    setQuery('')
    if (instant || !menuRef.current || phase === 'closed') {
      setPhase('closed')
      return
    }
    menuRef.current.dataset.state = 'closed'
    setPhase('closing')
    closeTimerRef.current = window.setTimeout(() => {
      setPhase('closed')
    }, POP_CLOSE_MS)
  }

  const commitOption = (nextValue: string) => {
    if (nextValue !== value && containerRef.current) {
      delete containerRef.current.dataset.swap
      void containerRef.current.offsetWidth
      containerRef.current.dataset.swap = ''
    }
    onChange(nextValue)
    closeDropdown(false)
  }

  // 弹出缩放展开过渡
  useLayoutEffect(() => {
    if (phase !== 'open') return
    const menu = menuRef.current
    if (!menu) return
    menu.dataset.state = 'closed'
    void menu.offsetHeight
    menu.dataset.state = 'open'
  }, [phase])

  // 平滑跟随高亮底块定位（精确读取 option 按钮在列表容器内的 offsetTop/offsetHeight，兼容分组标题）
  useLayoutEffect(() => {
    const pill = pillRef.current
    if (!pill || phase !== 'open') return
    if (safeActiveIndex < 0 || !hoverEngaged) {
      pill.style.opacity = '0'
      return
    }
    const targetBtn = optionRefs.current.get(safeActiveIndex)
    if (!targetBtn) {
      pill.style.opacity = '0'
      return
    }
    const jump = pillInstantRef.current || pill.style.opacity !== '1'
    pill.style.transitionDuration = jump ? '0ms, 0ms, 150ms' : ''
    pill.style.transform = `translate3d(0, ${targetBtn.offsetTop}px, 0)`
    pill.style.height = `${targetBtn.offsetHeight}px`
    pill.style.opacity = '1'
    pillInstantRef.current = false
  }, [phase, safeActiveIndex, hoverEngaged, filteredOptions])

  // 禁用时自动收起
  useEffect(() => {
    if (disabled && phase !== 'closed') {
      closeDropdown(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, phase])

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), [])

  // 紧凑模式展开后自动聚焦弹出菜单内的搜索输入框
  useEffect(() => {
    if (!compact || !isOpen) return
    const frameId = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frameId)
  }, [compact, isOpen])

  // 展开时定位到当前选中项或键盘高亮项
  useEffect(() => {
    if (!isOpen || safeActiveIndex < 0) return
    const targetBtn = optionRefs.current.get(safeActiveIndex)
    targetBtn?.scrollIntoView({ block: 'nearest' })
  }, [isOpen, safeActiveIndex])

  // 点击外部自动收起并还原至上一次有效选中值
  useEffect(() => {
    if (phase === 'closed') return

    const handlePointerDown = (event: PointerEvent) => {
      if (eventTouchesElement(event, containerRef.current)) return
      closeDropdown(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 中文输入法（IME）组词期间绝不误触发 Enter 选中或劫持方向键
    if (isComposing || event.nativeEvent.isComposing || event.keyCode === 229) {
      return
    }

    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault()
        event.stopPropagation()
        closeDropdown(true)
        if (compact) {
          triggerBtnRef.current?.focus()
        }
      }
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!isOpen) {
        openDropdown()
        return
      }
      if (filteredOptions.length > 0) {
        setHoverEngaged(true)
        setActiveIndex((prev) => (prev + 1) % filteredOptions.length)
      }
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!isOpen) {
        openDropdown()
        return
      }
      if (filteredOptions.length > 0) {
        setHoverEngaged(true)
        setActiveIndex(
          (prev) =>
            (prev - 1 + filteredOptions.length) % filteredOptions.length,
        )
      }
      return
    }

    if (event.key === 'Enter' && isOpen) {
      event.preventDefault()
      if (safeActiveIndex >= 0 && filteredOptions[safeActiveIndex]) {
        commitOption(filteredOptions[safeActiveIndex].value)
      }
      return
    }

    if (event.key === 'Tab' && isOpen) {
      closeDropdown(true)
    }
  }

  const isSm = size === 'sm'
  const displayInputValue = isOpen ? query : (selectedOption?.label ?? '')
  const inputPlaceholder = isOpen
    ? (selectedOption?.label ?? placeholder)
    : placeholder
  const compactTriggerText =
    triggerLabel ?? selectedOption?.label ?? placeholder

  const popoverAlignClass =
    popoverAlign === 'end'
      ? 'end-0'
      : compact || popoverClassName
        ? 'start-0'
        : 'inset-x-0'

  const popoverOriginClass =
    placement === 'top'
      ? popoverAlign === 'end'
        ? 'bottom-full mb-1.5 origin-bottom-right'
        : 'bottom-full mb-1.5 origin-bottom-left'
      : popoverAlign === 'end'
        ? 'top-full mt-1.5 origin-top-right'
        : 'top-full mt-1.5 origin-top-left'

  return (
    <div
      ref={containerRef}
      data-no-drag="true"
      onAnimationEnd={(e) => {
        if (e.animationName === 'gs-swap' && containerRef.current) {
          delete containerRef.current.dataset.swap
        }
      }}
      className={`wf-searchable-select relative min-w-0 ${compact ? 'inline-block w-fit' : 'w-full'} ${className}`}
    >
      {compact ? (
        <button
          ref={triggerBtnRef}
          id={id}
          type="button"
          role="combobox"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          title={selectedOption?.label ?? placeholder}
          onClick={() => {
            if (isOpen) {
              closeDropdown(false)
            } else {
              openDropdown()
            }
          }}
          onKeyDown={(e) => {
            if (disabled) return
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              if (!isOpen) openDropdown()
            } else if (e.key === 'Escape' && isOpen) {
              e.preventDefault()
              e.stopPropagation()
              closeDropdown(true)
            }
          }}
          className={`inline-flex h-6 w-full min-w-0 cursor-pointer items-center justify-between gap-1 rounded-full border px-2 text-[11px] font-semibold leading-none outline-none transition active:scale-[0.97] ${
            disabled
              ? 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-muted)]'
              : isOpen
                ? 'border-[var(--accent)] bg-[var(--bg-card)] text-[var(--accent-text)] ring-2 ring-[var(--accent-ring)]'
                : active
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:bg-[var(--accent-soft-hover)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
          }`}
        >
          <span
            key={value}
            className="wf-searchable-swap-target min-w-0 truncate"
          >
            {compactTriggerText}
          </span>
          <ChevronDown
            className={`h-3 w-3 shrink-0 transition-transform duration-200 ${
              isOpen
                ? 'rotate-180 text-[var(--accent)]'
                : active
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)]'
            }`}
            aria-hidden="true"
          />
        </button>
      ) : (
        <div className="relative flex items-center">
          <input
            ref={inputRef}
            id={id}
            type="text"
            role="combobox"
            autoComplete="off"
            disabled={disabled}
            aria-label={ariaLabel}
            aria-expanded={isOpen}
            aria-controls={listboxId}
            aria-autocomplete="list"
            value={displayInputValue}
            placeholder={inputPlaceholder}
            onFocus={() => {
              if (!isOpen) {
                openDropdown()
              }
            }}
            onClick={() => {
              if (!isOpen) {
                openDropdown()
              }
            }}
            onChange={(e) => {
              const nextQuery = e.target.value
              if (!isOpen) {
                openDropdown()
              }
              setQuery(nextQuery)
              setHoverEngaged(true)
              pillInstantRef.current = true
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            className={`wf-searchable-swap-target min-w-0 w-full rounded-[var(--radius-item)] border text-xs font-semibold outline-none transition ${
              isSm
                ? `py-1.5 pl-2.5 ${isOpen && query.length > 0 ? 'pr-11' : 'pr-7'}`
                : `py-2 pl-3 ${isOpen && query.length > 0 ? 'pr-12' : 'pr-8'}`
            } ${
              disabled
                ? 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-muted)]'
                : isOpen
                  ? 'cursor-text border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text-primary)] ring-2 ring-[var(--accent-ring)] placeholder:text-[var(--text-secondary)]'
                  : 'cursor-pointer border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)] placeholder:text-[var(--text-muted)]'
            }`}
          />

          <div
            className={`absolute flex items-center gap-0.5 ${isSm ? 'right-1.5' : 'right-2'}`}
          >
            {isOpen && query.length > 0 && (
              <button
                type="button"
                tabIndex={-1}
                aria-label="清空搜索词"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery('')
                  const selectedIdx = options.findIndex(
                    (opt) => opt.value === value,
                  )
                  pillInstantRef.current = true
                  setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0)
                  inputRef.current?.focus()
                }}
                className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-black/[0.08] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.1]"
              >
                <X className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              aria-label={isOpen ? '收起下拉选项' : '展开下拉选项'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (isOpen) {
                  closeDropdown(false)
                } else {
                  inputRef.current?.focus()
                  openDropdown()
                }
              }}
              className="inline-flex h-5 w-5 cursor-pointer items-center justify-center text-[var(--text-secondary)] disabled:cursor-not-allowed"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  isOpen ? 'rotate-180 text-[var(--accent)]' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      )}

      {phase !== 'closed' && !disabled && (
        <div
          ref={menuRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          data-state={isOpen ? 'open' : 'closed'}
          className={`wf-searchable-menu absolute z-40 rounded-[var(--radius-modal)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 shadow-[var(--shadow-elevated)] ${popoverAlignClass} ${popoverOriginClass} ${
            compact ? 'min-w-[164px]' : ''
          } ${popoverClassName}`}
        >
          {compact && (
            <div className="relative mb-1 flex items-center">
              <input
                ref={inputRef}
                type="text"
                autoComplete="off"
                aria-label={`搜索${ariaLabel ?? placeholder}`}
                value={query}
                placeholder="筛选任务..."
                onChange={(e) => {
                  setQuery(e.target.value)
                  setHoverEngaged(true)
                  pillInstantRef.current = true
                  setActiveIndex(0)
                }}
                onKeyDown={handleKeyDown}
                onCompositionStart={() => setIsComposing(true)}
                onCompositionEnd={() => setIsComposing(false)}
                className={`min-w-0 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-panel)]/70 py-1 pl-2 text-xs text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] ${
                  query.length > 0 ? 'pr-6' : 'pr-2'
                }`}
              />
              {query.length > 0 && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="清空搜索词"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setQuery('')
                    const selectedIdx = options.findIndex(
                      (opt) => opt.value === value,
                    )
                    pillInstantRef.current = true
                    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0)
                    inputRef.current?.focus()
                  }}
                  className="absolute right-1 inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-black/[0.08] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.1]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          <div
            className={`wf-scroll-area overflow-y-auto ${
              isSm ? 'max-h-[200px]' : 'max-h-[220px]'
            }`}
          >
            {filteredOptions.length === 0 ? (
              <div className="px-2.5 py-4 text-center text-xs text-[var(--text-secondary)]">
                {emptyText}
              </div>
            ) : (
              <div className="relative space-y-0.5">
                <span
                  ref={pillRef}
                  className="wf-searchable-pill"
                  aria-hidden="true"
                />
                {filteredOptions.map((opt, idx) => {
                  const prevGroup =
                    idx > 0 ? filteredOptions[idx - 1].group : undefined
                  const showGroupHeading =
                    Boolean(opt.group) && opt.group !== prevGroup
                  const isSelected = opt.value === value

                  return (
                    <div key={`${opt.group ?? 'default'}-${opt.value}`}>
                      {showGroupHeading && (
                        <div
                          className={`relative z-10 px-2.5 py-1 text-[10.5px] font-semibold text-[var(--text-muted)] ${
                            idx > 0
                              ? 'mt-1 border-t border-[var(--border-subtle)] pt-1.5'
                              : ''
                          }`}
                        >
                          {opt.group}
                        </div>
                      )}
                      <button
                        ref={(el) => {
                          if (el) {
                            optionRefs.current.set(idx, el)
                          } else {
                            optionRefs.current.delete(idx)
                          }
                        }}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => {
                          setHoverEngaged(true)
                          setActiveIndex(idx)
                        }}
                        onClick={() => commitOption(opt.value)}
                        className={`relative z-10 flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-item)] text-left text-xs transition-colors ${
                          isSm ? 'px-2 py-1' : 'px-2.5 py-1.5'
                        } ${
                          isSelected
                            ? 'font-semibold text-[var(--accent-text)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          {renderHighlightedLabel(opt.label, query)}
                        </span>
                        {isSelected && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
