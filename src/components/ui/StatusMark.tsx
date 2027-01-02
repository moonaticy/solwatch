import { motion, useReducedMotion } from 'motion/react'

export type StatusMarkState = 'idle' | 'loading' | 'success' | 'error'

export interface StatusMarkProps {
  status: StatusMarkState
  /** 外部按钮悬停态（仅在 idle 时触发微幅旋转预热） */
  hovered?: boolean
  size?: number
  strokeWidth?: number
  className?: string
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]
const EASE_SPRING: [number, number, number, number] = [0.34, 1.45, 0.64, 1]

/**
 * M12.5 三态矢量形态融合（单 SVG 容器，零横向宽度抖动）：
 * - idle：清晰刷新双弧箭头（悬停时轻转 28° 物理预热）
 * - loading：连续平滑旋转的进度弧
 * - success：弹性绘制对勾（确认拍）
 * - error：微幅水平轻抖 + 告警感叹号
 */
export function StatusMark({
  status,
  hovered = false,
  size = 14,
  strokeWidth = 1.75,
  className = '',
}: StatusMarkProps) {
  const reduced = useReducedMotion()

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`.trim()}
      initial={false}
      animate={
        status === 'error' && !reduced
          ? { x: [0, -2.5, 2.5, -1.5, 0] }
          : { x: 0 }
      }
      transition={{ duration: 0.3, ease: EASE_OUT }}
    >
      {/* 1. 空闲态：刷新双弧箭头（避免与 RefreshCw 重复叠加） */}
      <motion.g
        style={{ originX: 0.5, originY: 0.5 }}
        initial={false}
        animate={
          status === 'idle'
            ? {
                opacity: 1,
                scale: 1,
                rotate: !reduced && hovered ? 28 : 0,
              }
            : {
                opacity: 0,
                scale: reduced ? 1 : 0.72,
                rotate: 0,
              }
        }
        transition={{ duration: reduced ? 0 : 0.18, ease: EASE_OUT }}
      >
        <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
        <path d="M16 16h5v5" />
      </motion.g>

      {/* 2. 同步中：底轨淡环 + 旋转进度弧（分离显隐缩放与连续自转，避免退出时倒转跳变） */}
      <motion.g
        style={{ originX: 0.5, originY: 0.5 }}
        initial={false}
        animate={
          status === 'loading'
            ? { opacity: 1, scale: 1 }
            : { opacity: 0, scale: reduced ? 1 : 0.75 }
        }
        transition={{ duration: reduced ? 0 : 0.15, ease: EASE_OUT }}
      >
        <motion.g
          style={{ originX: 0.5, originY: 0.5 }}
          initial={false}
          animate={
            status === 'loading' && !reduced
              ? { rotate: [0, 360] }
              : {}
          }
          transition={
            status === 'loading' && !reduced
              ? { repeat: Infinity, duration: 0.85, ease: 'linear' }
              : { duration: 0 }
          }
        >
          <circle cx="12" cy="12" r="8.5" strokeOpacity="0.24" />
          <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" />
        </motion.g>
      </motion.g>

      {/* 3. 完成态：弹性绘制对勾 */}
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        style={{ originX: 0.5, originY: 0.5 }}
        initial={false}
        animate={
          status === 'success'
            ? {
                opacity: 1,
                pathLength: 1,
                scale: 1,
              }
            : {
                opacity: 0,
                pathLength: reduced ? 1 : 0.15,
                scale: reduced ? 1 : 0.72,
              }
        }
        transition={{
          duration: reduced ? 0 : 0.24,
          ease: status === 'success' ? EASE_SPRING : EASE_OUT,
        }}
      />

      {/* 4. 异常态：圆环 + 感叹号 */}
      <motion.g
        style={{ originX: 0.5, originY: 0.5 }}
        initial={false}
        animate={
          status === 'error'
            ? { opacity: 1, scale: 1 }
            : { opacity: 0, scale: reduced ? 1 : 0.75 }
        }
        transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
      >
        <circle cx="12" cy="12" r="8.5" />
        <line x1="12" y1="8" x2="12" y2="12.5" />
        <circle cx="12" cy="16" r="0.8" fill="currentColor" stroke="none" />
      </motion.g>
    </motion.svg>
  )
}
