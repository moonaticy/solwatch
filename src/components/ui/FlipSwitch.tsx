// Inspired by DawnUI · Essentials · Flip Knob

export interface FlipSwitchProps {
  checked: boolean
  onChange: (nextChecked: boolean) => void
  size?: 'sm' | 'md'
  disabled?: boolean
  ariaLabel: string
  title?: string
  className?: string
}

export function FlipSwitch({
  checked,
  onChange,
  size = 'md',
  disabled = false,
  ariaLabel,
  title,
  className = '',
}: FlipSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      data-size={size}
      onClick={() => {
        if (!disabled) {
          onChange(!checked)
        }
      }}
      className={`wf-flip-switch ${className}`}
    >
      <span className="wf-flip-knob" aria-hidden="true">
        <span className="wf-flip-knob-front" />
        <span className="wf-flip-knob-back" />
      </span>
    </button>
  )
}
