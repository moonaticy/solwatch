import { motion, useReducedMotion } from 'motion/react'

export interface SlidingNumberProps {
  /** 要展示的数值（严格用于低频/交互驱动统计，严禁用于每秒跳动倒计时） */
  value: number
  /** 是否开启千分位逗号格式（如 1,450） */
  formatThousands?: boolean
  className?: string
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]

function RollingDigit({ digit }: { digit: number }) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-[1.15em] w-[0.62em] justify-center overflow-hidden align-baseline"
    >
      <motion.span
        className="flex flex-col items-center leading-[1.15em]"
        initial={false}
        animate={{ y: `${-digit * 1.15}em` }}
        transition={{ duration: 0.24, ease: EASE_OUT }}
      >
        {DIGITS.map((d) => (
          <span key={d} className="block h-[1.15em] leading-[1.15em]">
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  )
}

/**
 * M12.5 里程表式数字滚动组件（零新增依赖，复用 motion/react）：
 * - 严格遵守 --font-sans + tabular-nums，千分位逗号原地不动、数字位平顺纵滚；
 * - 静止态零动画开销，prefers-reduced-motion: reduce 下直接直出纯文本；
 * - 通过 sr-only 提供完整无障碍读数。
 */
export function SlidingNumber({
  value,
  formatThousands = false,
  className = '',
}: SlidingNumberProps) {
  const reduced = useReducedMotion()
  const safeVal = Number.isFinite(value) ? Math.round(value) : 0
  const formatted = formatThousands
    ? safeVal.toLocaleString('en-US')
    : String(safeVal)

  if (reduced) {
    return <span className={`tabular-nums ${className}`.trim()}>{formatted}</span>
  }

  const chars = formatted.split('')

  return (
    <span
      className={`inline-flex items-baseline tabular-nums ${className}`.trim()}
    >
      <span className="sr-only">{formatted}</span>
      {chars.map((ch, idx) => {
        // 使用从右往左的位置作为 key，这样 9 -> 10 进位时个位滚轮保持连续不重建
        const posFromRight = chars.length - 1 - idx
        if (ch >= '0' && ch <= '9') {
          return (
            <RollingDigit
              key={`d-${posFromRight}`}
              digit={ch.charCodeAt(0) - 48}
            />
          )
        }
        return (
          <span
            key={`s-${posFromRight}-${ch}`}
            aria-hidden="true"
            className="inline-block leading-[1.15em]"
          >
            {ch}
          </span>
        )
      })}
    </span>
  )
}
