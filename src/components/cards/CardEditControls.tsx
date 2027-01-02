import { BellPlus, EyeOff, RotateCcw } from 'lucide-react'
import type { AlertEditorPreset } from '../../services/alertEngine'
import { useAlertStore } from '../../store/useAlertStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import type { CardWidthTier } from './CardLayoutContext'

/**
 * 触发整行弹性微推（DawnUI Elastic Checklist Web Animations API 微动效）
 * 若系统开启 prefers-reduced-motion: reduce 则自动跳过位移。
 */
export function triggerElasticRowNudge(el: HTMLElement | null): void {
  if (!el || typeof el.animate !== 'function') return
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (prefersReducedMotion) return

  el.animate(
    [
      { transform: 'none' },
      { transform: 'translateX(4px)' },
      { transform: 'translateX(-1.5px)' },
      { transform: 'none' },
    ],
    { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  )
}

export function ElasticCheckboxIndicator({
  checked,
  onChange,
  ariaLabel,
  decorative = false,
}: {
  checked: boolean
  onChange?: () => void
  ariaLabel?: string
  /** 当外层本身为单一 <button> 整行触发器时设为 true，避免按钮内嵌套 <input> */
  decorative?: boolean
}) {
  if (decorative) {
    return (
      <span
        className="wf-elastic-check-box"
        data-checked={checked ? 'true' : 'false'}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 16 16"
          fill="none"
          className="wf-elastic-check-svg"
          aria-hidden="true"
        >
          <path
            d="M3.5 8.3L6.6 11.4L12.6 4.8"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    )
  }

  return (
    <span className="relative inline-flex shrink-0 items-center justify-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={ariaLabel}
        className="wf-elastic-check-input sr-only"
      />
      <span className="wf-elastic-check-box" aria-hidden="true">
        <svg
          viewBox="0 0 16 16"
          fill="none"
          className="wf-elastic-check-svg"
          aria-hidden="true"
        >
          <path
            d="M3.5 8.3L6.6 11.4L12.6 4.8"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </span>
  )
}

export function QuickAddAlertButton({
  preset,
  onBeforeOpen,
}: {
  preset: AlertEditorPreset
  onBeforeOpen: () => void
}) {
  return (
    <div className="border-t border-[var(--border-hairline)] pt-2.5">
      <button
        type="button"
        onClick={() => {
          onBeforeOpen()
          useAlertStore.getState().openQuickAlertEditor(preset)
          useLayoutStore.getState().setSettingsOpen(true)
        }}
        className="wf-body flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-item)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
      >
        <BellPlus className="h-3.5 w-3.5" />
        <span>添加提醒</span>
      </button>
    </div>
  )
}

export function OpenAlertSettingsButton({
  label = '提醒设置',
  onBeforeOpen,
}: {
  label?: string
  onBeforeOpen: () => void
}) {
  return (
    <div className="border-t border-[var(--border-hairline)] pt-2.5">
      <button
        type="button"
        onClick={() => {
          onBeforeOpen()
          useAlertStore.getState().setSettingsTab('alerts')
          useLayoutStore.getState().setSettingsOpen(true)
        }}
        className="wf-body flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-item)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
      >
        <BellPlus className="h-3.5 w-3.5" />
        <span>{label}</span>
      </button>
    </div>
  )
}

export function HideModuleButton({ onHide }: { onHide: () => void }) {
  return (
    <button
      type="button"
      onClick={onHide}
      className="wf-body flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2 font-semibold text-[var(--text-secondary)] transition hover:border-[var(--status-danger-border)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger-text)]"
    >
      <EyeOff className="h-3.5 w-3.5" />
      <span>隐藏此模块</span>
    </button>
  )
}

/**
 * 编辑态模块标题右侧「恢复默认大小」按钮（三档宽度自适应 + 防 RGL 拖拽透传）：
 * - wide / regular (w >= 6)：显示完整「恢复默认大小」
 * - compact (w = 4..5)：收口为「默认大小」
 * - quarter / micro (w <= 3)：收口为 24×24px 图标钮 + 原生提示
 */
export function CardResetSizeButton({
  widthTier,
  onReset,
  className = '',
}: {
  widthTier: CardWidthTier
  onReset: () => void
  className?: string
}) {
  const isIconOnly = widthTier === 'quarter' || widthTier === 'micro'
  const label = widthTier === 'compact' ? '默认大小' : '恢复默认大小'

  return (
    <button
      type="button"
      data-no-drag="true"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        onReset()
      }}
      title="恢复默认大小"
      aria-label="恢复默认大小"
      className={`wf-micro pointer-events-auto inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
        isIconOnly ? 'h-6 w-6' : 'h-6 gap-1 px-2 whitespace-nowrap'
      } ${className}`}
    >
      <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
      {!isIconOnly && <span>{label}</span>}
    </button>
  )
}
